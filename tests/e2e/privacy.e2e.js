const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const startServer = require("./server");

(async () => {
  const srv = await startServer();
  const browser = await chromium.launch(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {});
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errors = [], requests = [];
  let consent = false, releaseDelayed, sawDelayed;
  let delayed = new Promise(resolve => { sawDelayed = resolve; });
  const hold = new Promise(resolve => { releaseDelayed = resolve; });
  page.on("pageerror", e => errors.push(e.message));
  page.on("dialog", d => /AI Koç ve konu oluşturma/.test(d.message()) ? (consent ? d.accept() : d.dismiss()) : d.accept());
  await page.route("https://privacy-worker.example/**", async route => {
    const req = route.request();
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (req.method() !== "POST") return route.fulfill({ status: 200, headers, body: '{"ok":true}' });
    const body = JSON.parse(req.postData() || "{}");
    requests.push(body.prompt);
    if (body.prompt === "delayed") { sawDelayed(); await hold; }
    await route.fulfill({ status: 200, headers, contentType: "application/json", body: JSON.stringify({ reply: "Sample AI response", quota: { limit: 10, remaining: 9 } }) }).catch(() => {});
  });
  try {
    await page.goto(srv.url);
    await page.click("[data-action=onboard-done]");
    await page.click("#nav-settings");
    await page.waitForFunction(() => {
      const b = document.querySelector("#privacyOpenBtn").getBoundingClientRect();
      const nav = document.querySelector("nav").getBoundingClientRect();
      return scrollY === 0 && b.top >= 0 && b.bottom < nav.top;
    });
    assert.equal(await page.getByRole("button", {name: "Gizlilik Politikası", exact: true}).count(), 1);
    console.log("PASS privacy policy button is reachable without scrolling or navigation overlap");
    await ctx.setOffline(true);
    await page.click("#privacyOpenBtn");
    assert.equal(await page.locator("#privacyDlg").isVisible(), true);
    assert.match(await page.textContent("#privacyPolicyBody"), /Hesap gerekmez/);
    assert.match(await page.textContent("#privacyPolicyBody"), /Rehber, SMS/);
    assert.match(await page.textContent("#privacyPolicyBody"), /90 günlük/);
    assert.equal(requests.length, 0);
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#privacyDlg").isVisible(), false);
    await ctx.setOffline(false);
    console.log("PASS privacy policy opens offline, covers permissions and retention, closes with Escape");
    await page.fill("#workerUrl", "https://privacy-worker.example");
    await page.fill("#appToken", "local-token");
    await page.fill("#geminiKey", "AIzaSyTestKey_1234567890abcdef");
    await page.click("[data-action=settings-save]");
    assert.equal(await page.locator("#revokeAIConsent").isDisabled(), true);

    await page.click("#nav-ai");
    await page.fill("#aiPrompt", "deny");
    await page.click("#aiRunBtn");
    assert.equal(requests.length, 0);
    console.log("PASS denied AI consent sends no request");

    consent = true;
    await page.fill("#aiPrompt", "allowed");
    await page.click("#aiRunBtn");
    await page.waitForSelector(".bubble.ai:has-text('Sample AI response')");
    assert.deepEqual(requests, ["allowed"]);
    console.log("PASS explicit consent sends requested prompt");

    await page.fill("#aiPrompt", "delayed");
    await page.click("#aiRunBtn");
    await delayed;
    await page.click("#nav-settings");
    await page.click("#revokeAIConsent");
    releaseDelayed();
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => SarmalixApp.getState().aiConsent), false);
    assert.equal(await page.evaluate(() => SarmalixApp.getState().quota), null);
    assert.equal(await page.locator("#aiLog .bubble").count(), 0);
    assert.equal(await page.inputValue("#aiPrompt"), "");
    console.log("PASS revocation aborts pending AI and discards transient context");

    consent = false;
    await page.click("#nav-ai");
    await page.fill("#aiPrompt", "denied-again");
    await page.click("#aiRunBtn");
    assert.equal(requests.includes("denied-again"), false);
    console.log("PASS subsequent requests require new consent");

    await page.click("#nav-settings");
    const before = await page.evaluate(() => ({ ...SarmalixApp.getState() }));
    await page.setInputFiles("#backupInput", {
      name: "untrusted.json", mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ xp: 123, workerUrl: "https://evil.example", appToken: "injected", geminiKey: "injected", deviceId: "injected", aiConsent: true, aiHistory: [{ text: "injected" }], reminder: "10:00" }))
    });
    await page.waitForFunction(() => SarmalixApp.getState().xp >= 123);
    const after = await page.evaluate(() => SarmalixApp.getState());
    for (const key of ["workerUrl", "appToken", "geminiKey", "deviceId", "aiConsent", "reminder"]) assert.equal(after[key], before[key], key);
    assert.equal(after.aiHistory.length, 0);
    console.log("PASS restore cannot replace device secrets, endpoint or consent");

    await page.click("#nav-focus");
    await page.click("#startPauseBtn");
    await page.click("#nav-settings");
    await page.click("[data-action=reset-all]");
    assert.equal(await page.isVisible("#onboard"), true);
    const reset = await page.evaluate(() => SarmalixApp.getState());
    assert.equal(reset.aiConsent, false);
    assert.equal(reset.workerUrl, "");
    assert.equal(reset.geminiKey, "");
    assert.equal(reset.cards.length, 0);
    assert.equal(reset.deviceId.length, 32);
    assert.notEqual(reset.deviceId, before.deviceId);
    assert.equal(await page.textContent("#startPauseBtn"), "Başlat");
    assert.deepEqual(errors, []);
    console.log("PASS complete local reset stops timer and removes secrets and device identity");
    console.log("8 passed, 0 failed");
  } finally {
    releaseDelayed();
    await browser.close(); await srv.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
