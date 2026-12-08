import { expect, test } from "./support/fixtures";
import type { Browser, Page } from "@playwright/test";
import { seedItems, seedOrder } from "./support/convex";

// 0004 size chips + order-row cleanup, "Done when" 1, 2, 3, 4, 5, 7, 8, 12
// (docs/ux/0004-size-chips.md §10; #3 as amended by JCC at the mini gate:
// "Nothing printed" is gone). #6 (teal/semibold classes), #9-#11 (items ->
// jerseys copy) and #13 (contrast) are reviewed by eye from screenshots.
// Wording is reviewed from screenshots, so locators match the key word only.
// Runs as SNAP_UID (an admin): same list and controls as a captain.
//
// Build must use these accessible names / structure:
//   row chip      text exactly "S×1", "M×3" (size + count in two spans is fine,
//                 the chip's text is still one run); found by exact text in the row
//   total line    text "<N> jerseys", then list "Sizes on this order" with one
//                 listitem per size ("XS×1", "S×14", ...), no "·" between sizes
//   row           no "Added by" anywhere; the blank entry reads "Blank jerseys"
//                 and nothing else but its chips and jersey count
//   edit control  /^edit sidestep/i, sheet region "Sizes added by" (unchanged)
//   paste         list "Paste preview" (unchanged), chips "S×1" and "M×3"

test.use({ viewport: { width: 375, height: 812 } });

const rows = (page: Page, name: string) =>
  page
    .getByRole("main")
    .getByRole("listitem")
    .filter({ hasText: new RegExp(name, "i") });

// ── public order form helpers (as in order-form-sizes.r205.spec.ts) ─────────

function isoDate(daysAhead: number) {
  const d = new Date(Date.now() + daysAhead * 86_400_000);
  return d.toISOString().slice(0, 10);
}

async function makeOrderForm(page: Page, orderId: string) {
  await page.goto(`/portal/orders/${orderId}`);
  await page.getByRole("button", { name: /make an order form/i }).click();
  await page.getByLabel(/deadline/i).fill(isoDate(14));
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /make|create|start/i })
    .last()
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText(/^open$/i)).toBeVisible();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: /copy link/i }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toMatch(/\/run\/[a-z0-9]+$/);
  return link;
}

async function submitAsPlayer(
  browser: Browser,
  browserErrors: string[],
  link: string,
  who: { name: string; email: string },
  card: { name: string; number: string },
  sizes: Record<string, number>,
) {
  const ctx = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    viewport: { width: 375, height: 812 },
  });
  const player = await ctx.newPage();
  player.on("console", (m) => {
    if (
      m.type() === "error" &&
      !/React DevTools|Clerk has been loaded|Fast Refresh|HMR/.test(m.text())
    )
      browserErrors.push(`console: ${m.text()}`);
  });
  player.on("pageerror", (e) => browserErrors.push(`pageerror: ${e.message}`));

  await player.goto(link);
  await expect(player.getByLabel(/your name/i)).toBeVisible();
  await player.getByLabel(/your name/i).fill(who.name);
  await player.getByLabel(/your email/i).fill(who.email);
  await player.getByLabel(/name on jersey/i).fill(card.name);
  await player.getByLabel(/^number/i).fill(card.number);
  for (const [size, qty] of Object.entries(sizes))
    for (let i = 0; i < qty; i++)
      await player
        .getByRole("button", { name: new RegExp(`add one ${size}\\b`, "i") })
        .click();
  await player.getByRole("button", { name: /^submit/i }).click();
  await expect(player.getByRole("status")).toBeVisible();
  await ctx.close();
}

// ── Done when 4 ─────────────────────────────────────────────────────────────
// Moved here from r202/r205: who sent what is answered in the edit sheet, by
// full name as before (the first-name-only rule belonged to the row's line).

test("375px: ⋯ on a player with the captain's S×1 and Quinn's M×1 still lists both people and their sizes under 'Sizes added by'", { tag: "@pinned-375" }, async ({
  page,
  browser,
  tag,
  browserErrors,
}) => {
  const order = seedOrder(tag);
  seedItems(tag, order.orderId, [
    { name: "Sidestep", number: "72", size: "S", qty: 1 },
  ]);
  const link = await makeOrderForm(page, order.orderId);
  const quinn = { name: `Quinn ${tag.slice(-6)}`, email: `${tag}-q@example.com` };
  await submitAsPlayer(
    browser,
    browserErrors,
    link,
    quinn,
    { name: "Sidestep", number: "72" },
    { M: 1 },
  );

  await page.goto(`/portal/orders/${order.orderId}`);
  await expect(rows(page, "sidestep")).toHaveCount(1);
  await page.getByRole("button", { name: /^edit sidestep/i }).click();

  const added = page
    .getByRole("dialog")
    .getByRole("region", { name: /sizes added by/i });
  await expect(added.getByRole("listitem")).toHaveCount(2);
  await expect(added).toContainText(/you/i);
  await expect(added).toContainText("S×1");
  await expect(added).toContainText(quinn.name);
  await expect(added).toContainText("M×1");
});
