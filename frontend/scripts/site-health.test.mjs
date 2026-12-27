// Run with node --experimental-strip-types --test scripts/site-health.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { buildHealth } from "../src/lib/siteHealth.ts";
const url = "https://example.com/";
const issue = {
  area: "Search",
  label: "Title",
  state: "review",
  fix: "Write a title",
};
const scan = {
  url,
  technical_audit: { render_check: { final_url: url, page_checks: [issue] } },
};
const page = { url, final: url, state: "ok", issues: [issue], first_ms: 1000 };
const item = {
  title: "Structured data",
  category: "schema",
  status: "todo",
  steps: ["Step"],
  readiness_points: 16,
  overall_points: 8,
};
const data = {
  metrics: {
    "mobile.LCP": { n: 5, p75: 3000 },
    "desktop.CLS": { n: 3, p75: 0.1 },
  },
  report: {
    pages: [page],
    links: [
      { source: url, target: url + "missing", status: 404, state: "missing" },
      {
        source: url,
        target: url + "blocked",
        status: 403,
        state: "restricted",
      },
    ],
  },
};
test("Unavailable destinations lead the plan and restrictions stay separate", () => {
  const { tasks, broken, slow, vitals } = buildHealth(
    scan,
    [item],
    false,
    data,
  );
  assert.equal(tasks[0].area, "Links");
  assert.equal(broken.length, 1);
  assert.equal(slow.length, 1);
  assert.equal(vitals.length, 2);
  assert.deepEqual(
    tasks.filter((t) => t.area === "Web Vitals").map((t) => t.reason),
    ["LCP 3000 ms · 5 samples"],
  );
});
test("Use the latest crawled HTML, grouping flags across distinct pages", () => {
  const second = { ...page, final: url + "more" };
  const findings = (pages) =>
    buildHealth(scan, [], false, {
      metrics: {},
      report: { pages, links: [] },
    }).tasks.filter((t) => t.area === "Search");
  assert.equal(findings([page, page, second])[0].evidence.length, 2);
  assert.equal(findings([{ ...page, issues: [] }]).length, 0);
});
test("Completed fixes leave the priority queue and missing measurements stay empty", () => {
  const { tasks, vitals, crawl } = buildHealth(
    scan,
    [item, { ...item, done: true }, { ...item, status: "verified" }],
    false,
  );
  assert.equal(tasks.filter((t) => t.category).length, 1);
  assert.equal(tasks.find((t) => t.category).gain, 16);
  assert.deepEqual(vitals, []);
  assert.equal(crawl, undefined);
});
test("Only successful live results can create a mention gap", () => {
  const live = {
    prompt: "Which tool?",
    mode: "live",
    engine: "gemini",
    brand_mentioned: false,
  };
  const report = {
    ...scan,
    visibility: {
      prompt_results: [
        live,
        { ...live, error: "error" },
        { ...live, mode: "demo" },
        { ...live, mentioned_runs: 1 },
      ],
    },
  };
  assert.deepEqual(
    buildHealth(report, [], true).tasks.find((t) => t.area === "AI visibility")
      .evidence,
    ["gemini · Which tool?"],
  );
  assert(
    !buildHealth(report, [], false).tasks.some(
      (t) => t.area === "AI visibility",
    ),
  );
});
test("Root slash and fragment variants count once, while queries remain distinct", () => {
  const input = {
    ...scan,
    technical_audit: {
      render_check: { final_url: "https://example.com", page_checks: [issue] },
    },
  };
  const pages = [
    page,
    { ...page, final: url + "#section" },
    { ...page, final: url + "?page=2" },
  ];
  const task = buildHealth(input, [], false, {
    metrics: {},
    report: { pages, links: [] },
  }).tasks.find((t) => t.area === "Search");
  assert.deepEqual(task.evidence, [url, url + "?page=2"]);
});
