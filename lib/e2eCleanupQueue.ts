// Background cleanup for E2E tests (TS-03 §2). A test's cleanup starts as soon
// as the test ends but nothing waits on it, so it is off the critical path.
// The worker drains the queue once at teardown: if any cleanup failed, drain()
// rejects naming every failed label, so a leak still fails the run.

export type CleanupQueue = {
  /** Starts `job` now and returns without waiting for it. */
  enqueue(label: string, job: () => Promise<void>): void;
  /** Waits for every job enqueued so far; rejects if any of them failed. */
  drain(): Promise<void>;
};

export function createCleanupQueue(): CleanupQueue {
  const pending: Promise<void>[] = [];
  const failures: { label: string; message: string }[] = [];

  return {
    enqueue(label, job) {
      let started: Promise<void>;
      try {
        started = job();
      } catch (e) {
        // A job that throws before returning its promise is a failure too.
        started = Promise.reject(e);
      }
      pending.push(
        started.catch((e: unknown) => {
          failures.push({
            label,
            message: e instanceof Error ? e.message : String(e),
          });
        }),
      );
    },
    async drain() {
      await Promise.all(pending);
      if (failures.length === 0) return;
      throw new Error(
        `E2E cleanup failed for ${failures.length} tag(s):\n` +
          failures.map((f) => `  ${f.label}: ${f.message}`).join("\n"),
      );
    },
  };
}
