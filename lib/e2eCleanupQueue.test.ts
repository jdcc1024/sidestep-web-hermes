import { describe, expect, it } from "vitest";
import { createCleanupQueue } from "./e2eCleanupQueue";

// Spec: backlog/TS-03-e2e-seed-spawn-and-flake-waits.md §2 and ## Logic.
// Contract assumed (the issue says "a tiny queue with enqueue(label, job) and
// drain()"): lib/e2eCleanupQueue.ts exports `createCleanupQueue()` returning
// { enqueue(label, job), drain() }. The build must use that name.

const later = (ms: number, fn: () => void = () => {}) =>
  new Promise<void>((r) => setTimeout(() => (fn(), r()), ms));

describe("e2eCleanupQueue", () => {
  it("should resolve drain() on an empty queue", async () => {
    await expect(createCleanupQueue().drain()).resolves.toBeUndefined();
  });

  it("should resolve drain() only after every enqueued job has settled", async () => {
    const q = createCleanupQueue();
    const done: string[] = [];
    q.enqueue("slow", () => later(40, () => done.push("slow")));
    q.enqueue("fast", () => later(5, () => done.push("fast")));
    await q.drain();
    expect(done.sort()).toEqual(["fast", "slow"]);
  });

  it("should not block enqueue on the job", async () => {
    const q = createCleanupQueue();
    let finished = false;
    q.enqueue("bg", () => later(30, () => (finished = true)));
    expect(finished).toBe(false);
    await q.drain();
    expect(finished).toBe(true);
  });

  it("should reject drain() naming the failed label while the other jobs still run", async () => {
    const q = createCleanupQueue();
    const ran: string[] = [];
    q.enqueue("ok-before", async () => void ran.push("ok-before"));
    q.enqueue("tag-bad", async () => {
      await later(5);
      throw new Error("boom");
    });
    q.enqueue("ok-after", () => later(20, () => ran.push("ok-after")));
    await expect(q.drain()).rejects.toThrow(/tag-bad/);
    expect(ran.sort()).toEqual(["ok-after", "ok-before"]);
  });

  it("should name every failed label when several jobs fail", async () => {
    const q = createCleanupQueue();
    q.enqueue("bad-1", async () => {
      throw new Error("x");
    });
    q.enqueue("bad-2", async () => {
      throw new Error("y");
    });
    const err = await q.drain().then(
      () => null,
      (e: Error) => e,
    );
    expect(err?.message).toMatch(/bad-1/);
    expect(err?.message).toMatch(/bad-2/);
  });
});
