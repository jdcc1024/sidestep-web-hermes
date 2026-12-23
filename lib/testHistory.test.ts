import { mkdtempSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  appendRun,
  flakyInLast,
  readHistory,
  recordGreen,
  statusFor,
} from "./testHistory";

// Spec: backlog/TS-04-test-reports-and-status.md `## Logic`, and
// docs/architecture/trust-last-green-check.md (fingerprint + 7-day freshness).
//
// API pinned by these tests (the issue names the functions; this fixes shapes):
//   appendRun(store, run)          appends one line to <store>/history.jsonl and
//                                  creates <store> if missing. If run.result is
//                                  "pass" it ALSO records green for the layer
//                                  (kind "verify" -> verify, "e2e-full" -> e2e),
//                                  using run.log, run.at/startedAt, run.steps,
//                                  run.flaky and run.fingerprint. "fail",
//                                  "env-fail" and "e2e-rerun" never record green.
//   recordGreen(store, tree, layer, info)   writes <store>/green.json, keyed by
//                                  tree, merging, never erasing other trees/layers.
//   readHistory(store) -> Run[]    parsed history.jsonl, oldest first ([] if none).
//   statusFor(store, tree, env?)   -> { verify, e2e, convexDeployed, flaky }.
//                                  env = { now: Date|number, fingerprint } is the
//                                  CURRENT environment; omitted = no freshness check.
//     layer = { green: true, log, at, ... } | { green: false, reason: string,
//              lastFailure?: { failed, log } }
//   flakyInLast(history, n)        -> [{ ref: {file,line,project,title}, count }]

const T1 = "1".repeat(40);
const T2 = "2".repeat(40);
const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 8, 12, 0, 0);

const FP = { nodeModules: "abc123abc123", envLocal: { mtimeMs: 1000, size: 321 } };
const env = (over: Record<string, unknown> = {}) => ({
  now: NOW,
  fingerprint: FP,
  ...over,
});

const ref = (file: string, line = 10, project = "desktop") => ({
  file,
  line,
  project,
  title: `t ${file}`,
});

let store: string;
beforeEach(() => {
  // A directory that does not exist yet: the writers must create it.
  store = join(mkdtempSync(join(tmpdir(), "testhistory-")), "sidestep-tests");
});

let seq = 0;
function run(over: Record<string, unknown> = {}) {
  seq++;
  const startedAt = new Date(NOW - 60_000 + seq * 1000).toISOString();
  return {
    kind: "verify",
    tree: T1,
    head: "f".repeat(40),
    branch: "feat/x",
    startedAt,
    at: startedAt,
    durationS: 40,
    result: "pass",
    steps: { lint: 5, typecheck: 8, test: 20 },
    counts: { passed: 10, failed: 0, flaky: 0, skipped: 0 },
    failed: [],
    flaky: [],
    log: `/repo/.git/sidestep-tests/verify/${seq}.log`,
    fingerprint: FP,
    ...over,
  };
}
const e2e = (over: Record<string, unknown> = {}) =>
  run({ kind: "e2e-full", log: `/repo/.e2e-logs/${seq + 1}-full.log`, steps: undefined, ...over });

const historyLines = () =>
  readFileSync(join(store, "history.jsonl"), "utf8").split("\n").filter(Boolean);

describe("statusFor", () => {
  it("should report both layers green with their log paths when the tree has a green verify and e2e", () => {
    appendRun(store, run({ log: "/logs/verify-1.log" }));
    appendRun(store, e2e({ log: "/logs/e2e-1.log" }));
    const s = statusFor(store, T1, env());
    expect(s.verify.green).toBe(true);
    expect(s.e2e.green).toBe(true);
    expect(JSON.stringify(s.verify)).toContain("/logs/verify-1.log");
    expect(JSON.stringify(s.e2e)).toContain("/logs/e2e-1.log");
  });

  it("should name the steps a green verify ran, so a missing build is visible", () => {
    appendRun(store, run({ steps: { lint: 4, typecheck: 6, test: 20, build: 90 } }));
    const withBuild = JSON.stringify(statusFor(store, T1, env()).verify);
    expect(withBuild).toContain("build");

    appendRun(store, run({ tree: T2, steps: { lint: 4, typecheck: 6, test: 20 } }));
    const noBuild = JSON.stringify(statusFor(store, T2, env()).verify);
    expect(noBuild).not.toContain("build");
  });

  it("should say no green, and show the last failure's refs and log, for a tree that only failed", () => {
    const bad = ref("e2e/broken.spec.ts", 42);
    appendRun(
      store,
      e2e({ result: "fail", failed: [bad], log: "/logs/e2e-failed.log" }),
    );
    const s = statusFor(store, T1, env());
    expect(s.e2e.green).toBe(false);
    if (s.e2e.green) return;
    expect(s.e2e.reason).toEqual(expect.any(String));
    expect(s.e2e.lastFailure?.log).toBe("/logs/e2e-failed.log");
    expect(JSON.stringify(s.e2e.lastFailure?.failed)).toContain("e2e/broken.spec.ts");
    expect(s.verify.green).toBe(false);
  });

  it("should never count another tree's green for this tree", () => {
    appendRun(store, run({ tree: T2 }));
    appendRun(store, e2e({ tree: T2 }));
    const s = statusFor(store, T1, env());
    expect(s.verify.green).toBe(false);
    expect(s.e2e.green).toBe(false);
    expect(statusFor(store, T2, env()).e2e.green).toBe(true);
  });

  it("should report no green for everything when the store does not exist", () => {
    const s = statusFor(join(store, "nope"), T1, env());
    expect(s.verify.green).toBe(false);
    expect(s.e2e.green).toBe(false);
  });

  it("should list the flaky tests of the recent full runs next to the layers", () => {
    appendRun(store, e2e({ tree: T2, flaky: [ref("e2e/a.spec.ts")] }));
    appendRun(store, e2e({ tree: T2, flaky: [ref("e2e/a.spec.ts")] }));
    const s = statusFor(store, T1, env());
    expect(JSON.stringify(s.flaky)).toContain("e2e/a.spec.ts");
  });
});

describe("statusFor freshness", () => {
  it("should say no green for e2e, naming node_modules, when the nodeModules fingerprint differs", () => {
    appendRun(store, e2e());
    const s = statusFor(store, T1, env({ fingerprint: { ...FP, nodeModules: "ffffffffffff" } }));
    expect(s.e2e.green).toBe(false);
    if (!s.e2e.green) expect(s.e2e.reason).toMatch(/node_modules/i);
  });

  it("should say no green for e2e, naming .env.local, when envLocal mtime or size differs", () => {
    appendRun(store, e2e());
    const touched = statusFor(
      store,
      T1,
      env({ fingerprint: { ...FP, envLocal: { mtimeMs: 2000, size: 321 } } }),
    );
    expect(touched.e2e.green).toBe(false);
    if (!touched.e2e.green) expect(touched.e2e.reason).toMatch(/\.env\.local/i);

    const resized = statusFor(
      store,
      T1,
      env({ fingerprint: { ...FP, envLocal: { mtimeMs: 1000, size: 999 } } }),
    );
    expect(resized.e2e.green).toBe(false);
  });

  it("should say no green for e2e, naming the 7-day limit, when the green is older than 7 days", () => {
    const old = new Date(NOW - 8 * DAY).toISOString();
    appendRun(store, e2e({ at: old, startedAt: old }));
    const s = statusFor(store, T1, env());
    expect(s.e2e.green).toBe(false);
    if (!s.e2e.green) expect(s.e2e.reason).toMatch(/7 days/i);
  });

  it("should still be green at 6 days old with an unchanged fingerprint", () => {
    const recent = new Date(NOW - 6 * DAY).toISOString();
    appendRun(store, e2e({ at: recent, startedAt: recent }));
    expect(statusFor(store, T1, env()).e2e.green).toBe(true);
  });

  it("should let a verify green ignore envLocal, but not nodeModules", () => {
    appendRun(store, run());
    const envChanged = statusFor(
      store,
      T1,
      env({ fingerprint: { ...FP, envLocal: { mtimeMs: 5, size: 5 } } }),
    );
    expect(envChanged.verify.green).toBe(true);

    const depsChanged = statusFor(
      store,
      T1,
      env({ fingerprint: { ...FP, nodeModules: "000000000000" } }),
    );
    expect(depsChanged.verify.green).toBe(false);
    if (!depsChanged.verify.green) expect(depsChanged.verify.reason).toMatch(/node_modules/i);
  });
});

describe("appendRun / recordGreen", () => {
  it("should keep the earlier green and add a history line when a later run on that tree fails", () => {
    appendRun(store, e2e({ log: "/logs/good.log" }));
    appendRun(store, e2e({ result: "fail", failed: [ref("e2e/x.spec.ts")], log: "/logs/bad.log" }));

    expect(historyLines()).toHaveLength(2);
    const s = statusFor(store, T1, env());
    expect(s.e2e.green).toBe(true);
    expect(JSON.stringify(s.e2e)).toContain("/logs/good.log");
  });

  it("should never record green for an env-fail run", () => {
    appendRun(store, e2e({ result: "env-fail", log: "/logs/env.log", counts: undefined }));
    appendRun(store, run({ result: "env-fail" }));

    expect(historyLines()).toHaveLength(2);
    const s = statusFor(store, T1, env());
    expect(s.e2e.green).toBe(false);
    expect(s.verify.green).toBe(false);
    const greenFile = join(store, "green.json");
    if (existsSync(greenFile)) {
      expect(JSON.parse(readFileSync(greenFile, "utf8"))[T1]).toBeUndefined();
    }
  });

  it("should not record green for an e2e-rerun line, only for the full run", () => {
    appendRun(store, e2e({ kind: "e2e-rerun" }));
    expect(statusFor(store, T1, env()).e2e.green).toBe(false);
  });

  it("should create the store directory when it does not exist yet", () => {
    expect(existsSync(store)).toBe(false);
    appendRun(store, run());
    expect(existsSync(join(store, "history.jsonl"))).toBe(true);

    const other = join(store, "deeper", "second");
    recordGreen(other, T1, "verify", {
      at: new Date(NOW).toISOString(),
      log: "/logs/v.log",
      steps: { test: 1 },
      fingerprint: FP,
    });
    expect(existsSync(join(other, "green.json"))).toBe(true);
  });

  it("should keep a green per tree and per layer, never erasing the others", () => {
    recordGreen(store, T1, "verify", {
      at: new Date(NOW).toISOString(),
      log: "/logs/v1.log",
      steps: { test: 1 },
      fingerprint: FP,
    });
    recordGreen(store, T1, "e2e", {
      at: new Date(NOW).toISOString(),
      log: "/logs/e1.log",
      counts: { passed: 1, failed: 0, flaky: 0, skipped: 0 },
      flaky: [],
      fingerprint: FP,
    });
    recordGreen(store, T2, "verify", {
      at: new Date(NOW).toISOString(),
      log: "/logs/v2.log",
      steps: { test: 1 },
      fingerprint: FP,
    });
    expect(statusFor(store, T1, env()).verify.green).toBe(true);
    expect(statusFor(store, T1, env()).e2e.green).toBe(true);
    expect(statusFor(store, T2, env()).verify.green).toBe(true);
    expect(statusFor(store, T2, env()).e2e.green).toBe(false);
  });

  it("should round-trip every appended run through readHistory, oldest first", () => {
    appendRun(store, run({ log: "/logs/first.log" }));
    appendRun(store, e2e({ log: "/logs/second.log" }));
    const h = readHistory(store);
    expect(h.map((r: { log: string }) => r.log)).toEqual(["/logs/first.log", "/logs/second.log"]);
    expect(readHistory(join(store, "missing"))).toEqual([]);
  });
});

describe("flakyInLast", () => {
  const full = (flaky: ReturnType<typeof ref>[], kind = "e2e-full") =>
    ({ kind, tree: T1, result: "pass", flaky }) as never;

  it("should list a test that was flaky in 2 of the last 10 full runs, with its count", () => {
    const a = ref("e2e/a.spec.ts", 5);
    const history = [
      full([a]),
      full([]),
      full([]),
      full([a]),
      ...Array.from({ length: 6 }, () => full([])),
    ];
    const out = flakyInLast(history, 10);
    expect(out).toHaveLength(1);
    expect(out[0].ref.file).toBe("e2e/a.spec.ts");
    expect(out[0].count).toBe(2);
  });

  it("should not list flakes older than the last 10 full runs", () => {
    const old = ref("e2e/old.spec.ts");
    const history = [full([old]), ...Array.from({ length: 10 }, () => full([]))];
    expect(flakyInLast(history, 10)).toEqual([]);
  });

  it("should not double-count an e2e-rerun line next to its full run", () => {
    const a = ref("e2e/a.spec.ts");
    const history = [full([a]), full([a], "e2e-rerun")];
    const out = flakyInLast(history, 10);
    expect(out).toHaveLength(1);
    expect(out[0].count).toBe(1);
  });

  it("should not let verify or rerun lines use up the 10-run window", () => {
    const a = ref("e2e/a.spec.ts");
    const history = [
      full([a]),
      ...Array.from({ length: 9 }, () => full([])),
      ...Array.from({ length: 5 }, () => full([a], "e2e-rerun")),
      ...Array.from({ length: 5 }, () => ({ kind: "verify", flaky: [] }) as never),
    ];
    const out = flakyInLast(history, 10);
    expect(out).toHaveLength(1);
    expect(out[0].count).toBe(1);
  });

  it("should tell the same file's tests apart by line and project", () => {
    const history = [
      full([ref("e2e/a.spec.ts", 5, "desktop")]),
      full([ref("e2e/a.spec.ts", 5, "mobile")]),
      full([ref("e2e/a.spec.ts", 9, "desktop")]),
    ];
    expect(flakyInLast(history, 10)).toHaveLength(3);
  });
});
