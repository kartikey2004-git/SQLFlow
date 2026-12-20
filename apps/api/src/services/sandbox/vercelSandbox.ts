import { createHmac, randomUUID } from "node:crypto";
import { Sandbox } from "@vercel/sandbox";
import type { QueryResult } from "@sql-learn/types";
import type { SampleTableRow } from "../../repositories/assignment.repository";
import { AssignmentRepository } from "../../repositories/assignment.repository";
import { splitStatements } from "./scriptRunner";
import { quoteIdent, quoteLiteral } from "./sandboxDb";

/**
 * One persistent Vercel Sandbox per student (`student-u<id>`), holding one PostgreSQL
 * database per assignment (`a<assignmentId>`). Grading runs in a throwaway database
 * (`g_<random>`) inside the same sandbox. Jobs for one student must therefore run one
 * at a time (the workflows enforce this with a per-user concurrency key).
 *
 * Isolation boundary: the sandbox VM (network deny-all). Every student has their own VM,
 * so databases for different assignments only ever belong to the same student.
 */

export class SandboxDbMissingError extends Error {
  constructor(readonly database: string) {
    super(`Sandbox database ${database} does not exist`);
    this.name = "SandboxDbMissingError";
  }
}

const DB_NAME = /^[a-z][a-z0-9_]{0,62}$/;

const assertDb = (db: string): string => {
  if (!DB_NAME.test(db)) throw new Error(`Invalid sandbox database name: ${db}`);

  return db;
};

const dbName = (assignmentId: number): string => {
  if (!Number.isSafeInteger(assignmentId) || assignmentId <= 0)
    throw new Error(`Invalid assignment id: ${assignmentId}`);

  return assertDb(`a${assignmentId}`);
};

const image = () => {
  const value = process.env.SANDBOX_POSTGRES_IMAGE;
  if (!value)
    throw new Error(
      "SANDBOX_POSTGRES_IMAGE must reference a PostgreSQL image in Vercel Container Registry",
    );

  return value;
};

const password = (name: string) => {
  const secret = process.env.SANDBOX_ROLE_SECRET;
  if (!secret)
    throw new Error("SANDBOX_ROLE_SECRET is required for sandbox PostgreSQL");

  return createHmac("sha256", secret).update(name).digest("hex");
};

const runChecked = async (
  sandbox: Sandbox,
  cmd: string,
  args: string[],
  sudo = false,
) => {
  const result = await sandbox.runCommand({ cmd, args, sudo });
  if (result.exitCode !== 0)
    throw new Error(`${cmd} failed: ${(await result.stderr()).slice(0, 500)}`);
};

async function startPostgres(sandbox: Sandbox) {
  const ready = await sandbox.runCommand("/usr/bin/pg_isready", ["-q"]);
  if (ready.exitCode === 0) return;
  await runChecked(
    sandbox,
    "/usr/bin/pg_ctlcluster",
    ["15", "main", "start"],
    true,
  );
}

const asPostgres = (args: string[]) => ["-u", "postgres", "--", ...args];

async function psqlAdmin(sandbox: Sandbox, sql: string) {
  await runChecked(
    sandbox,
    "/usr/sbin/runuser",
    asPostgres(["/usr/bin/psql", "-v", "ON_ERROR_STOP=1", "-c", sql]),
    true,
  );
}

async function dbExists(sandbox: Sandbox, db: string): Promise<boolean> {
  const result = await sandbox.runCommand({
    cmd: "/usr/sbin/runuser",
    args: asPostgres([
      "/usr/bin/psql",
      "-tA",
      "-c",
      `SELECT 1 FROM pg_database WHERE datname = ${quoteLiteral(db)}`,
    ]),
    sudo: true,
  });

  if (result.exitCode !== 0)
    throw new Error(
      `database lookup failed: ${(await result.stderr()).slice(0, 500)}`,
    );

  return (await result.stdout()).trim() === "1";
}

async function createDb(sandbox: Sandbox, db: string) {
  await runChecked(
    sandbox,
    "/usr/sbin/runuser",
    asPostgres(["/usr/bin/createdb", "-O", "student", assertDb(db)]),
    true,
  );
}

async function dropDb(sandbox: Sandbox, db: string) {
  await runChecked(
    sandbox,
    "/usr/sbin/runuser",
    asPostgres(["/usr/bin/dropdb", "--if-exists", "--force", assertDb(db)]),
    true,
  );
}

function seedSql(tables: SampleTableRow[]): string[] {
  const sql: string[] = [];

  for (const table of tables) {
    sql.push(
      `CREATE TABLE public.${quoteIdent(table.tableName)} (${table.columns.map((c) => `${quoteIdent(c.columnName)} ${c.dataType}`).join(", ")})`,
    );

    for (const row of table.rows) {
      const names = table.columns
        .map((c) => quoteIdent(c.columnName))
        .join(", ");

      const values = table.columns
        .map((c) => {
          const value = row[c.columnName];
          if (value == null) return "NULL";
          if (typeof value === "number" || typeof value === "boolean")
            return String(value);

          return quoteLiteral(
            typeof value === "string" ? value : JSON.stringify(value),
          );
        })
        .join(", ");

      sql.push(
        `INSERT INTO public.${quoteIdent(table.tableName)} (${names}) VALUES (${values})`,
      );
    }
  }

  return sql;
}

/** Runs once when a student's sandbox is first created: start PostgreSQL and create the role. */
async function initializeBase(sandbox: Sandbox, name: string) {
  await startPostgres(sandbox);
  await psqlAdmin(
    sandbox,
    `CREATE ROLE student LOGIN PASSWORD ${quoteLiteral(password(name))}`,
  );
}

/** Creates one assignment database owned by the student role and fills it with the sample data. */
async function seedAssignmentDb(
  sandbox: Sandbox,
  name: string,
  db: string,
  assignmentId: number,
) {
  const assignment = await AssignmentRepository.findPublicById(assignmentId);
  if (!assignment) throw new Error("Assignment not found");

  await createDb(sandbox, db);

  try {
    const result = await execute(
      sandbox,
      name,
      db,
      seedSql(assignment.sample_tables),
    );

    const failure = result.statements.find((s) => s.error);
    if (failure)
      throw new Error(`Sandbox seed failed: ${failure.error?.message}`);
  } catch (error) {
    await dropDb(sandbox, db).catch(() => {});

    throw error;
  }
}

async function execute(
  sandbox: Sandbox,
  name: string,
  db: string,
  statements: string[],
): Promise<QueryResult> {
  const id = randomUUID();
  const input = `input-${id}.json`;
  const output = `output-${id}.json`;
  await sandbox.writeFiles([
    { path: input, content: Buffer.from(JSON.stringify({ statements })) },
  ]);

  try {
    const result = await sandbox.runCommand({
      cmd: "/usr/bin/python3",
      args: [
        "/opt/sqlflow/runner.py",
        `/vercel/sandbox/${input}`,
        `/vercel/sandbox/${output}`,
      ],
      env: {
        SQLFLOW_PG_PASSWORD: password(name),
        SQLFLOW_PG_DB: assertDb(db),
      },
    });

    if (result.exitCode !== 0) {
      const stderr = await result.stderr();
      if (/database "[^"]*" does not exist/.test(stderr))
        throw new SandboxDbMissingError(db);

      throw new Error(`Sandbox runner failed: ${stderr.slice(0, 500)}`);
    }

    const bytes = await sandbox.readFileToBuffer({ path: output });
    if (!bytes) throw new Error("Sandbox runner produced no result");

    return JSON.parse(bytes.toString("utf8")) as QueryResult;
  } finally {
    await sandbox
      .runCommand("/usr/bin/rm", [
        "-f",
        `/vercel/sandbox/${input}`,
        `/vercel/sandbox/${output}`,
      ])
      .catch(() => {});
  }
}

/** Stops the sandbox (saving its snapshot) after the work; never masks the work's own error. */
async function stopAfter<T>(
  sandbox: Sandbox,
  work: () => Promise<T>,
): Promise<T> {
  let result: T;

  try {
    result = await work();
  } catch (error) {
    await sandbox.stop().catch(() => {});

    throw error;
  }

  await sandbox.stop();

  return result;
}

const isNotFound = (error: unknown) =>
  (error as { response?: { status?: number } } | null)?.response?.status ===
  404;

export interface GradingHandle {
  run(sql: string): Promise<QueryResult>;
  finish(): Promise<void>;
}

export const VercelSandbox = {
  /** Sandbox name for a student. */
  name(userId: number) {
    return `student-u${userId}`;
  },
  dbName,
  /** Value stored in attempts.sandbox_db: `<sandbox name>/<database name>`. */
  ref(userId: number, assignmentId: number) {
    return `${this.name(userId)}/${dbName(assignmentId)}`;
  },
  async student(userId: number) {
    const name = this.name(userId);

    return Sandbox.getOrCreate({
      name,
      image: image(),
      persistent: true,
      resources: { vcpus: 1 },
      networkPolicy: "deny-all",
      timeout: 300_000,
      keepLastSnapshots: { count: 1 },
      onCreate: (created) => initializeBase(created, name),
      onResume: startPostgres,
    });
  },
  async existingStudent(userId: number) {
    return Sandbox.get({
      name: this.name(userId),
      resume: true,
      onResume: startPostgres,
    });
  },
  /**
   * Makes sure the student's database for this assignment exists. With `reset`, drops and
   * rebuilds only that assignment's database; other assignments are untouched.
   */
  async provision(userId: number, assignmentId: number, reset = false) {
    const name = this.name(userId);
    const db = dbName(assignmentId);
    const sandbox = await this.student(userId);

    const created = await stopAfter(sandbox, async () => {
      await startPostgres(sandbox);
      const exists = await dbExists(sandbox, db);
      if (exists && !reset) return false;
      if (exists) await dropDb(sandbox, db);
      await seedAssignmentDb(sandbox, name, db, assignmentId);

      return true;
    });

    return { ref: this.ref(userId, assignmentId), created };
  },
  async run(
    sandbox: Sandbox,
    userId: number,
    assignmentId: number,
    sql: string,
  ): Promise<QueryResult> {
    return execute(
      sandbox,
      this.name(userId),
      dbName(assignmentId),
      await splitStatements(sql),
    );
  },
  /**
   * Grading runs in a fresh throwaway database inside the student's sandbox. Role-level
   * settings are reset first so earlier student statements cannot influence grading.
   */
  async beginGrading(
    userId: number,
    assignmentId: number,
  ): Promise<GradingHandle> {
    const name = this.name(userId);
    const sandbox = await this.student(userId);
    const db = assertDb(`g_${randomUUID().replace(/-/g, "").slice(0, 16)}`);

    const cleanup = async () => {
      await dropDb(sandbox, db).catch(() => {});
      await sandbox.stop().catch(() => {});
    };

    try {
      await startPostgres(sandbox);
      await psqlAdmin(sandbox, "ALTER ROLE student RESET ALL");
      await seedAssignmentDb(sandbox, name, db, assignmentId);
    } catch (error) {
      await cleanup();

      throw error;
    }

    return {
      run: async (sql: string) =>
        execute(sandbox, name, db, await splitStatements(sql)),
      finish: cleanup,
    };
  },
  /** Drops the given assignments' databases; returns false when the student has no sandbox. */
  async dropAssignmentDbs(userId: number, assignmentIds: number[]) {
    let sandbox: Sandbox;

    try {
      sandbox = await this.existingStudent(userId);
    } catch (error) {
      if (isNotFound(error)) return false;

      throw error;
    }

    await stopAfter(sandbox, async () => {
      await startPostgres(sandbox);
      for (const id of assignmentIds) await dropDb(sandbox, dbName(id));
    });

    return true;
  },
  /** Deletes the student's whole sandbox; returns false when it did not exist. */
  async deleteStudent(userId: number) {
    try {
      const existing = await Sandbox.get({ name: this.name(userId) });
      await existing.delete();

      return true;
    } catch (error) {
      if (isNotFound(error)) return false;

      throw error;
    }
  },
};
