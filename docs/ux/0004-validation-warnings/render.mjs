// Renders mockup.html to the PNGs next to it. Run from the repo root:
//   node docs/ux/0004-validation-warnings/render.mjs
// Uses the app's Inter from .next/static/media when a dev run left it there.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(join(here, "../../.."));
const { chromium } = await import(pathToFileURL(join(repo, "node_modules/playwright/index.mjs")).href);
const media = join(repo, ".next/static/media");
const chunks = join(repo, ".next/static/chunks");
let fontCss = "";
if (existsSync(chunks)) {
  for (const f of readdirSync(chunks).filter((n) => n.endsWith(".css"))) {
    const css = readFileSync(join(chunks, f), "utf8");
    const m = css.match(/@font-face\{font-family:Inter;[^}]*?src:url\(\.\.\/media\/([^)]+\.p\.[^)]+)\)/);
    if (m && !fontCss) fontCss = `@font-face{font-family:'Inter';font-weight:100 900;src:url('${pathToFileURL(join(media, m[1]))}')}`;
  }
}
const page = pathToFileURL(join(here, "mockup.html")).href;
const browser = await chromium.launch();
// Optional frame names as args (e.g. `render.mjs paste`) re-export only those.
const wanted = process.argv.slice(2);
const frames = wanted.length ? wanted : ["list", "sheet", "paste", "admin"];
for (const frame of frames)
  for (const theme of ["light", "dark"]) {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    await p.goto(`${page}?frame=${frame}&theme=${theme}`);
    if (fontCss) await p.addStyleTag({ content: fontCss });
    await p.evaluate(() => document.fonts.ready);
    const file = `${frame}-375-${theme}.png`;
    await p.screenshot({ path: join(here, file), fullPage: true });
    const m = await p.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      dup: [...document.querySelectorAll(".dup")].map((e) => e.textContent),
      rows: [...document.querySelectorAll(".row")].map((e) => Math.round(e.getBoundingClientRect().height)),
      numColor: [...new Set([...document.querySelectorAll(".num")].map((e) => getComputedStyle(e).color))],
    }));
    console.log(file, JSON.stringify(m));
    await ctx.close();
  }
await browser.close();
