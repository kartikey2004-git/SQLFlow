import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError } from "better-auth/api";
import { prisma } from "@sql-learn/database";
import { PasswordService } from "./password.service";
import { isEmailConfigured, sendEmail } from "./email";

const socialProviders: NonNullable<Parameters<typeof betterAuth>[0]["socialProviders"]> = {};

if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  socialProviders.google = {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  };
}

if (process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET) {
  socialProviders.github = {
    clientId: process.env.GITHUB_CLIENT_ID,
    clientSecret: process.env.GITHUB_CLIENT_SECRET,
  };
}

export const auth = betterAuth({
  appName: "SQL Learn",
  baseURL: process.env.BETTER_AUTH_URL,
  basePath: "/auth",
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: (process.env.CORS_ORIGIN ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  databaseHooks: {
    user: {
      create: {
        // Pilot guard: cap total accounts so free-tier quotas cannot be exhausted by the public.
        before: async () => {
          const max = Number(process.env.MAX_USERS);

          if (!Number.isFinite(max) || max <= 0) return;

          const count = await prisma.users.count({ where: { deleted_at: null } });

          if (count >= max) {
            throw new APIError("FORBIDDEN", { message: "Sign-ups are closed for this pilot." });
          }
        },
      },
    },
  },
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production",
    ...(process.env.COOKIE_DOMAIN
      ? { crossSubDomainCookies: { enabled: true, domain: process.env.COOKIE_DOMAIN } }
      : {}),
    defaultCookieAttributes: { sameSite: "lax", httpOnly: true },
    database: {
      generateId: "serial",
    },
  },
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
    minPasswordLength: 8,
    resetPasswordTokenExpiresIn: 60 * 60,
    // Only enabled when an email provider is configured; otherwise reset requests are rejected.
    ...(isEmailConfigured()
      ? {
          sendResetPassword: async ({ user, url }: { user: { email: string }; url: string }) => {
            await sendEmail({
              to: user.email,
              subject: "Reset your SQL Learn password",
              text: `Someone asked to reset the password for your SQL Learn account.\n\nChoose a new password here (the link expires in one hour):\n${url}\n\nIf this wasn't you, you can ignore this email.`,
            });
          },
        }
      : {}),
    password: {
      hash: (password) => PasswordService.hash(password),
      verify: ({ hash, password }) => PasswordService.verify(hash, password),
    },
  },
  socialProviders,
  user: {
    modelName: "users",
    fields: {
      name: "display_name",
      emailVerified: "email_verified",
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
    additionalFields: {
      role: { type: "string", input: false, defaultValue: "student" },
    },
    deleteUser: { enabled: true },
  },
  session: {
    modelName: "sessions",
    fields: {
      userId: "user_id",
      expiresAt: "expires_at",
      ipAddress: "ip",
      userAgent: "user_agent",
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
  },
  account: {
    modelName: "accounts",
    fields: {
      userId: "user_id",
      accountId: "account_id",
      providerId: "provider_id",
      accessToken: "access_token",
      refreshToken: "refresh_token",
      accessTokenExpiresAt: "access_token_expires_at",
      refreshTokenExpiresAt: "refresh_token_expires_at",
      idToken: "id_token",
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
  },
  verification: {
    modelName: "verifications",
    fields: {
      expiresAt: "expires_at",
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
  },
  rateLimit: {
    enabled: true,
    customRules: {
      "/sign-in/email": { window: 60 * 20, max: 8 },
      "/sign-up/email": { window: 60 * 20, max: 8 },
    },
  },
});
