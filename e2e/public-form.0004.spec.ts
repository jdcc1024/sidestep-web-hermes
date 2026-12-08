import { expect, expectNoHorizontalScroll, test } from "./support/fixtures";
import type { Browser, Page } from "@playwright/test";
import { addDesign, attachFile, seedItems, seedOrder } from "./support/convex";

// 0004 R3-01 public order form redesign, "Done when" 1-6
// (backlog/R3-01-public-form-redesign.md, docs/ux/0004-public-form.md §6).
// Looks and copy (40px height, 3-across grid, the 5 strings, dark mode) are
// reviewed from screenshots, so locators match key words only.
// Runs as SNAP_UID (an admin) to make the form; players are anonymous.
//
// Build must use these accessible names / structure:
//   picture        <img alt="<title> main image"> (DesignThumbnail); zoomable
//                  one is a button /view .* full size/i that opens a dialog
//                  holding the full-size <img>
//   no-picture     no <img alt=/main image/>, no /full size/ button; text
//                  "Design: <title>" is on the page
//   design choice  radiogroup "Design" in the Jersey 1 fieldset; one radio per
//                  design, its accessible name contains the title
//   name/number    getByLabel(/name on jersey/i), getByLabel(/^number/i) (as today)
//   sizes          buttons /add one <SIZE>\b/i (as today)
//   roster row     pick-your-name: one <button aria-expanded> per player (name
//                  contains the player's name); chips are exact text "S×1";
//                  header text "<n> jerseys"

const isoDate = (daysAhead: number) =>
  new Date(Date.now() + daysAhead * 86_400_000).toISOString().slice(0, 10);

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

async function usePickMode(page: Page, orderId: string) {
  await page.goto(`/portal/orders/${orderId}/run/setup`);
  const pick = page.getByRole("radio", {
    name: /players pick their name from your list/i,
  });
  await pick.check();
  await expect(pick).toBeChecked();
  // The radio is optimistic: wait until a reload reads the committed mode.
  await expect(async () => {
    await page.reload();
    await expect(
      page.getByRole("radio", { name: /players pick their name from your list/i }),
    ).toBeChecked({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
}

// A player is an anonymous browser.
async function openAsPlayer(
  browser: Browser,
  browserErrors: string[],
  link: string,
  width = 375,
) {
  const ctx = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    viewport: { width, height: 812 },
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
  return { player, close: () => ctx.close() };
}

const mainPictures = (p: Page) => p.locator('img[alt*="main image" i]');

// ── Done when 1 ─────────────────────────────────────────────────────────────

test("375px: a single-design form with a PNG main picture shows it above 'Your name', and tapping it opens it full size", { tag: "@pinned-375" }, async ({
  page,
  browser,
  tag,
  browserErrors,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const order = seedOrder(tag);
  attachFile(order.designId, "png", true, { withPreview: true });
  const link = await makeOrderForm(page, order.orderId);

  const { player, close } = await openAsPlayer(browser, browserErrors, link);
  await expect(mainPictures(player).first()).toBeVisible();
  const pic = await mainPictures(player).first().boundingBox();
  const nameField = await player.getByLabel(/your name/i).boundingBox();
  expect(pic!.y + pic!.height, "picture sits above Your name").toBeLessThanOrEqual(
    nameField!.y,
  );

  await player.getByRole("button", { name: /full size/i }).click();
  const dialog = player.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('img[alt*="main image" i]')).toBeVisible();
  await expectNoHorizontalScroll(player);
  await close();
});

// ── Done when 3 ─────────────────────────────────────────────────────────────

test("375px: a two-design form has a picture tile per design, and picking 'Away Kit' shows its title, not an id", { tag: "@pinned-375" }, async ({
  page,
  browser,
  tag,
  browserErrors,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const order = seedOrder(tag);
  const away = addDesign(tag, order.orderId, "Away Kit");
  attachFile(order.designId, "png", true, { withPreview: true });
  attachFile(away.designId, "png", true, { withPreview: true });
  const link = await makeOrderForm(page, order.orderId);

  const { player, close } = await openAsPlayer(browser, browserErrors, link);
  // One tile per design, above the form.
  const tiles = player.getByRole("button", { name: /full size/i });
  await expect(tiles).toHaveCount(2);
  const tile = await tiles.first().boundingBox();
  const nameField = await player.getByLabel(/your name/i).boundingBox();
  expect(tile!.y + tile!.height).toBeLessThanOrEqual(nameField!.y);

  const jersey = player.getByRole("group", { name: /jersey 1/i });
  const choices = jersey.getByRole("radiogroup", { name: /design/i });
  await expect(choices.getByRole("radio")).toHaveCount(2);
  await choices.getByRole("radio", { name: /away kit/i }).click();
  await expect(choices.getByRole("radio", { name: /away kit/i })).toBeChecked();
  await expect(choices.getByRole("radio", { name: /away kit/i })).toContainText(
    /away kit/i,
  );
  // No raw Convex id (32 lowercase alphanumerics) anywhere in the card.
  await expect(jersey).not.toContainText(/[a-z0-9]{28,}/);
  await expectNoHorizontalScroll(player);
  await close();
});

// ── Done when 5 ─────────────────────────────────────────────────────────────

test("375px: pick-your-name: Sidestep's row closes with S×1 M×2 XL×1, Avery's opens, 4 jerseys, and Submit sends those 4", { tag: "@pinned-375" }, async ({
  page,
  browser,
  tag,
  browserErrors,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const order = seedOrder(tag);
  seedItems(tag, order.orderId, [
    { name: "Sidestep", number: "72" },
    { name: "Avery Quinn", number: "7" },
  ]);
  const link = await makeOrderForm(page, order.orderId);
  await usePickMode(page, order.orderId);

  const { player, close } = await openAsPlayer(browser, browserErrors, link);
  const row = (name: RegExp) =>
    player.locator("form button[aria-expanded]").filter({ hasText: name });
  const sidestep = row(/sidestep/i);
  const avery = row(/avery quinn/i);

  // Nothing is open by default.
  await expect(sidestep).toHaveAttribute("aria-expanded", "false");
  await expect(avery).toHaveAttribute("aria-expanded", "false");

  await sidestep.click();
  await expect(sidestep).toHaveAttribute("aria-expanded", "true");
  for (const size of ["S", "M", "M", "XL"])
    await player
      .getByRole("button", { name: new RegExp(`add one ${size}\\b.*sidestep`, "i") })
      .click();

  await avery.click();
  await expect(sidestep).toHaveAttribute("aria-expanded", "false");
  await expect(avery).toHaveAttribute("aria-expanded", "true");
  await expect(sidestep.getByText("S×1", { exact: true })).toBeVisible();
  await expect(sidestep.getByText("M×2", { exact: true })).toBeVisible();
  await expect(sidestep.getByText("XL×1", { exact: true })).toBeVisible();
  await expect(player.getByText(/\b4 jerseys\b/i)).toBeVisible();
  await expectNoHorizontalScroll(player);

  await player.getByLabel(/your name/i).fill(`Pat ${tag.slice(-6)}`);
  await player.getByLabel(/your email/i).fill(`${tag}@example.com`);
  await player.getByRole("button", { name: /^submit/i }).click();
  await expect(player.getByRole("status")).toBeVisible();
  await close();

  // The captain's list has exactly those 4 jerseys on Sidestep.
  await page.goto(`/portal/orders/${order.orderId}`);
  const mine = page
    .getByRole("main")
    .getByRole("listitem")
    .filter({ hasText: /sidestep/i });
  await expect(mine.getByText("S×1", { exact: true })).toBeVisible();
  await expect(mine.getByText("M×2", { exact: true })).toBeVisible();
  await expect(mine.getByText("XL×1", { exact: true })).toBeVisible();
  await expect(page.getByText(/\b4 jerseys\b/i).first()).toBeVisible();
});
