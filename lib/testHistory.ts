import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// Per-tree test history (backlog/TS-04-test-reports-and-status.md), read by
// `npm run test:status` and written by scripts/verify.mjs, scripts/e2e.mjs and
// scripts/convex-push.mjs. Freshness rules: docs/architecture/
// trust-last-green-check.md (rows 1a, 1b, 1d, 6a). Plain Node imports this
// file directly, so: erasable TypeScript only, `node:` builtins only, no `@/`.
//
// Store layout (outside the working tree, so it never changes `treeHash`):
//   <store>/history.jsonl         one Run per line, oldest first
//   <store>/green.json            { "<tree>": { verify?: Green, e2e?: Green } }
//   <store>/convex-deployed.json  { tree, at } of the last `convex dev --once`

export type TestRef = { file: string; line: number; project: string; title: string };

export type Counts = { passed: number; failed: number; flaky: number; skipped: number };

/** What a green depends on that `treeHash` doesn't cover. Never holds env values. */
export type Fingerprint = {
  nodeModules: string | null;
  envLocal: { mtimeMs: number; size: number } | null;
};

export type Layer = "verify" | "e2e";

/** One history line. `kind`: "verify" | "e2e-full" | "e2e-rerun"; `result`: "pass" | "fail" | "env-fail". */
export type Run = {
  kind: string;
  tree: string;
  result: string;
  log: string;
  head?: string;
  branch?: string;
  startedAt?: string;
  at?: string;
  durationS?: number;
  /** Seconds per step that ran, in run order. */
  steps?: Record<string, number>;
  counts?: Counts;
  failed?: TestRef[];
  flaky?: TestRef[];
  logs?: Record<string, string>;
  /** Why a run failed when it isn't a test (a step, a changed tree, a missing browser). */
  reason?: string;
  fingerprint?: Fingerprint;
};

export type Green = {
  at: string;
  log: string;
  head?: string;
  branch?: string;
  steps?: Record<string, number>;
  counts?: Counts;
  flaky?: TestRef[];
  logs?: Record<string, string>;
  fingerprint?: Fingerprint;
};

export type LastFailure = {
  result: string;
  failed: TestRef[];
  log: string;
  at?: string;
  reason?: string;
};

export type LayerStatus =
  | ({ green: true } & Green)
  | { green: false; reason: string; lastFailure?: LastFailure };

export type ConvexDeployed =
  | { known: false }
  | { known: true; matches: boolean; tree: string; at: string };

export type FlakyCount = { ref: TestRef; count: number };

export type Status = {
  verify: LayerStatus;
  e2e: LayerStatus;
  convexDeployed: ConvexDeployed;
  flaky: FlakyCount[];
};

/** The environment right now; `statusFor` checks each green against it. */
export type CurrentEnv = { now: Date | number; fingerprint: Fingerprint };

const DAY_MS = 24 * 60 * 60 * 1000;
export const E2E_MAX_AGE_DAYS = 7;
export const FLAKY_WINDOW = 10;

const HISTORY = "history.jsonl";
const GREEN = "green.json";
const CONVEX = "convex-deployed.json";

// ---------------------------------------------------------------- store

/** `<git common dir>/sidestep-tests`, shared by every worktree; `git clean` never touches it. */
export function storeFor(root: string): string {
  const common = execFileSync("git", ["rev-parse", "--git-common-dir"], {
    cwd: root,
    encoding: "utf-8",
  }).trim();
  // The command can answer a relative `.git`.
  return path.join(path.resolve(root, common), "sidestep-tests");
}

function readJson(file: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(file, "utf-8"));
  } catch {
    return null;
  }
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Temp file in the same dir + rename, so a reader never sees half a file. */
function writeJsonAtomic(store: string, name: string, value: unknown): void {
  fs.mkdirSync(store, { recursive: true });
  const tmp = path.join(store, `.${name}.${process.pid}.${Date.now()}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, path.join(store, name));
}

// ---------------------------------------------------------------- writers

/** Appends one history line; a "pass" verify or e2e-full also records the green. */
export function appendRun(store: string, run: Run): void {
  fs.mkdirSync(store, { recursive: true });
  fs.appendFileSync(path.join(store, HISTORY), JSON.stringify(run) + "\n");
  if (run.result !== "pass") return;
  const layer = run.kind === "verify" ? "verify" : run.kind === "e2e-full" ? "e2e" : null;
  if (!layer) return;
  const info: Green = {
    at: run.at ?? run.startedAt ?? new Date().toISOString(),
    log: run.log,
    head: run.head,
    branch: run.branch,
    steps: run.steps,
    counts: run.counts,
    flaky: run.flaky,
    logs: run.logs,
    fingerprint: run.fingerprint,
  };
  recordGreen(store, run.tree, layer, info);
}

/** Merges one green into green.json; other trees and layers are never erased. */
export function recordGreen(store: string, tree: string, layer: Layer, info: Green): void {
  const all = readGreens(store);
  const forTree = isObject(all[tree]) ? all[tree] : {};
  all[tree] = { ...forTree, [layer]: info };
  writeJsonAtomic(store, GREEN, all);
}

export function recordConvexDeployed(store: string, deployed: { tree: string; at: string }): void {
  writeJsonAtomic(store, CONVEX, { tree: deployed.tree, at: deployed.at });
}

// ---------------------------------------------------------------- readers

/** Parsed history.jsonl, oldest first; [] when there is none. Bad lines are skipped. */
export function readHistory(store: string): Run[] {
  let raw: string;
  try {
    raw = fs.readFileSync(path.join(store, HISTORY), "utf-8");
  } catch {
    return [];
  }
  const runs: Run[] = [];
  for (const line of raw.split("\n")) {
    if (!line.trim()) continue;
    try {
      const v = JSON.parse(line);
      if (isObject(v)) runs.push(v as Run);
    } catch {
      // A torn last line from a killed writer must not hide the rest.
    }
  }
  return runs;
}

function readGreens(store: string): Record<string, Record<string, Green>> {
  const v = readJson(path.join(store, GREEN));
  return isObject(v) ? (v as Record<string, Record<string, Green>>) : {};
}

const refKey = (r: TestRef) => `${r.file}:${r.line}:${r.project}`;

/**
 * Tests flaky in the last `n` e2e-full runs, most frequent first. Only full
 * runs count: a rerun line repeats its full run's flakes, and verify lines
 * have none, so neither uses up the window.
 */
export function flakyInLast(history: Run[], n: number): FlakyCount[] {
  const fulls = history.filter((r) => r.kind === "e2e-full").slice(-n);
  const counts = new Map<string, FlakyCount>();
  for (const run of fulls) {
    const seen = new Set<string>();
    for (const ref of run.flaky ?? []) {
      const key = refKey(ref);
      if (seen.has(key)) continue;
      seen.add(key);
      const hit = counts.get(key);
      if (hit) hit.count++;
      else counts.set(key, { ref, count: 1 });
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count);
}

/** The layers' verdicts for `tree`. Without `env`, freshness isn't checked. */
export function statusFor(store: string, tree: string, env?: CurrentEnv): Status {
  const greens = readGreens(store)[tree] ?? {};
  const history = readHistory(store);
  return {
    verify: layerStatus("verify", greens.verify, history, tree, env),
    e2e: layerStatus("e2e", greens.e2e, history, tree, env),
    convexDeployed: convexDeployed(store, tree),
    flaky: flakyInLast(history, FLAKY_WINDOW),
  };
}

function layerStatus(
  layer: Layer,
  green: Green | undefined,
  history: Run[],
  tree: string,
  env: CurrentEnv | undefined,
): LayerStatus {
  const reason = !isObject(green)
    ? "no green for this tree"
    : env
      ? staleReason(layer, green, env)
      : null;
  if (reason === null && green) return { green: true, ...green };

  const kind = layer === "verify" ? "verify" : "e2e-full";
  const last = [...history]
    .reverse()
    .find((r) => r.kind === kind && r.tree === tree && r.result !== "pass");
  const lastFailure: LastFailure | undefined = last
    ? { result: last.result, failed: last.failed ?? [], log: last.log, at: last.at, reason: last.reason }
    : undefined;
  return { green: false, reason: reason ?? "no green for this tree", ...(lastFailure ? { lastFailure } : {}) };
}

/** Null when the green still holds in `env`; else the cause, naming what changed. */
function staleReason(layer: Layer, green: Green, env: CurrentEnv): string | null {
  const day = shortDate(green.at);
  const fp = green.fingerprint;
  if (!fp) return `no environment fingerprint on the ${day} run`;
  if (fp.nodeModules !== env.fingerprint.nodeModules) return `node_modules changed since the ${day} run`;
  if (layer === "verify") return null;
  if (!sameEnvLocal(fp.envLocal, env.fingerprint.envLocal)) return `.env.local changed since the ${day} run`;
  const age = toMs(env.now) - Date.parse(green.at);
  if (!(age <= E2E_MAX_AGE_DAYS * DAY_MS)) return `older than ${E2E_MAX_AGE_DAYS} days (${day})`;
  return null;
}

function sameEnvLocal(a: Fingerprint["envLocal"], b: Fingerprint["envLocal"]): boolean {
  if (a === null || b === null) return a === b;
  return a.mtimeMs === b.mtimeMs && a.size === b.size;
}

function convexDeployed(store: string, tree: string): ConvexDeployed {
  const v = readJson(path.join(store, CONVEX));
  if (!isObject(v) || typeof v.tree !== "string" || typeof v.at !== "string") return { known: false };
  return { known: true, matches: v.tree === tree, tree: v.tree, at: v.at };
}

const toMs = (d: Date | number) => (typeof d === "number" ? d : d.getTime());

// ---------------------------------------------------------------- environment

/**
 * `nodeModules`: first 12 hex of sha256(node_modules/.package-lock.json), which
 * also pins the Playwright version and so its browser build. `envLocal`: mtime
 * and size only. `.env.local` is never opened.
 */
export function envFingerprint(root: string): Fingerprint {
  let nodeModules: string | null = null;
  try {
    const lock = fs.readFileSync(path.join(root, "node_modules", ".package-lock.json"));
    nodeModules = createHash("sha256").update(lock).digest("hex").slice(0, 12);
  } catch {
    nodeModules = null;
  }
  let envLocal: Fingerprint["envLocal"] = null;
  try {
    const st = fs.statSync(path.join(root, ".env.local"));
    envLocal = { mtimeMs: st.mtimeMs, size: st.size };
  } catch {
    envLocal = null;
  }
  return { nodeModules, envLocal };
}

// ---------------------------------------------------------------- report parsing

/**
 * Counts and failed refs from a vitest `--reporter=json` file. A suite that
 * failed without a failing assertion (an import error) is listed at line 0.
 */
export function summarizeVitest(
  report: unknown,
  root: string,
): { counts: Counts; failed: TestRef[] } | null {
  if (!isObject(report) || typeof report.numTotalTests !== "number") return null;
  const num = (k: string) => (typeof report[k] === "number" ? (report[k] as number) : 0);
  const failed: TestRef[] = [];
  for (const suite of Array.isArray(report.testResults) ? report.testResults : []) {
    if (!isObject(suite)) continue;
    const file = typeof suite.name === "string" ? path.relative(root, suite.name) : "?";
    const assertions = Array.isArray(suite.assertionResults) ? suite.assertionResults : [];
    let suiteFailures = 0;
    for (const a of assertions) {
      if (!isObject(a) || a.status !== "failed") continue;
      suiteFailures++;
      const loc = isObject(a.location) ? a.location : {};
      failed.push({
        file,
        line: typeof loc.line === "number" ? loc.line : 0,
        project: "vitest",
        title: String(a.fullName ?? a.title ?? ""),
      });
    }
    if (suite.status === "failed" && suiteFailures === 0) {
      failed.push({ file, line: 0, project: "vitest", title: "suite failed to run" });
    }
  }
  return {
    counts: {
      passed: num("numPassedTests"),
      failed: num("numFailedTests"),
      flaky: 0,
      skipped: num("numPendingTests") + num("numTodoTests"),
    },
    failed,
  };
}

/**
 * The `chromium-headless-shell` install dir from
 * `playwright install --dry-run --only-shell chromium`, or null if absent.
 */
export function headlessShellDir(dryRunOutput: string): string | null {
  let browser = "";
  let fallback: string | null = null;
  for (const line of dryRunOutput.split(/\r?\n/)) {
    const b = /^\s*browser:\s*(\S+)/i.exec(line);
    if (b) {
      browser = b[1];
      continue;
    }
    const loc = /Install location:\s*(.+?)\s*$/i.exec(line);
    if (!loc) continue;
    if (browser === "chromium-headless-shell") return loc[1];
    if (!fallback && /chromium_headless_shell/.test(loc[1])) fallback = loc[1];
  }
  return fallback;
}

// ---------------------------------------------------------------- formatting

const pad = (n: number) => String(n).padStart(2, "0");

/** `MM-DD`, local time. */
export function shortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "??-??";
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** `MM-DD HH:MM`, local time. */
export function shortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "??-?? ??:??";
  return `${shortDate(iso)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const describeRef = (r: TestRef) => `${r.file}:${r.line} [${r.project}]`;

const MAX_REFS = 5;

function noGreenLine(s: Extract<LayerStatus, { green: false }>): string {
  let line = `no green — ${s.reason}`;
  const f = s.lastFailure;
  if (!f) return line;
  const refs = f.failed.slice(0, MAX_REFS).map(describeRef);
  if (f.failed.length > MAX_REFS) refs.push("…");
  const what = refs.length > 0 ? refs.join(", ") : f.reason ?? f.result;
  line += ` · last failure ${what} · log ${f.log}`;
  return line;
}

/**
 * The `test:status` lines. Agents grep the prefixes (`tree `, `verify: `,
 * `e2e: `, `convex deployed: `, `flaky in last 10 full runs: `): keep them.
 */
export function formatStatus(status: Status, tree: string, source: string): string[] {
  const { verify, e2e, convexDeployed: cd, flaky } = status;
  const verifyLine = verify.green
    ? `green ${shortTime(verify.at)} steps ${Object.keys(verify.steps ?? {}).join(",")} · log ${verify.log}`
    : noGreenLine(verify);
  const e2eLine = e2e.green
    ? `green ${shortTime(e2e.at)}${e2e.counts ? ` ${e2e.counts.passed} passed, ${e2e.counts.flaky} flaky, ${e2e.counts.skipped} skipped` : ""} · log ${e2e.log}`
    : noGreenLine(e2e);
  const convexLine = !cd.known
    ? "unknown"
    : cd.matches
      ? `this tree ${shortTime(cd.at)}`
      : `DIFFERS (${cd.tree.slice(0, 12)} at ${shortTime(cd.at)})`;
  const flakyLine =
    flaky.length === 0 ? "none" : flaky.map((f) => `${describeRef(f.ref)} ×${f.count}`).join(", ");
  return [
    `tree ${tree.slice(0, 12)} (${source})`,
    `verify: ${verifyLine}`,
    `e2e: ${e2eLine}`,
    `convex deployed: ${convexLine}`,
    `flaky in last ${FLAKY_WINDOW} full runs: ${flakyLine}`,
  ];
}
