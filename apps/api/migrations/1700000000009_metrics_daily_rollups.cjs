exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.createTable("metrics_execution_daily", {
    day: { type: "date", notNull: true },
    kind: { type: "text", notNull: true },
    is_select: { type: "boolean", notNull: true },
    status: { type: "text", notNull: true },
    duration_bucket_ms: { type: "integer", notNull: true },
    runs: { type: "integer", notNull: true },
  });
  pgm.addConstraint("metrics_execution_daily", "metrics_execution_daily_pk", {
    primaryKey: ["day", "kind", "is_select", "status", "duration_bucket_ms"],
  });

  pgm.createTable("metrics_queue_daily", {
    day: { type: "date", notNull: true },
    job_type: { type: "text", notNull: true },
    wait_bucket_ms: { type: "bigint", notNull: true },
    runs: { type: "integer", notNull: true },
  });
  pgm.addConstraint("metrics_queue_daily", "metrics_queue_daily_pk", {
    primaryKey: ["day", "job_type", "wait_bucket_ms"],
  });
};

exports.down = (pgm) => {
  pgm.dropTable("metrics_queue_daily", { ifExists: true });
  pgm.dropTable("metrics_execution_daily", { ifExists: true });
};
