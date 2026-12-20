// Responsive layout checks using the actual app, without native permission or AI requests.
const { chromium } = require("playwright");
const startServer = require("./server");
const assert = require("node:assert/strict");

(async () => {
  const server = await startServer();
  let browser;
  let count = 0;
  try {
    browser = await chromium.launch(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {});
    const page = await browser.newPage({ viewport: { width: 320, height: 700 }, reducedMotion: "reduce", serviceWorkers: "block" });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(server.url);
    await page.click("[data-action=onboard-done]");
    const check = (name, condition) => {
      assert.ok(condition, name);
      console.log("PASS " + name);
      count++;
    };
    for (const [width, height] of [[320, 700], [600, 960], [800, 1280], [844, 390], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      const sideRail = width >= 1024 && height >= 600;
      const layout = await page.locator("nav").evaluate(nav => {
        const r = nav.getBoundingClientRect();
        const m = document.querySelector("main").getBoundingClientRect();
        return {
          inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
          rail: r.right < m.left,
          bottom: r.bottom > innerHeight * 0.8,
          buttons: [...nav.querySelectorAll("button")].every(b => {
            const a = b.getBoundingClientRect();
            return a.width > 0 && a.height > 0 && a.left >= r.left && a.right <= r.right;
          })
        };
      });
      check(width + "x" + height + " nav visible and adaptive", layout.inside && layout.buttons && (sideRail ? layout.rail : layout.bottom));
      for (const tab of ["focus", "plan", "lang", "optic", "cards", "ai", "settings"]) {
        await page.click("#nav-" + tab);
        await page.locator("#tab-" + tab + ".active").waitFor();
        check(width + "x" + height + " " + tab + " fits", await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        if (tab === "optic") {
          for (const sub of ["mock", "mistakes"]) {
            await page.click('[data-action="exam-sub"][data-sub="' + sub + '"]');
            await page.locator("#sub-" + sub + ".active").waitFor();
            check(width + "x" + height + " " + sub + " fits", await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
          }
          await page.click('[data-action="exam-sub"][data-sub="optic"]');
        }
      }
      await page.click("#nav-focus");
      const focusColumns = await page.locator(".focus-layout").evaluate(el => getComputedStyle(el).display === "grid");
      check(width + "x" + height + " focus columns correctly selected", focusColumns === (width >= 760));
    }
    await page.click("#nav-cards");
    await page.fill("#newCardFront", "Tablet test");
    await page.fill("#newCardBack", "Tablet answer");
    await page.click('[data-action="card-add"]');
    const before = await page.evaluate(() => SarmalixApp.getState().cards.length);
    await page.setViewportSize({ width: 800, height: 1280 });
    check("Rotation preserves study data and active tab", await page.evaluate(n => SarmalixApp.getState().cards.length === n && document.querySelector("#tab-cards").classList.contains("active"), before));
    check("No page errors", errors.length === 0);
    console.log(count + " passed, 0 failed");
  } finally {
    if (browser) await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
