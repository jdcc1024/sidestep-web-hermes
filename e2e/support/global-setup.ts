import { chromium, type Browser, type FullConfig } from "@playwright/test";
import {
  clerk,
  clerkSetup,
  setupClerkTestingToken,
} from "@clerk/testing/playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  attachBigPng,
  captainConfigured,
  cleanup,
  newTag,
  seedOrder,
  sweepStale,
} from "./convex";
import { EGRESS_LOG } from "./global-teardown";

// Signs in once per test account and saves each session:
//  - SNAP_UID / SNAP_PWD (an admin) → .auth/e2e-state.json, the default.
//  - E2E_CAPTAIN_UID / E2E_CAPTAIN_PWD (a non-admin, optional) →
//    .auth/e2e-captain.json, for checks of what a plain captain can't do.
// Then sweeps E2E rows left behind by a run that crashed before cleanup,
// checks the big-PNG fixture is reused (IMG-02, below), and starts this
// run's egress log (IMG-02, see global-teardown.ts).
async function signIn(
  browser: Browser,
  baseURL: string,
  uid: string,
  pwd: string,
  file: string,
) {
  const context = await browser.newContext();
  await setupClerkTestingToken({ context });
  const page = await context.newPage();
  await page.goto(baseURL);
  await clerk.signIn({
    page,
    signInParams: { strategy: "password", identifier: uid, password: pwd },
  });
  // Opening the portal creates the users row on first sign-in.
  await page.goto(`${baseURL}/portal`);
  await page.waitForURL(/\/portal/);
  await page.waitForLoadState("networkidle");
  await context.storageState({ path: file });
  await context.close();
}

// IMG-02's quota guard, as a run-level precondition rather than a test
// (TS-01): the print-size fixture is uploaded at most once per deployment.
// Attach it twice to one E2E-tagged design; the second attach must reuse the
// stored blob. The rows carry the tag, so a cleanup that fails here is left
// to the next run's sweepStale; the blob itself is pinned by its sha256.
async function checkBigPngReused() {
  const tag = newTag();
  try {
    const { designId } = seedOrder(tag);
    const first = await attachBigPng(designId, false);
    const second = await attachBigPng(designId, false);
    if (!second.reused || second.storageId !== first.storageId) {
      throw new Error(
        `IMG-02: the second attachBigPng did not reuse the stored print file ` +
          `(reused=${second.reused}, first=${first.storageId}, second=${second.storageId})`,
      );
    }
    console.log(`IMG-02: big PNG stored once, second attach reused it (${second.storageId})`);
  } finally {
    try {
      cleanup(tag);
    } catch (e) {
      console.warn(`IMG-02 check: cleanup of ${tag} failed; sweepStale will retry`, e);
    }
  }
}

export default async function globalSetup(config: FullConfig) {
  const uid = process.env.SNAP_UID;
  const pwd = process.env.SNAP_PWD;
  if (!uid || !pwd)
    throw new Error("SNAP_UID and SNAP_PWD must be set in .env.local");

  mkdirSync(path.dirname(EGRESS_LOG), { recursive: true });
  writeFileSync(EGRESS_LOG, "");

  await clerkSetup();
  const baseURL = config.projects[0].use.baseURL!;
  mkdirSync(".auth", { recursive: true });
  const browser = await chromium.launch();
  await signIn(browser, baseURL, uid, pwd, ".auth/e2e-state.json");
  if (captainConfigured()) {
    await signIn(
      browser,
      baseURL,
      process.env.E2E_CAPTAIN_UID!,
      process.env.E2E_CAPTAIN_PWD!,
      ".auth/e2e-captain.json",
    );
  }
  await browser.close();

  sweepStale();
  await checkBigPngReused();
}
