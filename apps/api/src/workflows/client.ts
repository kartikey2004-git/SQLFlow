import { Inngest } from "inngest";

export const inngest = new Inngest({ id: "sqlflow" });

export const eventNameByJobType = {
  init_sandbox: "sandbox/init.requested",
  execute_query: "sandbox/execute.requested",
  reset_sandbox: "sandbox/reset.requested",
  evaluate_submission: "sandbox/grade.requested",
  generate_hint: "hints/generate.requested",
} as const;
