#!/usr/bin/env node
/**
 * E2E receipt — the full Playwright suite runs once per tree.
 *
 * `full` runs the whole suite, reruns only what failed (once, --last-failed),
 * and on a pass writes .e2e-receipt.json pinned to the tree hash. `check` exits
 * 0 only if that receipt matches the current tree. Spec:
 * backlog/PROC-01-e2e-dev-loop.md §2–§3.
 *
 * TS-04: before Playwright starts, `full` checks the chromium headless shell
 * is installed and pushes this tree's Convex functions (scripts/convex-push.mjs);
 * either failing is an env-fail with no run. Every run appends to the per-tree
 * history (lib/testHistory.ts); a pass records the green `npm run test:status`
 * reads. On failure, test-results/ is kept as `.e2e-logs/<base>-artifacts/`.
 *
 * Usage:
 *   node scripts/e2e.mjs full    # npm run e2e:full
 *   node scripts/e2e.mjs check   # npm run e2e:check
 */

import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { treeHash } from '../lib/treeHash.ts';
import { checkReceipt, summarizeRun } from '../lib/e2eReceipt.ts';
import { appendRun, envFingerprint, headlessShellDir, storeFor } from '../lib/testHistory.ts';
import { pushConvex } from './convex-push.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RECEIPT = path.join(ROOT, '.e2e-receipt.json');
const LOGS = path.join(ROOT, '.e2e-logs');
const PLAYWRIGHT = path.join(ROOT, 'node_modules', '.bin', 'playwright');
const USAGE = 'usage: node scripts/e2e.mjs full | check';

const [command, ...extra] = process.argv.slice(2);

if (command === 'full') {
  if (extra.length > 0) {
    console.error('e2e:full runs the whole suite; use `npx playwright test <files>` for a subset');
    process.exit(2);
  }
  process.exit(await full());
} else if (command === 'check') {
  process.exit(check());
} else {
  console.error(USAGE);
  process.exit(2);
}

async function full() {
  // Any old receipt dies now — a failed or aborted run must not leave a valid one behind.
  fs.rmSync(RECEIPT, { force: true });
  const startedAt = new Date();
  const tree0 = treeHash(ROOT);
  fs.mkdirSync(LOGS, { recursive: true });
  const base = path.join(LOGS, `${stamp(startedAt)}-${tree0.slice(0, 12)}`);
  const store = storeFor(ROOT);
  const head = git(['rev-parse', 'HEAD']);
  const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']);
  // TS-04 history: one e2e-full line every run, plus an e2e-rerun line when one ran.
  const record = (kind, run) => {
    const at = new Date();
    appendRun(store, {
      kind,
      tree: tree0,
      head,
      branch,
      startedAt: startedAt.toISOString(),
      at: at.toISOString(),
      durationS: Math.round((at.getTime() - startedAt.getTime()) / 100) / 10,
      fingerprint: envFingerprint(ROOT),
      ...run,
    });
  };

  // Preflight (TS-04): no run at all without the browser, or without this tree's Convex functions.
  const browser = browserPreflight();
  if (!browser.ok) return preflightFailure(record, `${base}-preflight.log`, browser.message);
  const push = pushConvex(ROOT);
  if (!push.ok) {
    return preflightFailure(record, `${base}-preflight.log`, `convex push ${push.reason}; this tree's functions are not deployed`);
  }

  const fullRun = await playwright([], `${base}-full`);
  if (!fullRun.report) return environmentFailure(record, base, { full: fullRun.log });

  let rerunRun = null;
  if (summarizeRun(fullRun.report, null).failed.length > 0) {
    console.log('\n[e2e] failures in the full run; rerunning only those, once (--last-failed)\n');
    rerunRun = await playwright(['--last-failed'], `${base}-rerun`);
    if (!rerunRun.report) return environmentFailure(record, base, { full: fullRun.log, rerun: rerunRun.log });
  }

  const summary = summarizeRun(fullRun.report, rerunRun?.report ?? null);
  // The JSON reporter's spec.file is relative to testDir; print and record repo paths (e2e/…).
  const rootDir = fullRun.report.config?.rootDir;
  const repoPath = (t) => (rootDir ? { ...t, file: path.relative(ROOT, path.resolve(rootDir, t.file)) } : t);
  summary.flaky = summary.flaky.map(repoPath);
  summary.failed = summary.failed.map(repoPath);
  const logs = { full: fullRun.log, ...(rerunRun ? { rerun: rerunRun.log } : {}) };
  const { passed, failed, flaky, skipped } = summary.counts;
  const recordRuns = (result, reason) => {
    if (rerunRun) {
      const again = summarizeRun(rerunRun.report, null);
      record('e2e-rerun', {
        result: again.pass ? 'pass' : 'fail',
        counts: again.counts,
        failed: again.failed.map(repoPath),
        flaky: [],
        log: rerunRun.log,
      });
    }
    record('e2e-full', {
      result,
      ...(reason ? { reason } : {}),
      counts: summary.counts,
      failed: summary.failed,
      flaky: summary.flaky,
      log: fullRun.log,
      logs,
    });
  };

  if (treeHash(ROOT) !== tree0) {
    console.error('files changed during the run; no receipt');
    recordRuns('fail', 'files changed during the run');
    return 1;
  }

  if (!summary.pass) {
    recordRuns('fail');
    const artifacts = keepArtifacts(base);
    console.error('');
    for (const t of summary.failed) console.error(`failed: ${describe(t)}`);
    console.error(`e2e:full FAIL tree ${tree0.slice(0, 12)}: ${failed} failed, ${passed} passed, ${flaky} flaky, ${skipped} skipped; no receipt`);
    for (const log of Object.values(logs)) console.error(`log ${log}`);
    if (artifacts) console.error(`artifacts ${artifacts}`);
    return 1;
  }

  const receipt = {
    version: 1,
    tree: tree0,
    head: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf-8' }).trim(),
    finishedAt: new Date().toISOString(),
    playwright: playwrightVersion(),
    counts: summary.counts,
    flaky: summary.flaky,
    logs,
  };
  fs.writeFileSync(RECEIPT, JSON.stringify(receipt, null, 2));
  recordRuns('pass'); // appendRun records the green for a pass
  console.log('');
  for (const t of summary.flaky) console.log(`flake: ${describe(t)}`);
  console.log(`e2e:full PASS tree ${tree0.slice(0, 12)}: ${passed} passed, ${flaky} flaky, ${skipped} skipped; log ${fullRun.log}`);
  return 0;
}

function check() {
  const raw = fs.existsSync(RECEIPT) ? fs.readFileSync(RECEIPT, 'utf-8') : null;
  const tree = treeHash(ROOT);
  const result = checkReceipt(raw, tree);
  if (result.ok) {
    const r = result.receipt;
    console.log(`match: full run ${r.finishedAt}, ${r.counts.passed} passed, ${r.counts.flaky} flaky, log ${r.logs.full}`);
    return 0;
  }
  if (result.reason === 'missing') console.error('no receipt');
  else if (result.reason === 'unreadable') console.error('unreadable receipt');
  else {
    // checkReceipt only says tree-changed for a receipt that parsed and is valid.
    const receiptTree = JSON.parse(raw).tree;
    console.error(`tree changed: receipt ${receiptTree.slice(0, 12)} ≠ current ${tree.slice(0, 12)}`);
  }
  console.error('run npm run e2e:full');
  return 1;
}

/**
 * Runs Playwright with list + JSON reporters, teeing its output to the console
 * and `<base>.log`. Resolves `report: null` when the run produced no usable
 * report (missing, unparsable, top-level errors, or a non-zero exit with no
 * failed test to explain it): an environment failure, not a test result.
 */
function playwright(args, base) {
  const log = `${base}.log`;
  const json = `${base}.json`;
  const out = fs.createWriteStream(log);
  const child = spawn(PLAYWRIGHT, ['test', '--reporter=list,json', ...args], {
    cwd: ROOT,
    env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_FILE: json },
    stdio: ['inherit', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (chunk) => { process.stdout.write(chunk); out.write(chunk); });
  child.stderr.on('data', (chunk) => { process.stderr.write(chunk); out.write(chunk); });

  return new Promise((resolve) => {
    const finish = (code) => out.end(() => resolve({ log, report: usableReport(json, code) }));
    child.on('error', (err) => { out.write(`\n[e2e] could not start playwright: ${err.message}\n`); finish(null); });
    child.on('close', (code) => finish(code));
  });
}

function usableReport(json, exitCode) {
  let report;
  try {
    report = JSON.parse(fs.readFileSync(json, 'utf-8'));
  } catch {
    return null;
  }
  if (typeof report !== 'object' || report === null) return null;
  if (Array.isArray(report.errors) && report.errors.length > 0) return null;
  if (exitCode !== 0 && summarizeRun(report, null).failed.length === 0) return null;
  return report;
}

/** Playwright ran but left no usable report: env-fail, with its traces kept. */
function environmentFailure(record, base, logs) {
  if (logs.rerun) record('e2e-rerun', { result: 'env-fail', reason: 'no usable report', log: logs.rerun });
  record('e2e-full', { result: 'env-fail', reason: 'no usable report', log: logs.full, logs });
  const artifacts = keepArtifacts(base);
  console.error(`no usable report: environment failure, see ${logs.rerun ?? logs.full}`);
  if (artifacts) console.error(`artifacts ${artifacts}`);
  return 1;
}

/** Failed before Playwright started: env-fail with no run. Its log holds just the message. */
function preflightFailure(record, log, message) {
  fs.writeFileSync(log, `${message}\n`);
  record('e2e-full', { result: 'env-fail', reason: message, log });
  console.error(`environment failure, no run: ${message}`);
  return 1;
}

/**
 * The chromium headless shell must be installed (TA-08 §9 card 3): without it
 * the run dies in global setup with 0 tests. If the dry run's output names no
 * headless shell, this warns and lets Playwright report it as an env-fail.
 */
function browserPreflight() {
  let out;
  try {
    out = execFileSync(PLAYWRIGHT, ['install', '--dry-run', '--only-shell', 'chromium'], {
      cwd: ROOT,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (err) {
    return { ok: false, message: `could not run playwright install --dry-run (${String(err.message).split('\n')[0]})` };
  }
  const dir = headlessShellDir(out);
  if (dir === null) {
    console.warn('[e2e] preflight: no chromium-headless-shell in `playwright install --dry-run` output; browser not checked');
    return { ok: true };
  }
  if (!fs.existsSync(dir)) {
    return { ok: false, message: `Playwright browser missing: ${dir}. Run: npx playwright install chromium` };
  }
  return { ok: true };
}

/** Copies test-results/ (traces, screenshots) next to the logs, so the next run can't wipe them. */
function keepArtifacts(base) {
  const src = path.join(ROOT, 'test-results');
  if (!fs.existsSync(src)) return null;
  const dest = `${base}-artifacts`;
  try {
    fs.cpSync(src, dest, { recursive: true });
    return dest;
  } catch (err) {
    console.error(`[e2e] could not copy test-results/: ${err.message}`);
    return null;
  }
}

function git(args) {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return undefined;
  }
}

function playwrightVersion() {
  const pkg = path.join(ROOT, 'node_modules', '@playwright', 'test', 'package.json');
  return JSON.parse(fs.readFileSync(pkg, 'utf-8')).version;
}

/** UTC `YYYYMMDDTHHMMSSZ`. */
function stamp(d) {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function describe(t) {
  return `${t.file}:${t.line} [${t.project}] ${t.title}`;
}
