// Run against a local production build seeded with scripts/seed_a11y_fixture.py.
import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";
const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const widths = [320, 360, 375, 390, 414, 430];
const rounds = Number(process.env.ROUNDS || 10);
const errors = [];
try {
  for (let i = 0; i < rounds; i++)
    await Promise.all(
      widths.map(async (width) => {
        const p = await browser.newPage();
        try {
          p.on("pageerror", (e) => errors.push([width, e.message]));
          await p.setViewport({
            width,
            height: 812,
            isMobile: true,
            hasTouch: true,
          });
          await p.evaluateOnNewDocument(
            (theme) => localStorage.setItem("opticgeo.theme", theme),
            i % 2 ? "dark" : "light",
          );
          const response = await p.goto(
            "http://127.0.0.1:3000/r/a11y-scorecard",
            { waitUntil: "networkidle0" },
          );
          assert.equal(response.status(), 200);
          assert(await p.$("main h1"));
          assert(
            await p.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
            "Scorecard overflow at " + width,
          );
        } finally {
          await p.close();
        }
      }),
    );
  assert.deepEqual(errors, []);
  console.log(rounds * widths.length, "mobile scorecard loads passed");
} finally {
  await browser.close();
}
// As in beta-check, flush the results after Chrome closes even if driver timers remain.
process.stdout.write("", () => process.exit(0));
