ALTER TABLE app_jobs
  ADD COLUMN started_at timestamptz,
  ADD COLUMN finished_at timestamptz;

CREATE INDEX app_jobs_finished_at_idx
  ON app_jobs(finished_at) WHERE finished_at IS NOT NULL;
