#!/usr/bin/env node
/**
 * Verify gate — the only way to earn a receipt.
 *
 * Runs typecheck + lint + tests (add --build for config/deps/routing changes).
 * On success, writes .verify-receipt.json containing a hash of the exact
 * working-tree state that passed. The receipt is proof that verify passed on
 * this exact tree: if its hash doesn't match the current tree, the files have
 * changed since and "verified" no longer holds.
 *
 * TS-04: every run, pass or fail, also appends a `verify` line to the per-tree
 * history in `<git common dir>/sidestep-tests/` (lib/testHistory.ts), with the
 * step durations, vitest counts and a tee'd log. A pass records the green that
 * `npm run test:status` reads.
 *
 * Usage:
 *   node scripts/verify.mjs           # typecheck + lint + test
 *   node scripts/verify.mjs --build   # also next build
 */

import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { treeHash } from '../lib/treeHash.ts';
import { appendRun, envFingerprint, storeFor, summarizeVitest } from '../lib/testHistory.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RECEIPT = path.join(ROOT, '.verify-receipt.json');

// Any stale receipt dies now — failing halfway must not leave a valid one behind.
fs.rmSync(RECEIPT, { force: true });

const startedAt = new Date();
const tree0 = treeHash(ROOT);
const STORE = storeFor(ROOT);
const base = path.join(STORE, 'verify', `${stamp(startedAt)}-${tree0.slice(0, 12)}`);
const LOG = `${base}.log`;
const VITEST_JSON = `${base}.vitest.json`;
fs.mkdirSync(path.dirname(base), { recursive: true });
const logStream = fs.createWriteStream(LOG);

const steps = [
  ['typecheck', 'npm run typecheck'],
  ['lint', 'npm run lint'],
  // JSON.stringify quotes the path for sh and cmd alike.
  ['test', `npm test -- --reporter=default --reporter=json --outputFile=${JSON.stringify(VITEST_JSON)}`],
];
if (process.argv.includes('--build')) steps.push(['build', 'npm run build']);

const durations = {};
for (const [name, cmd] of steps) {
  const header = `\n[verify] ${name}: ${cmd}\n`;
  process.stdout.write(header);
  logStream.write(header);
  const t0 = Date.now();
  const code = await runTee(cmd);
  durations[name] = seconds(Date.now() - t0);
  if (code !== 0) {
    console.error(`\n[verify] FAILED at ${name} — no receipt written.`);
    await record('fail', `${name} failed`);
    console.error(`[verify] log ${LOG}`);
    process.exit(1);
  }
}

const receipt = {
  tree: treeHash(ROOT),
  verifiedAt: new Date().toISOString(),
  steps: steps.map(s => s[0]),
};
fs.writeFileSync(RECEIPT, JSON.stringify(receipt, null, 2));

// A pass is only this tree's green if nothing changed while it ran.
if (receipt.tree === tree0) await record('pass');
else {
  console.error(`\n[verify] files changed during the run (${tree0.slice(0, 12)} → ${receipt.tree.slice(0, 12)}); history records a fail, no green`);
  await record('fail', 'files changed during the run');
}
console.log(`\n[verify] PASS — receipt written for tree ${receipt.tree.slice(0, 12)}.`);
console.log('[verify] Note: any further file change invalidates the receipt; re-run verify before completing.');
console.log(`[verify] log ${LOG}`);

/** Runs `cmd`, teeing stdout and stderr to the console and the run's log. */
function runTee(cmd) {
  return new Promise((resolve) => {
    const child = spawn(cmd, { cwd: ROOT, shell: true, stdio: ['inherit', 'pipe', 'pipe'] });
    child.stdout.on('data', (chunk) => { process.stdout.write(chunk); logStream.write(chunk); });
    child.stderr.on('data', (chunk) => { process.stderr.write(chunk); logStream.write(chunk); });
    child.on('error', (err) => { logStream.write(`\n[verify] could not start: ${err.message}\n`); resolve(1); });
    child.on('close', (code) => resolve(code ?? 1));
  });
}

/** Appends this run's history line; a pass also records the green (appendRun does it). */
async function record(result, reason) {
  await new Promise((resolve) => logStream.end(resolve));
  let vitest = null;
  try {
    vitest = summarizeVitest(JSON.parse(fs.readFileSync(VITEST_JSON, 'utf-8')), ROOT);
  } catch {
    vitest = null; // the test step never ran, or died before writing its report
  }
  const at = new Date();
  appendRun(STORE, {
    kind: 'verify',
    tree: tree0,
    head: git(['rev-parse', 'HEAD']),
    branch: git(['rev-parse', '--abbrev-ref', 'HEAD']),
    startedAt: startedAt.toISOString(),
    at: at.toISOString(),
    durationS: seconds(at.getTime() - startedAt.getTime()),
    result,
    ...(reason ? { reason } : {}),
    steps: durations,
    ...(vitest ? { counts: vitest.counts, failed: vitest.failed } : {}),
    log: LOG,
    fingerprint: envFingerprint(ROOT),
  });
}

function git(args) {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return undefined;
  }
}

function seconds(ms) {
  return Math.round(ms / 100) / 10;
}

/** UTC `YYYYMMDDTHHMMSSZ`. */
function stamp(d) {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}
