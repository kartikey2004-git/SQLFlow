import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Sandbox, Snapshot } from "@vercel/sandbox";
import { pool } from "@sql-learn/database";
import { cleanupTestData, createTestAssignment, createTestUser } from "../helpers/fixtures";
import { ExecutionService } from "../../src/services/sandbox/execution.service";
import { SandboxService } from "../../src/services/sandbox/sandbox.service";
import { GradingService } from "../../src/services/grading/grading.service";
import { VercelSandbox } from "../../src/services/sandbox/vercelSandbox";

/**
 * Opt-in: creates REAL Vercel sandboxes (uses plan quota). Run with
 *   RUN_VERCEL_SANDBOX_E2E=1 SANDBOX_POSTGRES_IMAGE=<image> VERCEL_OIDC_TOKEN=<token> bun x vitest run <this file>
 */
const enabled = process.env.RUN_VERCEL_SANDBOX_E2E === "1" && Boolean(process.env.SANDBOX_POSTGRES_IMAGE);
const SLOW = 180_000;

const rowsOf = (result: Awaited<ReturnType<typeof ExecutionService.executeQuery>>) =>
  result.statements.at(-1)?.rows ?? [];

describe.skipIf(!enabled)("Vercel sandbox backend, one sandbox per student", () => {
  let previousBackend: string | undefined;
  let userId: number;
  let first: number;
  let second: number;

  beforeAll(async () => {
    previousBackend = process.env.SANDBOX_BACKEND;
    process.env.SANDBOX_BACKEND = "vercel";
    const { user } = await createTestUser();
    userId = user.id;
    first = (await createTestAssignment({ solutionSql: "SELECT * FROM widgets WHERE price > 20" })).assignmentId;
    second = (await createTestAssignment()).assignmentId;
  }, SLOW);

  afterAll(async () => {
    try {
      const sandbox = await Sandbox.get({ name: VercelSandbox.name(userId) });
      const snapshotId = sandbox.currentSnapshotId;
      await sandbox.delete();
      if (snapshotId) await (await Snapshot.get({ snapshotId })).delete();
    } catch {
      // sandbox was never created
    }

    if (previousBackend === undefined) delete process.env.SANDBOX_BACKEND;
    else process.env.SANDBOX_BACKEND = previousBackend;
    await cleanupTestData();
  }, SLOW);

  it("provisions both assignments in a single student sandbox", async () => {
    const one = await SandboxService.initSandbox(userId, first);
    const two = await SandboxService.initSandbox(userId, second);
    const again = await SandboxService.initSandbox(userId, first);

    expect(one).toEqual({ db: `student-u${userId}/a${first}`, created: true });
    expect(two).toEqual({ db: `student-u${userId}/a${second}`, created: true });
    expect(again.created).toBe(false);

    await expect(Sandbox.get({ name: `student-u${userId}-a${first}` })).rejects.toBeDefined();

    const stored = await pool.query<{ sandbox_db: string }>(
      `SELECT sandbox_db FROM attempts WHERE user_id = $1 ORDER BY assignment_id`,
      [userId],
    );

    expect(stored.rows.map((r) => r.sandbox_db)).toEqual([`student-u${userId}/a${first}`, `student-u${userId}/a${second}`]);
  }, SLOW);

  it("seeds each assignment database and keeps their data separate", async () => {
    const seeded = await ExecutionService.executeQuery(userId, first, "SELECT count(*)::int AS n FROM widgets");
    expect(rowsOf(seeded)).toEqual([{ n: 3 }]);

    await ExecutionService.executeQuery(userId, first, "CREATE TABLE notes (body text); INSERT INTO notes VALUES ('only here')");
    const here = await ExecutionService.executeQuery(userId, first, "SELECT body FROM notes");
    expect(rowsOf(here)).toEqual([{ body: "only here" }]);

    const elsewhere = await ExecutionService.executeQuery(userId, second, "SELECT body FROM notes");
    expect(elsewhere.statements.at(-1)?.error).toBeDefined();
  }, SLOW);

  it("resetting one assignment leaves the other untouched", async () => {
    await ExecutionService.executeQuery(userId, second, "CREATE TABLE keep_me (n int); INSERT INTO keep_me VALUES (42)");
    const reset = await SandboxService.resetSandbox(userId, first);
    expect(reset.created).toBe(true);

    const gone = await ExecutionService.executeQuery(userId, first, "SELECT body FROM notes");
    expect(gone.statements.at(-1)?.error).toBeDefined();

    const kept = await ExecutionService.executeQuery(userId, second, "SELECT n FROM keep_me");
    expect(rowsOf(kept)).toEqual([{ n: 42 }]);
  }, SLOW);

  it("grades in a throwaway database, not against the student's own data", async () => {
    await ExecutionService.executeQuery(userId, first, "DELETE FROM widgets");

    const passed = await GradingService.gradeSubmission(userId, first, "SELECT * FROM widgets WHERE price > 20 ORDER BY id");
    expect(passed.passed).toBe(true);

    const failed = await GradingService.gradeSubmission(userId, first, "SELECT * FROM widgets");
    expect(failed.passed).toBe(false);

    const sandbox = await VercelSandbox.existingStudent(userId);

    try {
      const listing = await sandbox.runCommand({
        cmd: "/usr/sbin/runuser",
        args: ["-u", "postgres", "--", "/usr/bin/psql", "-tA", "-c", "SELECT datname FROM pg_database ORDER BY 1"],
        sudo: true,
      });

      const names = (await listing.stdout()).split("\n").filter((n) => /^(a\d+|g_.*)$/.test(n));
      expect(names).toEqual([`a${first}`, `a${second}`].sort());
    } finally {
      await sandbox.stop();
    }
  }, SLOW);

  it("reports a clear error for an assignment that was never initialised", async () => {
    const { assignmentId: neverInit } = await createTestAssignment();
    await pool.query(
      `INSERT INTO attempts (user_id, assignment_id, sandbox_db) VALUES ($1, $2, $3)`,
      [userId, neverInit, `student-u${userId}/a${neverInit}`],
    );

    await expect(ExecutionService.executeQuery(userId, neverInit, "SELECT 1")).rejects.toMatchObject({
      type: "SANDBOX_NOT_FOUND",
    });
  }, SLOW);
});
