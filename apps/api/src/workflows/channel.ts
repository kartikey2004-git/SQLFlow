import { realtime, staticSchema } from "inngest";

export const jobChannel = realtime.channel({
  name: ({ jobId }: { jobId: string }) => `job:${jobId}`,
  topics: {
    status: {
      schema: staticSchema<{ jobId: string; state: string; output: unknown }>(),
    },
  },
});
