CREATE TABLE app_jobs (
  id uuid PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assignment_id bigint NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  type text NOT NULL,
  payload jsonb NOT NULL,
  state text NOT NULL DEFAULT 'created',
  output jsonb,
  idempotency_key text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT app_jobs_state_check CHECK (state IN ('created', 'active', 'completed', 'failed', 'cancelled'))
);
CREATE UNIQUE INDEX app_jobs_user_id_idempotency_key_idx
  ON app_jobs(user_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE UNIQUE INDEX app_jobs_one_active_per_user_idx
  ON app_jobs(user_id) WHERE state IN ('created', 'active');

CREATE TABLE app_outbox (
  id uuid PRIMARY KEY,
  job_id uuid NOT NULL REFERENCES app_jobs(id) ON DELETE CASCADE,
  event_name text NOT NULL,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX app_outbox_unpublished_idx ON app_outbox(created_at) WHERE published_at IS NULL;
