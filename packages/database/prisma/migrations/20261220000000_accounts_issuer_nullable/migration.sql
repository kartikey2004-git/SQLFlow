-- Better Auth 1.7.7 no longer writes accounts.issuer; keep the column but allow NULL.
ALTER TABLE "accounts" ALTER COLUMN "issuer" DROP NOT NULL;
