#!/usr/bin/env node
/**
 * Push this tree's Convex functions to the dev deployment and record which
 * tree is deployed (`<git common dir>/sidestep-tests/convex-deployed.json`),
 * so `npm run test:status` can say whether the deployment matches the tree.
 * Dev-only, by the same `^dev:` guard as e2e/support/convex.ts.
 *
 * Spec: backlog/TS-04-test-reports-and-status.md. `e2e.mjs full` imports
 * `pushConvex` and runs it before Playwright.
 *
 * Usage:
 *   node scripts/convex-push.mjs   # npm run convex:push
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { treeHash } from '../lib/treeHash.ts';
import { recordConvexDeployed, storeFor } from '../lib/testHistory.ts';

/**
 * Runs `convex dev --once` against the dev deployment. Never prints the
 * deployment name or any other env value.
 * @returns {{ ok: true, tree: string } | { ok: false, reason: 'refused' | 'failed' }}
 */
export function pushConvex(root) {
  const envFile = path.join(root, '.env.local');
  // Same source as playwright.config.ts; an explicit environment wins.
  if (process.env.CONVEX_DEPLOYMENT === undefined && fs.existsSync(envFile)) {
    process.loadEnvFile(envFile);
  }
  if (!/^dev:/.test(process.env.CONVEX_DEPLOYMENT ?? '')) {
    console.error('[convex:push] refused: CONVEX_DEPLOYMENT is not a dev deployment.');
    return { ok: false, reason: 'refused' };
  }

  // Hashed before the push: this is the tree whose functions get deployed.
  const tree = treeHash(root);
  console.log(`[convex:push] convex dev --once for tree ${tree.slice(0, 12)}`);
  const r = spawnSync(path.join(root, 'node_modules', '.bin', 'convex'), ['dev', '--once'], {
    cwd: root,
    stdio: 'inherit',
  });
  if (r.status !== 0) {
    console.error(`[convex:push] FAILED (${r.error ? r.error.message : `exit ${r.status}`}); deployed tree not recorded.`);
    return { ok: false, reason: 'failed' };
  }
  recordConvexDeployed(storeFor(root), { tree, at: new Date().toISOString() });
  console.log(`[convex:push] deployed tree ${tree.slice(0, 12)}`);
  return { ok: true, tree };
}

const invokedDirectly =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  process.exit(pushConvex(ROOT).ok ? 0 : 1);
}
