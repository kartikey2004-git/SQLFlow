import { beforeEach, describe, expect, it, vi } from "vitest";

interface RecordedCommand {
  cmd: string;
  args: string[];
  sudo?: boolean;
  env?: Record<string, string>;
}

const reply = (exitCode: number, stdout = "", stderr = "") => ({
  exitCode,
  stdout: async () => stdout,
  stderr: async () => stderr,
});

class FakeSandbox {
  commands: RecordedCommand[] = [];
  databases = new Set<string>();
  runnerDbs: string[] = [];
  stopped = 0;
  deleted = false;
  private files = new Map<string, Buffer>();

  async runCommand(first: string | RecordedCommand, second?: string[]) {
    const command: RecordedCommand =
      typeof first === "string" ? { cmd: first, args: second ?? [] } : first;

    this.commands.push(command);

    if (command.cmd === "/usr/sbin/runuser") {
      const inner = command.args.slice(command.args.indexOf("--") + 1);
      const last = inner[inner.length - 1]!;

      if (inner[0] === "/usr/bin/psql" && inner.includes("-tA")) {
        const name = /datname = '([^']+)'/.exec(last)?.[1] ?? "";

        return reply(0, this.databases.has(name) ? "1\n" : "");
      }

      if (inner[0] === "/usr/bin/createdb") this.databases.add(last);
      if (inner[0] === "/usr/bin/dropdb") this.databases.delete(last);

      return reply(0);
    }

    if (command.cmd === "/usr/bin/python3") {
      const db = command.env?.SQLFLOW_PG_DB ?? "";
      this.runnerDbs.push(db);

      if (!this.databases.has(db))
        return reply(1, "", `FATAL:  database "${db}" does not exist`);

      const request = JSON.parse(
        this.files.get(command.args[1]!)!.toString("utf8"),
      ) as { statements: string[] };

      this.files.set(
        command.args[2]!,
        Buffer.from(
          JSON.stringify({
            statements: request.statements.map((_sql, index) => ({
              index,
              command: "OK",
              rowCount: null,
              columns: [],
              rows: [],
              truncated: false,
              durationMs: 1,
            })),
            executionTime: 1,
            aborted: false,
          }),
        ),
      );

      return reply(0);
    }

    return reply(0);
  }

  async writeFiles(files: { path: string; content: Buffer }[]) {
    for (const file of files)
      this.files.set(`/vercel/sandbox/${file.path}`, file.content);
  }

  async readFileToBuffer({ path }: { path: string }) {
    return this.files.get(`/vercel/sandbox/${path}`) ?? null;
  }

  async stop() {
    this.stopped++;
  }

  async delete() {
    this.deleted = true;
  }

  sawCommand(match: (c: RecordedCommand) => boolean) {
    return this.commands.some(match);
  }

  createdDbs() {
    return this.commands
      .filter((c) => c.args.includes("/usr/bin/createdb"))
      .map((c) => c.args[c.args.length - 1]);
  }

  droppedDbs() {
    return this.commands
      .filter((c) => c.args.includes("/usr/bin/dropdb"))
      .map((c) => c.args[c.args.length - 1]);
  }
}

const registry = new Map<string, FakeSandbox>();
const notFound = () => Object.assign(new Error("not found"), { response: { status: 404 } });

vi.mock("@vercel/sandbox", () => ({
  Sandbox: {
    getOrCreate: async (options: {
      name: string;
      onCreate?: (sandbox: FakeSandbox) => Promise<void>;
      onResume?: (sandbox: FakeSandbox) => Promise<void>;
    }) => {
      let sandbox = registry.get(options.name);

      if (!sandbox) {
        sandbox = new FakeSandbox();
        registry.set(options.name, sandbox);
        await options.onCreate?.(sandbox);
      } else {
        await options.onResume?.(sandbox);
      }

      return sandbox;
    },
    get: async (options: {
      name: string;
      resume?: boolean;
      onResume?: (sandbox: FakeSandbox) => Promise<void>;
    }) => {
      const sandbox = registry.get(options.name);
      if (!sandbox) throw notFound();
      if (options.resume) await options.onResume?.(sandbox);

      return sandbox;
    },
  },
}));

let assignmentExists = true;

vi.mock("../../src/repositories/assignment.repository", () => ({
  AssignmentRepository: {
    findPublicById: async () =>
      assignmentExists
        ? {
            sample_tables: [
              {
                tableName: "employees",
                columns: [{ columnName: "id", dataType: "int" }],
                rows: [{ id: 1 }],
              },
            ],
          }
        : null,
  },
}));

const { VercelSandbox, SandboxDbMissingError } = await import(
  "../../src/services/sandbox/vercelSandbox"
);

const sandboxOf = (userId: number) => registry.get(`student-u${userId}`)!;

beforeEach(() => {
  registry.clear();
  assignmentExists = true;
  process.env.SANDBOX_POSTGRES_IMAGE = "test-image";
  process.env.SANDBOX_ROLE_SECRET = "unit-test-role-secret-0123456789";
});

describe("VercelSandbox naming", () => {
  it("uses one sandbox per student and one database per assignment", () => {
    expect(VercelSandbox.name(7)).toBe("student-u7");
    expect(VercelSandbox.dbName(5)).toBe("a5");
    expect(VercelSandbox.ref(7, 5)).toBe("student-u7/a5");
  });

  it("rejects ids that could not be a safe database name", () => {
    expect(() => VercelSandbox.dbName(0)).toThrow();
    expect(() => VercelSandbox.dbName(1.5)).toThrow();
    expect(() => VercelSandbox.dbName(Number.NaN)).toThrow();
  });
});

describe("VercelSandbox.provision", () => {
  it("creates the student role once and one database per assignment in the same sandbox", async () => {
    const first = await VercelSandbox.provision(7, 5);
    const second = await VercelSandbox.provision(7, 6);

    expect(first).toEqual({ ref: "student-u7/a5", created: true });
    expect(second).toEqual({ ref: "student-u7/a6", created: true });
    expect(registry.size).toBe(1);
    expect([...sandboxOf(7).databases].sort()).toEqual(["a5", "a6"]);

    const roleCreations = sandboxOf(7).commands.filter((c) =>
      c.args.some((a) => a.startsWith("CREATE ROLE student")),
    );

    expect(roleCreations).toHaveLength(1);
  });

  it("does not rebuild an assignment database that already exists", async () => {
    await VercelSandbox.provision(7, 5);
    const again = await VercelSandbox.provision(7, 5);

    expect(again.created).toBe(false);
    expect(sandboxOf(7).createdDbs()).toEqual(["a5"]);
  });

  it("keeps different students in different sandboxes", async () => {
    await VercelSandbox.provision(1, 5);
    await VercelSandbox.provision(2, 5);

    expect([...registry.keys()].sort()).toEqual(["student-u1", "student-u2"]);
  });

  it("stops the sandbox after provisioning so the snapshot is saved", async () => {
    await VercelSandbox.provision(7, 5);

    expect(sandboxOf(7).stopped).toBe(1);
  });

  it("stops the sandbox and leaves no database behind when seeding cannot start", async () => {
    assignmentExists = false;

    await expect(VercelSandbox.provision(7, 5)).rejects.toThrow("Assignment not found");
    expect(sandboxOf(7).stopped).toBe(1);
    expect(sandboxOf(7).databases.size).toBe(0);
  });
});

describe("VercelSandbox.provision with reset", () => {
  it("rebuilds only the reset assignment and leaves other assignments alone", async () => {
    await VercelSandbox.provision(7, 5);
    await VercelSandbox.provision(7, 6);

    const reset = await VercelSandbox.provision(7, 5, true);

    expect(reset.created).toBe(true);
    expect(sandboxOf(7).droppedDbs()).toEqual(["a5"]);
    expect([...sandboxOf(7).databases].sort()).toEqual(["a5", "a6"]);
    expect(registry.size).toBe(1);
  });
});

describe("VercelSandbox.run", () => {
  it("runs against the assignment's own database", async () => {
    await VercelSandbox.provision(7, 5);
    await VercelSandbox.provision(7, 6);
    const sandbox = await VercelSandbox.existingStudent(7);

    await VercelSandbox.run(sandbox, 7, 6, "SELECT 1");

    expect(sandboxOf(7).runnerDbs.at(-1)).toBe("a6");
    const runnerCall = sandboxOf(7).commands.filter((c) => c.cmd === "/usr/bin/python3").at(-1)!;
    expect(runnerCall.env?.SQLFLOW_PG_PASSWORD).toMatch(/^[0-9a-f]{64}$/);
  });

  it("reports a missing assignment database as SandboxDbMissingError", async () => {
    await VercelSandbox.provision(7, 5);
    const sandbox = await VercelSandbox.existingStudent(7);

    await expect(VercelSandbox.run(sandbox, 7, 9, "SELECT 1")).rejects.toBeInstanceOf(
      SandboxDbMissingError,
    );
  });

  it("reports a student without a sandbox as a 404 from the SDK", async () => {
    await expect(VercelSandbox.existingStudent(99)).rejects.toMatchObject({
      response: { status: 404 },
    });
  });
});

describe("VercelSandbox.beginGrading", () => {
  it("grades in a throwaway database and removes it afterwards", async () => {
    await VercelSandbox.provision(7, 5);
    const grading = await VercelSandbox.beginGrading(7, 5);
    const sandbox = sandboxOf(7);

    const gradeDb = [...sandbox.databases].find((db) => db.startsWith("g_"));
    expect(gradeDb).toBeDefined();
    expect(sandbox.databases.has("a5")).toBe(true);

    await grading.run("SELECT 1");
    expect(sandbox.runnerDbs.at(-1)).toBe(gradeDb);

    await grading.finish();
    expect(sandbox.databases.has(gradeDb!)).toBe(false);
    expect(sandbox.databases.has("a5")).toBe(true);
    expect(sandbox.stopped).toBeGreaterThanOrEqual(2);
  });

  it("resets role-level settings before seeding the grading database", async () => {
    await VercelSandbox.provision(7, 5);
    await VercelSandbox.beginGrading(7, 5);
    const sandbox = sandboxOf(7);

    const resetIndex = sandbox.commands.findIndex((c) =>
      c.args.includes("ALTER ROLE student RESET ALL"),
    );

    const gradeCreateIndex = sandbox.commands.findIndex(
      (c) => c.args.includes("/usr/bin/createdb") && c.args.at(-1)!.startsWith("g_"),
    );

    expect(resetIndex).toBeGreaterThan(-1);
    expect(resetIndex).toBeLessThan(gradeCreateIndex);
  });

  it("cleans up and rethrows when the grading database cannot be seeded", async () => {
    await VercelSandbox.provision(7, 5);
    assignmentExists = false;
    const before = sandboxOf(7).stopped;

    await expect(VercelSandbox.beginGrading(7, 5)).rejects.toThrow("Assignment not found");
    expect([...sandboxOf(7).databases].some((db) => db.startsWith("g_"))).toBe(false);
    expect(sandboxOf(7).stopped).toBe(before + 1);
  });
});

describe("VercelSandbox cleanup helpers", () => {
  it("drops only the requested assignment databases", async () => {
    await VercelSandbox.provision(7, 5);
    await VercelSandbox.provision(7, 6);

    const result = await VercelSandbox.dropAssignmentDbs(7, [5]);

    expect(result).toBe(true);
    expect([...sandboxOf(7).databases]).toEqual(["a6"]);
  });

  it("returns false when the student has no sandbox", async () => {
    expect(await VercelSandbox.dropAssignmentDbs(99, [5])).toBe(false);
    expect(await VercelSandbox.deleteStudent(99)).toBe(false);
  });

  it("deletes the whole sandbox for a student", async () => {
    await VercelSandbox.provision(7, 5);
    const sandbox = sandboxOf(7);

    expect(await VercelSandbox.deleteStudent(7)).toBe(true);
    expect(sandbox.deleted).toBe(true);
  });
});
