import { fileURLToPath } from "node:url";
import path from "node:path";
import dotenv from "dotenv";
import pg from "pg";
import { attachDatabasePool } from "@vercel/functions";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";

dotenv.config({
  path: path.join(path.dirname(fileURLToPath(import.meta.url)), "../.env"),
});

const prismaPool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: Number(process.env.POSTGRES_POOL_MAX ?? 5),
  idleTimeoutMillis: 5_000,
});

attachDatabasePool(prismaPool);

const adapter = new PrismaPg(prismaPool);

export const prisma = new PrismaClient({ adapter });

export * from "./generated/prisma/client";
