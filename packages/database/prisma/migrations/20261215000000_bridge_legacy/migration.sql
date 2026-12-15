-- Bring the original Prisma baseline up to the last node-pg-migrate schema.
ALTER TABLE users ADD COLUMN email_verified boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN image text;
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;

DROP TABLE sessions;
CREATE TABLE sessions (
  id bigserial PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  ip text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_id_index ON sessions(user_id);

CREATE TABLE accounts (
  id bigserial PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id text NOT NULL,
  provider_id text NOT NULL,
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  password text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  issuer text NOT NULL
);
CREATE INDEX accounts_user_id_index ON accounts(user_id);

CREATE TABLE verifications (
  id bigserial PRIMARY KEY,
  identifier text NOT NULL,
  value text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX verifications_identifier_index ON verifications(identifier);

ALTER TABLE attempts ADD COLUMN sandbox_db text UNIQUE;
ALTER TABLE attempts ADD COLUMN sandbox_provisioned_at timestamptz;
ALTER TABLE test_cases ADD COLUMN validation_sql text;
ALTER TABLE submissions DROP CONSTRAINT submissions_status_check;
ALTER TABLE submissions ADD CONSTRAINT submissions_status_check
  CHECK (status IN ('pending', 'evaluating', 'completed', 'failed', 'cancelled'));

ALTER TABLE submissions ADD COLUMN job_id uuid;
CREATE UNIQUE INDEX submissions_job_id_unique_idx ON submissions(job_id) WHERE job_id IS NOT NULL;
ALTER TABLE query_executions ADD COLUMN job_id uuid;
CREATE UNIQUE INDEX query_executions_job_id_unique_idx ON query_executions(job_id) WHERE job_id IS NOT NULL;
CREATE UNIQUE INDEX assignments_title_active_unique_idx ON assignments(title) WHERE deleted_at IS NULL;

CREATE TABLE metrics_execution_daily (
  day date NOT NULL,
  kind text NOT NULL,
  is_select boolean NOT NULL,
  status text NOT NULL,
  duration_bucket_ms integer NOT NULL,
  runs integer NOT NULL,
  CONSTRAINT metrics_execution_daily_pk PRIMARY KEY (day, kind, is_select, status, duration_bucket_ms)
);
CREATE TABLE metrics_queue_daily (
  day date NOT NULL,
  job_type text NOT NULL,
  wait_bucket_ms bigint NOT NULL,
  runs integer NOT NULL,
  CONSTRAINT metrics_queue_daily_pk PRIMARY KEY (day, job_type, wait_bucket_ms)
);
