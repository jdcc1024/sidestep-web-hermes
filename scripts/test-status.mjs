#!/usr/bin/env node
/**
 * Is this tree green? Read-only: never runs a test, never writes the store.
 *
 * Reads the per-tree history that verify.mjs, e2e.mjs and convex-push.mjs keep
 * in `<git common dir>/sidestep-tests/` (lib/testHistory.ts). A layer is green
 * only if its record matches the tree and today's environment fingerprint
 * (verify: node_modules; e2e: node_modules + .env.local, and ≤ 7 days old).
 * Spec: backlog/TS-04-test-reports-and-status.md.
 *
 * Usage:
 *   node scripts/test-status.mjs            # the working tree (npm run test:status)
 *   node scripts/test-status.mjs <commit>   # that commit's tree
 *
 * Exit: 0 when verify and e2e are both green, 1 otherwise, 2 on a bad commit-ish.
 */

import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { treeHash } from '../lib/treeHash.ts';
import { envFingerprint, formatStatus, statusFor, storeFor } from '../lib/testHistory.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);

if (args.length > 1 || args[0]?.startsWith('-')) {
  console.error('usage: npm run test:status [<commit>]');
  process.exit(2);
}

let tree;
let source;
if (args.length === 1) {
  try {
    // argv, not a shell string: the commit-ish is never interpreted by a shell.
    tree = execFileSync('git', ['rev-parse', '--verify', '--quiet', `${args[0]}^{tree}`], {
      cwd: ROOT,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    console.error(`not a commit: ${args[0]}`);
    process.exit(2);
  }
  source = `commit ${args[0]}`;
} else {
  tree = treeHash(ROOT);
  source = 'working tree';
}

const status = statusFor(storeFor(ROOT), tree, { now: Date.now(), fingerprint: envFingerprint(ROOT) });
for (const line of formatStatus(status, tree, source)) console.log(line);
process.exit(status.verify.green && status.e2e.green ? 0 : 1);
