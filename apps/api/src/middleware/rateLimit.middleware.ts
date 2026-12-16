import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import type { Request, RequestHandler } from "express";
import { asyncHandler } from "../utils/asyncHandler";

const byUserOrIp = (req: Request): string =>
  req.user?.id ? `user:${req.user.id}` : `ip:${ipKeyGenerator(req.ip ?? "")}`;

const hasRedis = Boolean(
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN,
);

const redis = hasRedis ? Redis.fromEnv() : null;

function limiter(
  name: string,
  limit: number,
  windowSeconds: number,
  message: string,
): RequestHandler {
  if (!redis) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required in production",
      );
    }

    return rateLimit({
      windowMs: windowSeconds * 1000,
      limit,
      standardHeaders: true,
      legacyHeaders: false,
      keyGenerator: byUserOrIp,
      message: { success: false, message, data: null, errors: [] },
    });
  }

  const ratelimit = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(limit, `${windowSeconds} s`),
    prefix: `sqlflow:ratelimit:${name}`,
  });

  return asyncHandler(async (req, res, next) => {
    const result = await ratelimit.limit(byUserOrIp(req));
    res.setHeader("RateLimit-Limit", result.limit);
    res.setHeader("RateLimit-Remaining", result.remaining);
    res.setHeader("RateLimit-Reset", Math.ceil(result.reset / 1000));

    if (!result.success) {
      res.status(429).json({ success: false, message, data: null, errors: [] });

      return;
    }

    next();
  });
}

export const executeRateLimiter = limiter(
  "execute",
  30,
  60,
  "Too many query executions - slow down",
);
export const gradeRateLimiter = limiter(
  "grade",
  15,
  60,
  "Too many submissions - slow down",
);
export const hintRateLimiter = limiter(
  "hint",
  30,
  900,
  "Too many hint requests - slow down",
);
export const sandboxLifecycleRateLimiter = limiter(
  "sandbox",
  10,
  60,
  "Too many sandbox requests - slow down",
);
export const jobReadRateLimiter = limiter(
  "job-read",
  240,
  60,
  "Too many job status requests - slow down",
);
