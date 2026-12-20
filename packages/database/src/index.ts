import pkg from "pg";
import { attachDatabasePool } from "@vercel/functions";
import "dotenv/config";
import { logger } from "./logger";

export * from "./prisma";

const { Pool, types } = pkg;

types.setTypeParser(20, (value: string) => parseInt(value, 10));

export const pool = new Pool({
  connectionString: process.env.POSTGRES_URL,
  max: Number(process.env.POSTGRES_POOL_MAX ?? 5),
  connectionTimeoutMillis: 10_000,
  idleTimeoutMillis: 5_000,
});

// On Vercel, lets idle connections close before the function instance is suspended.
// A no-op outside Vercel.
attachDatabasePool(pool);

pool.on("error", (err) => {
  logger.error({ err }, "Unexpected error on idle admin Postgres client");
});

export const connectPostgres = async () => {
  const client = await pool.connect();
  client.release();
  logger.info("Postgres connected");
};
