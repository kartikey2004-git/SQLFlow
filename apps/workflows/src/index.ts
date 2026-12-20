import "dotenv/config";
import express from "express";
import { serve } from "inngest/express";
import { inngest } from "@sql-learn/api/workflows-client";
import { functions } from "@sql-learn/api/workflows";

if (process.env.NODE_ENV === "production") {
  for (const key of [
    "POSTGRES_URL",
    "INNGEST_EVENT_KEY",
    "INNGEST_SIGNING_KEY",
    "SANDBOX_POSTGRES_IMAGE",
    "SANDBOX_ROLE_SECRET",
  ]) {
    if (!process.env[key])
      throw new Error(`${key} is required for production workflows`);
  }

  if (process.env.SANDBOX_BACKEND !== "vercel") {
    throw new Error("Production workflows require SANDBOX_BACKEND=vercel");
  }
}

const app = express();
app.use(express.json({ limit: "4mb" }));
app.get("/health", (_req, res) => res.json({ ok: true }));
app.use("/api/inngest", serve({ client: inngest, functions }));

export default app;
