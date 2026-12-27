// Run against the local production build. Set QA_SHOTS to an existing directory for captures.
import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const errors = [];
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
try {
  for (const width of [1366, 375, 320, 768, 1024]) {
    const page = await browser.newPage();
    page.on("pageerror", e => errors.push(e.message));
    const height = width === 320 ? 568 : width === 375 ? 667 : 850;
    await page.setViewport({ width, height, isMobile: width < 800, hasTouch: width < 800 });
    const capture = async name => {
      await wait(300);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), width + " overflow " + name);
      if (process.env.QA_SHOTS) await page.screenshot({ path: process.env.QA_SHOTS + "/" + width + name + ".jpg", quality: 87 });
    };
    for (const [route, count] of [["/", 3], ["/why-geo", 5], ["/signup", 0]]) {
      await page.goto("http://127.0.0.1:3000" + route, {waitUntil:"networkidle2"});
      assert.equal(await page.$$eval("canvas", nodes => nodes.length), 0);
      await capture(route === "/" ? "hero" : route.slice(1));
      if (route === "/") {
        await page.click(".audit-sheet input");
        await page.waitForFunction(() => document.querySelector("output").textContent.includes("82"));
        assert.equal(await page.$eval(".sheet-score", el => el.textContent.trim()), "69 / 100");
        await capture("estimate");
        for (const button of await page.$$(".guide-layout button")) {
          await button.click();
          await page.waitForFunction(el => el.getAttribute("aria-pressed") === "true", {timeout:2500}, button);
        }
        await page.evaluate(() => document.getElementById("checks").scrollIntoView({behavior:"instant"}));
        await capture("guide");
      }
      if (!count) continue;
      const desktop = width >= 1024;
      assert.equal(await page.$eval(".reading-stage", el => el.offsetWidth > 0), desktop);
      for (const index of [0, count - 1, 1, 0]) {
        await page.evaluate(i => {
          const el = document.querySelectorAll(".reading-step")[i];
          scrollBy({ top: el.getBoundingClientRect().top - innerHeight * 0.23, behavior: "instant" });
        }, index);
        if (desktop) {
          await page.waitForFunction(i => document.querySelectorAll(".reading-step")[i].dataset.current === "true", {timeout:2500}, index);
          assert(await page.evaluate(i => {
            const stage = document.querySelector(".reading-stage");
            const expected = document.querySelectorAll(".reading-inline")[i].textContent;
            return stage.textContent.includes(expected) && stage.getBoundingClientRect().top >= 50;
          }, index));
        }
        if (index !== 1) await capture("step" + count + "-" + index);
      }
      await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
      assert(await page.evaluate(() => !document.querySelector(".reading-stage").offsetWidth &&
        [...document.querySelectorAll(".reading-inline")].every(el => el.offsetWidth > 150)));
      await page.emulateMediaFeatures([]);
    }
    if (width < 768) {
      await page.goto("http://127.0.0.1:3000/pricing", {waitUntil:"networkidle2"});
      for (const name of ["Growth", "Agency", "Starter", "Free"]) {
        await page.evaluate(label => {
          const buttons = document.querySelectorAll('[aria-label="Select a plan"] button');
          [...buttons].find(b => b.textContent.trim() === label).click();
        }, name);
        await page.waitForFunction(label => [...document.querySelectorAll("#pricing h2")].some(h =>
          h.textContent.trim() === label && h.offsetWidth > 0), {timeout:2500}, name);
        await capture("pricing-" + name);
      }
    }
    if (width === 1366) {
      await page.goto("http://127.0.0.1:3000/workspace?scan=kova-sandbox&tab=audit", {waitUntil:"networkidle2"});
      const toggle = '[aria-label="Site audit view mode"] button';
      await page.waitForSelector(toggle, {timeout:8000});
      assert.equal(await page.$("canvas"), null);
      const [list, stack] = await page.$$(toggle);
      await stack.click();
      await page.waitForSelector("canvas", {visible:true, timeout:8000});
      await wait(1400);
      const controls = await page.$$('[aria-label="Inspect audit layers"] button');
      assert.equal(controls.length, 5);
      for (const control of controls) {
        await control.focus();
        await page.keyboard.press("Enter");
        await page.waitForFunction(el => el.getAttribute("aria-pressed") === "true", {timeout:2000}, control);
      }
      await capture("explorer");
      await list.click();
      await page.waitForSelector("canvas", {hidden:true, timeout:3000});
      console.log("On-demand 3D and return to list passed");
    }
    await page.close();
    console.log(width, "preview, scroll sequence, inline examples and layouts passed");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

process.stdout.write("", () => process.exit(0));
