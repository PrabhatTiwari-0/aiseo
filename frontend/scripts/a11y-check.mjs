#!/usr/bin/env node
/**
 * Accessibility check: opens every main page in headless Chrome and runs axe-core
 * (WCAG 2.0/2.1/2.2 A + AA, plus axe best practices) on desktop, phone and dark mode.
 *
 * Fails (exit 1) on any critical, serious or moderate problem. Minor ones are printed only.
 *
 * Usage (app and API must already be running):
 *   npm run a11y
 *   BASE_URL=http://localhost:3200 SCORECARD_ID=a11y-scorecard npm run a11y
 *
 * Env:
 *   BASE_URL      Frontend URL (default http://localhost:3000)
 *   CHROME_PATH   Chrome/Chromium binary (default: common macOS/Linux locations)
 *   SCORECARD_ID  Saved scan id to check the public scorecard page /r/<id> (optional)
 */
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

import puppeteer from "puppeteer-core";

const require = createRequire(import.meta.url);
const AXE_SOURCE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const BASE_URL = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const SCORECARD_ID = process.env.SCORECARD_ID || "";
const FAIL_ON = new Set(["critical", "serious", "moderate"]);

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);

const EXAMPLE = "/workspace?scan=kova-sandbox&tab=";
const PAGES = [
  ["home", "/"],
  ["why-geo", "/why-geo"],
  ["pricing", "/pricing"],
  ["login", "/login"],
  ["signup", "/signup"],
  ["forgot-password", "/forgot-password"],
  ["overview", `${EXAMPLE}overview`],
  ["answers", `${EXAMPLE}answers`],
  ["site-audit", `${EXAMPLE}audit`],
  ["action-plan", `${EXAMPLE}plan`],
  ["outreach", `${EXAMPLE}outreach`],
  ["trends", `${EXAMPLE}trends`],
  ["settings", "/workspace/settings"],
  ...(SCORECARD_ID ? [["scorecard", `/r/${SCORECARD_ID}`]] : []),
];

const VIEWS = [
  { name: "desktop", width: 1440, height: 900, mobile: false, dark: false },
  { name: "phone", width: 390, height: 844, mobile: true, dark: false },
  // Dark mode exists in the workspace only (toggled from the top bar).
  { name: "dark", width: 1440, height: 900, mobile: false, dark: true, onlyWorkspace: true },
];

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function switchToDark(page) {
  for (const button of await page.$$("button")) {
    const label = await button.evaluate((el) => el.getAttribute("aria-label") || "");
    if (/dark theme/i.test(label)) {
      await button.click();
      await wait(600);
      return true;
    }
  }
  return false;
}

async function main() {
  const chromePath = CHROME_CANDIDATES.find((p) => existsSync(p));
  if (!chromePath) {
    console.error("No Chrome found. Set CHROME_PATH to a Chrome or Chromium binary.");
    process.exit(2);
  }

  const browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: true,
    args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });

  const failures = [];
  const rows = [];
  try {
    for (const [name, path] of PAGES) {
      for (const view of VIEWS) {
        if (view.onlyWorkspace && !path.startsWith("/workspace?")) continue;
        const label = `${name} (${view.name})`;
        const page = await browser.newPage();
        await page.setViewport({
          width: view.width,
          height: view.height,
          isMobile: view.mobile,
          hasTouch: view.mobile,
        });
        const pageErrors = [];
        page.on("pageerror", (err) => pageErrors.push(err.message));
        // Skip the one-time brand splash so axe sees the real page.
        await page.evaluateOnNewDocument(() => {
          try {
            sessionStorage.setItem("opticgeo.splashSeen", "1");
          } catch {
            /* storage unavailable */
          }
        });

        const response = await page
          .goto(`${BASE_URL}${path}`, { waitUntil: "networkidle0", timeout: 60_000 })
          .catch((err) => {
            failures.push(`${label}: page didn't load (${err.message})`);
            return null;
          });
        if (!response) {
          await page.close();
          continue;
        }
        if (response.status() >= 400) failures.push(`${label}: HTTP ${response.status()}`);
        await wait(2000);
        if (view.dark && !(await switchToDark(page))) failures.push(`${label}: dark theme toggle not found`);

        await page.evaluate(AXE_SOURCE);
        const violations = await page.evaluate(async () => {
          // eslint-disable-next-line no-undef
          const result = await axe.run(document, {
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"],
            },
          });
          return result.violations.map((v) => ({
            id: v.id,
            impact: v.impact,
            help: v.help,
            helpUrl: v.helpUrl,
            nodes: v.nodes.map((n) => ({
              target: n.target.join(" "),
              summary: (n.failureSummary || "").split("\n").slice(1, 2).join(" ").trim(),
            })),
          }));
        });

        const blocking = violations.filter((v) => FAIL_ON.has(v.impact));
        rows.push({
          page: label,
          blocking: blocking.reduce((sum, v) => sum + v.nodes.length, 0),
          minor: violations.filter((v) => !FAIL_ON.has(v.impact)).reduce((sum, v) => sum + v.nodes.length, 0),
          "page errors": pageErrors.length,
        });
        for (const v of violations) {
          const tag = FAIL_ON.has(v.impact) ? "FAIL" : "minor";
          console.log(`\n[${tag}] ${label} · ${v.impact} · ${v.id}: ${v.help}\n  ${v.helpUrl}`);
          for (const n of v.nodes.slice(0, 8)) console.log(`  - ${n.target}${n.summary ? `  (${n.summary})` : ""}`);
          if (v.nodes.length > 8) console.log(`  … and ${v.nodes.length - 8} more`);
        }
        if (blocking.length) failures.push(`${label}: ${blocking.map((v) => v.id).join(", ")}`);
        for (const msg of pageErrors) failures.push(`${label}: page error: ${msg.slice(0, 160)}`);
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }

  console.log("");
  console.table(rows);
  if (failures.length) {
    console.error(`\nAccessibility check failed (${failures.length}):\n- ${failures.join("\n- ")}`);
    process.exit(1);
  }
  console.log(`\nAccessibility check passed: ${rows.length} page views, no critical, serious or moderate problems.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
