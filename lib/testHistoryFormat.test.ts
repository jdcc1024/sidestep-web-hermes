import { describe, expect, it } from "vitest";
import { formatStatus, headlessShellDir, summarizeVitest, type Status } from "./testHistory";

// Helpers the TS-04 scripts lean on (backlog/TS-04-test-reports-and-status.md).

const T = "a".repeat(40);
const OTHER = "b".repeat(40);
const AT = new Date(2026, 11, 7, 9, 5).toISOString(); // local 12-07 09:05

const base: Status = {
  verify: { green: false, reason: "no green for this tree" },
  e2e: { green: false, reason: "no green for this tree" },
  convexDeployed: { known: false },
  flaky: [],
};

describe("formatStatus", () => {
  it("should print the five grep-able lines, with the verify steps and log when verify is green", () => {
    const lines = formatStatus(
      {
        ...base,
        verify: { green: true, at: AT, log: "/s/v.log", steps: { typecheck: 1, lint: 2, test: 3, build: 4 } },
      },
      T,
      "working tree",
    );
    expect(lines).toEqual([
      `tree aaaaaaaaaaaa (working tree)`,
      `verify: green 12-07 09:05 steps typecheck,lint,test,build · log /s/v.log`,
      `e2e: no green — no green for this tree`,
      `convex deployed: unknown`,
      `flaky in last 10 full runs: none`,
    ]);
  });

  it("should show the last failure's refs and log when a layer has no green", () => {
    const lines = formatStatus(
      {
        ...base,
        e2e: {
          green: false,
          reason: "no green for this tree",
          lastFailure: {
            result: "fail",
            log: "/l/e.log",
            failed: [{ file: "e2e/a.spec.ts", line: 4, project: "mobile", title: "x" }],
          },
        },
      },
      T,
      "working tree",
    );
    expect(lines[2]).toBe(
      "e2e: no green — no green for this tree · last failure e2e/a.spec.ts:4 [mobile] · log /l/e.log",
    );
  });

  it("should flag a Convex deployment from another tree and list flakes with counts", () => {
    const lines = formatStatus(
      {
        ...base,
        convexDeployed: { known: true, matches: false, tree: OTHER, at: AT },
        flaky: [{ ref: { file: "e2e/a.spec.ts", line: 5, project: "desktop", title: "t" }, count: 2 }],
      },
      T,
      "commit HEAD",
    );
    expect(lines[3]).toBe("convex deployed: DIFFERS (bbbbbbbbbbbb at 12-07 09:05)");
    expect(lines[4]).toBe("flaky in last 10 full runs: e2e/a.spec.ts:5 [desktop] ×2");
  });
});

describe("headlessShellDir", () => {
  it("should take the headless shell's install location, not chromium's", () => {
    const out = [
      "browser: chromium version 140.0",
      "  Install location:    /home/u/.cache/ms-playwright/chromium-1248",
      "",
      "browser: chromium-headless-shell version 140.0",
      "  Install location:    /home/u/.cache/ms-playwright/chromium_headless_shell-1248",
      "  Download url:        https://example.invalid/x.zip",
    ].join("\n");
    expect(headlessShellDir(out)).toBe("/home/u/.cache/ms-playwright/chromium_headless_shell-1248");
  });

  it("should return null when the output names no headless shell", () => {
    expect(headlessShellDir("something else entirely")).toBeNull();
  });
});

describe("summarizeVitest", () => {
  it("should count tests and list failed assertions and suites that failed to load as repo paths", () => {
    const report = {
      numTotalTests: 4,
      numPassedTests: 2,
      numFailedTests: 1,
      numPendingTests: 1,
      numTodoTests: 0,
      testResults: [
        {
          name: "/repo/lib/a.test.ts",
          status: "failed",
          assertionResults: [
            { status: "passed", fullName: "ok" },
            { status: "failed", fullName: "a breaks", location: { line: 12, column: 3 } },
          ],
        },
        { name: "/repo/lib/b.test.ts", status: "failed", assertionResults: [] },
      ],
    };
    const s = summarizeVitest(report, "/repo");
    expect(s?.counts).toEqual({ passed: 2, failed: 1, flaky: 0, skipped: 1 });
    expect(s?.failed).toEqual([
      { file: "lib/a.test.ts", line: 12, project: "vitest", title: "a breaks" },
      { file: "lib/b.test.ts", line: 0, project: "vitest", title: "suite failed to run" },
    ]);
  });

  it("should return null for something that isn't a vitest report", () => {
    expect(summarizeVitest({ hello: 1 }, "/repo")).toBeNull();
  });
});
