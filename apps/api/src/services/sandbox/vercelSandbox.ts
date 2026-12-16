import { createHmac, randomUUID } from "node:crypto";
import { Sandbox } from "@vercel/sandbox";
import type { QueryResult } from "@sql-learn/types";
import type { SampleTableRow } from "../../repositories/assignment.repository";
import { AssignmentRepository } from "../../repositories/assignment.repository";
import { splitStatements } from "./scriptRunner";
import { quoteIdent, quoteLiteral } from "./sandboxDb";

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

async function initialize(
  sandbox: Sandbox,
  name: string,
  assignmentId: number,
) {
  await startPostgres(sandbox);
  const assignment = await AssignmentRepository.findPublicById(assignmentId);
  if (!assignment) throw new Error("Assignment not found");
  const roleSql = `CREATE ROLE student LOGIN PASSWORD ${quoteLiteral(password(name))}`;
  await runChecked(
    sandbox,
    "/usr/sbin/runuser",
    [
      "-u",
      "postgres",
      "--",
      "/usr/bin/psql",
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      roleSql,
    ],
    true,
  );

  await runChecked(
    sandbox,
    "/usr/sbin/runuser",
    ["-u", "postgres", "--", "/usr/bin/createdb", "-O", "student", "workspace"],
    true,
  );

  const result = await execute(
    sandbox,
    name,
    seedSql(assignment.sample_tables),
  );

  const failure = result.statements.find((s) => s.error);
  if (failure)
    throw new Error(`Sandbox seed failed: ${failure.error?.message}`);
}

async function execute(
  sandbox: Sandbox,
  name: string,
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
      env: { SQLFLOW_PG_PASSWORD: password(name) },
    });

    if (result.exitCode !== 0)
      throw new Error(
        `Sandbox runner failed: ${(await result.stderr()).slice(0, 500)}`,
      );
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

export const VercelSandbox = {
  name(userId: number, assignmentId: number) {
    return `student-u${userId}-a${assignmentId}`;
  },
  async student(userId: number, assignmentId: number) {
    const name = this.name(userId, assignmentId);
    const sandbox = await Sandbox.getOrCreate({
      name,
      image: image(),
      persistent: true,
      networkPolicy: "deny-all",
      timeout: 300_000,
      keepLastSnapshots: { count: 1 },
      onCreate: (created) => initialize(created, name, assignmentId),
      onResume: startPostgres,
    });

    return sandbox;
  },
  async existingStudent(userId: number, assignmentId: number) {
    return Sandbox.get({
      name: this.name(userId, assignmentId),
      resume: true,
      onResume: startPostgres,
    });
  },
  async reset(userId: number, assignmentId: number) {
    const name = this.name(userId, assignmentId);

    try {
      const existing = await Sandbox.get({ name });
      await existing.delete();
    } catch (error) {
      if (
        (error as { response?: { status?: number } }).response?.status !== 404
      )
        throw error;
    }

    return this.student(userId, assignmentId);
  },
  async grading(assignmentId: number) {
    const name = `grade-${randomUUID()}`;
    const sandbox = await Sandbox.create({
      name,
      image: image(),
      persistent: false,
      networkPolicy: "deny-all",
      timeout: 300_000,
    });

    try {
      await initialize(sandbox, name, assignmentId);

      return { sandbox, name };
    } catch (error) {
      await sandbox.stop().catch(() => {});

      throw error;
    }
  },
  async run(sandbox: Sandbox, name: string, sql: string): Promise<QueryResult> {
    return execute(sandbox, name, await splitStatements(sql));
  },
};
