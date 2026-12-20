import "dotenv/config";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import cors from "cors";
import { waitUntil } from "@vercel/functions";
import { toNodeHandler } from "better-auth/node";
import { auth } from "@sql-learn/auth";
import { pool } from "@sql-learn/database";
import { loadApiEnv, parseCorsOrigins } from "./config/env";
import { ApiError } from "./utils/ApiError";
import { logger, requestLogger } from "./utils/logger";
import { trackServerError } from "./utils/errorTracking";
import { registry, httpRequestDuration } from "./utils/metrics";
import assignmentRoutes from "./routes/assignment.routes";
import sandboxRoutes from "./routes/sandbox.routes";
import progressRoutes from "./routes/progress.routes";
import hintRoutes from "./routes/hint.routes";
import cleanupRoutes from "./routes/cleanup.routes";

export const createApp = () => {
  if (process.env.NODE_ENV === "production") loadApiEnv();
  const app = express();
  app.set("trust proxy", 1);

  const corsOrigin = parseCorsOrigins(process.env.CORS_ORIGIN);

  if (corsOrigin.length === 0) {
    throw new Error("CORS_ORIGIN must be set - refusing to start without it (see .env.example)");
  }

  app.use(cors({ origin: corsOrigin, credentials: true }));

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    next();
  });

  // Vercel's CDN honors upstream cache headers on proxied rewrites, so keep
  // session and per-user responses out of any shared cache.
  app.use(["/auth", "/sandbox", "/progress", "/hints", "/cleanup"], (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  app.use(requestLogger);

  app.use((req, res, next) => {
    const start = process.hrtime.bigint();
    res.on("finish", () => {
      const durationSeconds = Number(process.hrtime.bigint() - start) / 1e9;
      const route = req.route?.path ? `${req.baseUrl}${req.route.path}` : "unmatched";
      httpRequestDuration.observe(
        { method: req.method, route, status_code: String(res.statusCode) },
        durationSeconds,
      );
    });

    next();
  });

  app.all("/auth/*splat", toNodeHandler(auth));

  app.use(express.json());

  app.get("/livez", (_req, res) => {
    res.json({ ok: true });
  });

  app.get("/health", async (_req, res) => {
    try {
      await pool.query("SELECT 1");
      res.json({ ok: true, postgres: true });
    } catch (error) {
      logger.error({ err: error }, "Health check failed");
      res.status(503).json({ ok: false });
    }
  });

  app.get("/metrics", async (req, res) => {
    const token = process.env.METRICS_TOKEN;

    if (token) {
      if (req.header("x-metrics-token") !== token) {
        res.status(401).json({ success: false, message: "Unauthorized" });

        return;
      }
    } else if (process.env.NODE_ENV === "production") {
      res.status(404).end();

      return;
    }

    res.set("Content-Type", registry.contentType);
    res.end(await registry.metrics());
  });

  app.use("/assignments", assignmentRoutes);
  app.use("/sandbox", sandboxRoutes);
  app.use("/progress", progressRoutes);
  app.use("/hints", hintRoutes);
  app.use("/cleanup", cleanupRoutes);

  app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
    (req.log ?? logger).error({ errorType: err.name, statusCode: (err as ApiError).statusCode ?? 500 }, "Request failed");

    if (!(err instanceof ApiError)) {
      // waitUntil keeps the serverless instance alive until the report is sent (plain promise elsewhere).
      waitUntil(trackServerError(err, `${req.method} ${req.route?.path ?? "unmatched"}`).catch(() => {}));
    }

    const bodyErr = err as Error & { status?: number; statusCode?: number; type?: string };
    const bodyStatus = bodyErr.status ?? bodyErr.statusCode;

    if (
      !(err instanceof ApiError) &&
      typeof bodyErr.type === "string" &&
      (bodyStatus === 400 || bodyStatus === 413)
    ) {
      return res.status(bodyStatus).json({
        success: false,
        message: bodyStatus === 413 ? "Request body too large" : "Invalid request body",
        data: null,
        errors: [],
      });
    }

    if (err instanceof ApiError) {
      return res.status(err.statusCode).json({
        success: err.success,
        message: err.message,
        data: err.data,
        errors: err.errors,
      });
    }

    res.status(500).json({
      success: false,
      message: "Internal server error",
      data: null,
      errors: [],
    });
  });

  return app;
};

export default createApp();
