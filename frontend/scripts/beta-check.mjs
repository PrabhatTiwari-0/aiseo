/**
 * Local, disposable Docker stack only. Creates synthetic accounts and audits example.com.
 * No AI provider keys or checkout should be configured. Use CHROME_PATH outside macOS.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import puppeteer from "puppeteer-core";

const base = "http://127.0.0.1:3000";
const health = await (await fetch(base + "/api/health")).json();
assert(!health.gemini_configured && !health.perplexity_configured && !health.openai_configured);
assert.equal(health.billing_ready, false);
const browser = await puppeteer.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const errors = [];
const reduced = process.env.REDUCED_MOTION === "1";
const capture = async (page, name) => {
  if (process.env.QA_SHOTS) await new Promise(resolve => setTimeout(resolve, 750));
  const bounds = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  assert(bounds[0] <= bounds[1], name + " overflows");
  if (process.env.QA_SHOTS) await page.screenshot({path: process.env.QA_SHOTS + "/" + name + ".jpg", quality: 82});
};
async function journey(width, height) {
  const ctx = await browser.createBrowserContext();

  const p = await ctx.newPage();
  if (reduced) await p.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  p.on("dialog", async d => { console.log("Dialog", d.type()); await d.dismiss(); });
  await p.evaluateOnNewDocument(() => {
    // Exercise the manual-copy fallback without touching the developer’s clipboard.
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  p.on("pageerror", e => errors.push([p.url().split("?")[0], e.message]));
  p.setDefaultTimeout(45000);
  await p.setViewport({width, height, isMobile: width < 600, hasTouch: width < 600});
  const has = text => p.waitForFunction(t => document.body.innerText.includes(t), {}, text);
  const click = async text => {
    console.log(width, text);
    await has(text);
    const el = await p.evaluateHandle(t => Array.from(document.querySelectorAll("button,a"))
      .find(e => (e.innerText.trim() === t || (t === "What to fix first" && e.innerText.startsWith(t))) && e.getBoundingClientRect().width > 0), text);
    assert(el.asElement(), "Missing control: " + text);
    await el.asElement().click();
  };
  await p.goto(base + "/", {waitUntil:"networkidle2"});
  await p.waitForSelector("#hero-url-input");
  assert(await p.evaluate(() => document.querySelector("form button[type=submit]").getBoundingClientRect().bottom <= innerHeight));
  await capture(p, "home-" + width);
  await p.type("#hero-url-input","example.com");
  await p.keyboard.press("Enter");
  await has("Show my fixes for free");
  await capture(p, "result-" + width);
  const checkPage = async () => {
    await p.waitForSelector(".check-report");
    assert.equal(await p.$$eval(".check-report li", items => items.length), 12);
    const file = await p.$eval(".check-report a[download]", el => decodeURIComponent(el.href.split(",")[1]));
    assert(file.includes("example.com") && file.includes("Sharing / Preview image") && file.includes("Accessibility / Form labels"));
    await p.click(".check-filter");
    await p.waitForSelector('.check-filter[aria-pressed="true"]');
    assert(await p.evaluate(() => [...document.querySelectorAll(".check-report details")].every(d => d.open)));
    await capture(p, "checks-" + width);
    await p.click(".check-filter");
  };
  await checkPage();
  await click("Show my fixes for free");
  await p.waitForSelector("#signup-email");
  await p.type("#signup-email", "local-" + randomUUID() + "@example.org");
  await p.type("#signup-password", randomUUID());
  await p.click("button[type=submit]");
  // The introductory text names the shortcut before the URL has hydrated.
  await p.waitForFunction(() => [...document.querySelectorAll("button")].some(
    button => button.innerText.trim() === "Skip & run now" && !button.disabled,
  ));
  assert(await p.evaluate(() => [...document.querySelectorAll("input")].some(i=>i.value.includes("example.com"))));
  await capture(p, "setup-" + width);
  await click("Skip & run now");
  await has("Open overview");
  await has("Not measured");
  assert(!(await p.evaluate(() => document.body.innerText.includes("Mentioned in"))));
  await capture(p, "complete-" + width);
  await click("Open overview");
  await has("What to fix first");
  await p.waitForFunction(() => new URL(location.href).searchParams.has("scan"));
  const scan = new URL(p.url()).searchParams.get("scan");
  assert(scan && scan !== "kova-sandbox");
  await capture(p, "overview-" + width);
  await checkPage();
  const status = async code => {
    for (const route of ["/api/scans/"+scan+"/public", "/r/"+scan, "/api/scorecard/"+scan]) {
      const r = await fetch(base + route);
      assert.equal(r.status,code,route);
      await r.arrayBuffer();
    }
  };
  await status(404);
  await p.click('[aria-label="Export and sharing"]');
  await click("Make public & copy");
  await new Promise(resolve => setTimeout(resolve, 800));
  await capture(p, "menu-" + width);
  await has("Stop sharing");
  await capture(p, "public-" + width);
  await status(200);
  await click("Stop sharing");
  await has("Make public & copy");
  await status(404);
  await p.reload({waitUntil:"networkidle2"});
  await has("What to fix first");
  await click("What to fix first");
  await has("Select fixes to estimate");
  await has("Print or save brief");
  const planSelector = '[aria-label="Prioritized actions"]';
  const shown = await p.$$eval(planSelector + ' ol > li', rows => rows.length);
  assert(shown > 0 && shown <= 3);
  assert.equal(await p.$$eval(".site-brief section", rows => rows.length), shown);
  await p.emulateMediaType("print");
  assert(await p.evaluate(() => document.querySelector(".site-brief").offsetWidth > 0 &&
    !document.querySelector("main")?.offsetWidth));
  await p.emulateMediaType("screen");
  assert.equal(await p.$eval(".site-brief", e => e.offsetWidth), 0);
  await capture(p, "plan-" + width);
  await p.goto(base + "/pricing",{waitUntil:"networkidle2"});
  await has("Free beta is open");
  assert(!(await p.evaluate(()=>document.body.innerText.includes("Upgrade to Growth"))));
  await capture(p, "pricing-" + width);
  await ctx.close();
  console.log(width, "signup, scan, unmeasured state, sharing, revocation, reload, plan and pricing passed");
}
try {
  if (reduced) await journey(320,568);
  else await journey(375,667);
  await journey(1366,850);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
process.stdout.write("", () => process.exit(0));
