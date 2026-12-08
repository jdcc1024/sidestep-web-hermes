import { configDefaults, defineConfig } from "vitest/config";
import path from "node:path";

// Test strategy (JCC, 2026-10-02): `npm test` runs the `.ts` layer only —
// Convex functions (convex-test) and lib/ logic. `.tsx` render tests are
// frozen while the UX settles: still in the repo, runnable with
// `npm run test:frozen`, but not maintained and not part of verify.
// Customer workflows are covered by Playwright in e2e/ (`npm run e2e`).
//
// TS-02: this layer loads no setup file. RTL / jest-dom / the
// IntersectionObserver stub live in `vitest.setup.ts`, which only the frozen
// `.tsx` config loads; the one jsdom `.ts` file (lib/theme-transition.test.ts)
// imports jest-dom itself.
export default defineConfig({
  test: {
    // TS-02: no per-file isolation (test step ~21 s → ~10 s). Gated on
    // `--sequence.shuffle` seeds 1, 42 and 777 plus 20 plain runs, all green.
    // If a cross-file leak shows up, turn this back on rather than patch round it.
    isolate: false,
    exclude: [...configDefaults.exclude, "e2e/**", "**/*.test.tsx"],
    // convex-test bundles non-ESM helpers that Vite can't resolve from
    // `node_modules` at runtime; inlining the package fixes the resolution.
    server: { deps: { inline: ["convex-test"] } },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});
