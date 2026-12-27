// Run only on a page you operate. No cookies, user profile or automatic clicks.
import puppeteer from "puppeteer-core";
import { fileURLToPath } from "node:url";
import { writeFile, readFile } from "node:fs/promises";
const target = new URL(process.argv[2]);
if (
  !["http:", "https:"].includes(target.protocol) ||
  target.username ||
  target.password
)
  throw Error("Enter an HTTP(S) URL");
const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const results = [];
  for (const mobile of [true, false]) {
    const ctx = await browser.createBrowserContext();
    const p = await ctx.newPage();
    await p.setViewport(
      mobile
        ? {
            width: 390,
            height: 844,
            isMobile: true,
            hasTouch: true,
            deviceScaleFactor: 2,
          }
        : { width: 1440, height: 900 },
    );
    await p.evaluateOnNewDocument(
      await readFile(
        fileURLToPath(
          new URL("../../app/static/web-vitals.js", import.meta.url),
        ),
        "utf8",
      ),
    );
    await p.evaluateOnNewDocument(() => {
      const values = (window.opticValues = {});
      for (const key of ["LCP", "FCP", "TTFB", "CLS", "INP"]) {
        window.webVitals["on" + key](
          (m) => {
            values[key] = m.value;
          },
          { reportAllChanges: true },
        );
      }
    });
    const response = await p.goto(target.href, {
      waitUntil: "load",
      timeout: 45000,
    });
    if (!response?.ok()) throw Error("Failed load: " + response?.status());
    await new Promise((resolve) => setTimeout(resolve, 4000));
    const run = await p.evaluate(() => ({
      url: location.origin + location.pathname,
      metrics: window.opticValues,
      load: performance.getEntriesByType("navigation")[0].loadEventEnd,
      resources: performance.getEntriesByType("resource").length,
    }));
    results.push({ ...run, device: mobile ? "mobile" : "desktop" });
    await ctx.close();
  }
  const data = JSON.stringify(
    { at: new Date().toISOString(), results },
    null,
    2,
  );
  await writeFile(process.argv[3] || "opticgeo-lab.json", data);
  console.log(data);
} finally {
  await browser.close();
}
