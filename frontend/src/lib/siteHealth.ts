import type { ActionItem, PageCheck, ScanReport } from "@/types/aiseo";
type Page = {
  url: string;
  final: string;
  state: string;
  status: number | null;
  title?: string;
  first_ms?: number;
  total_ms?: number;
  size?: number;
  scripts?: number;
  issues?: PageCheck[];
};
type Edge = {
  source: string;
  target: string;
  text: string;
  state: string;
  status: number | null;
  final?: string;
};
export type Report = {
  pages: Page[];
  links: Edge[];
  notices: string[];
  discovered: number;
  checked: number;
  seconds: number;
  at: number;
};
export type Data = {
  url: string;
  status: string;
  done: number;
  report?: Report;
  token?: string;
  metrics: Record<string, { n: number; p75: number }>;
};
export type Lab = {
  at: string;
  results: {
    device: string;
    url: string;
    metrics: Record<string, number>;
    load: number;
    resources: number;
  }[];
};
export const goals: Record<string, [string, number, string]> = {
  LCP: [
    "Largest contentful paint",
    2500,
    "Prioritize the main image or text and reduce server delay.",
  ],
  INP: [
    "Interaction to next paint",
    200,
    "Split long JavaScript tasks around user interactions.",
  ],
  CLS: [
    "Cumulative layout shift",
    0.1,
    "Reserve space for images, adverts and embedded content.",
  ],
};
export const format = (key: string, n: number) =>
  key === "CLS" ? n.toFixed(3) : Math.round(n) + " ms";

export type Task = {
  title: string;
  area: string;
  reason: string;
  fix: string;
  evidence: string[];
  rank: number;
  gain?: number;
  category?: ActionItem["category"];
};
// A saved root URL may omit the slash that the crawler always includes.
// Preserve queries and non-root trailing slashes because servers can distinguish them.
function pageKey(raw: string) {
  try {
    const url = new URL(raw);
    url.hash = "";
    return url.href;
  } catch {
    return raw;
  }
}

export function buildHealth(
  scan: ScanReport,
  items: ActionItem[],
  measured: boolean,
  data?: Data,
) {
  const tasks: Task[] = [];
  const crawl = data?.report;
  const pages = crawl?.pages ?? [];
  const broken =
    crawl?.links.filter((l) => ["missing", "loop"].includes(l.state)) ?? [];
  if (broken.length)
    tasks.push({
      title: "Repair broken links",
      area: "Links",
      rank: 0,
      reason:
        broken.length === 1 ? "1 broken link" : broken.length + " broken links",
      fix: "Update each source to link directly to a working page, then rerun the crawl.",
      evidence: broken.map(
        (l) => l.source + " → " + l.target + " · " + (l.status ?? l.state),
      ),
    });
  const failures = pages.filter(
    (p) =>
      p.state === "server error" ||
      (["missing", "loop"].includes(p.state) &&
        !broken.some((l) => l.target === p.url)),
  );
  if (failures.length)
    tasks.push({
      title: "Restore unavailable pages",
      area: "Crawl",
      rank: 0,
      reason:
        failures.length === 1
          ? "1 failed URL"
          : failures.length + " failed URLs",
      fix: "Check server logs and restore these pages or remove stale sitemap entries.",
      evidence: failures.map((p) => p.url + " · " + p.status),
    });
  const groups = new Map<string, Task>();
  function addCheck(c: PageCheck, url: string) {
    if (c.state !== "review") return;
    const key = c.area + "/" + c.label;
    const task = groups.get(key) ?? {
      title: c.label,
      area: c.area,
      reason: "",
      fix: c.fix,
      evidence: [] as string[],
      rank:
        c.area === "Sharing"
          ? 3
          : c.area === "Accessibility" || c.area === "Mobile"
            ? 1
            : 2,
    };
    if (!task.evidence.includes(url)) task.evidence.push(url);
    task.reason =
      task.evidence.length === 1
        ? "1 page flagged"
        : task.evidence.length + " pages flagged";
    groups.set(key, task);
  }
  const entry = scan.technical_audit.render_check;
  const page = pageKey(entry.final_url || scan.url);
  const checks = entry.page_checks ?? [];
  if (
    !pages.some(
      (p) => p.issues && (pageKey(p.final) === page || pageKey(p.url) === page),
    )
  )
    checks.forEach((c) => addCheck(c, page));
  pages.forEach((p) => p.issues?.forEach((c) => addCheck(c, pageKey(p.final))));
  tasks.push(...groups.values());
  const vitals = [];
  for (const device of ["mobile", "desktop"])
    for (const [key, [name, target, fix]] of Object.entries(goals)) {
      const sample = data?.metrics[device + "." + key];
      if (!sample) continue;
      vitals.push({ device, key, ...sample, target });
      if (sample.p75 > target)
        tasks.push({
          title: "Review " + name.toLowerCase() + " on " + device,
          area: "Web Vitals",
          rank: 1,
          fix,
          reason:
            key +
            " " +
            format(key, sample.p75) +
            " · " +
            sample.n +
            (sample.n === 1 ? " sample" : " samples"),
          evidence: [
            "28-day p75 · Target ≤ " +
              format(key, target) +
              ". Confirm with representative traffic.",
          ],
        });
    }
  const slow = pages
    .filter(
      (p) =>
        p.first_ms !== undefined &&
        p.first_ms >= 1000 &&
        ["ok", "redirected"].includes(p.state),
    )
    .sort((a, b) => b.first_ms! - a.first_ms!);
  if (slow.length)
    tasks.push({
      title: "Investigate slow responses",
      area: "Performance",
      rank: 2,
      reason: "At least 1 s to headers",
      fix: "Repeat the request, then check redirects, caching and server processing. This timing includes connection setup.",
      evidence: slow.map((p) => p.first_ms + " ms · " + p.url),
    });
  if (measured) {
    const gaps = scan.visibility.prompt_results.filter(
      (p) =>
        !p.error &&
        p.mode !== "demo" &&
        p.engine !== "demo" &&
        (p.mentioned_runs == null
          ? !p.brand_mentioned
          : p.mentioned_runs === 0),
    );
    if (gaps.length)
      tasks.push({
        title: "Review questions where your brand was absent",
        area: "AI visibility",
        rank: 2,
        reason:
          gaps.length === 1
            ? "1 result without a mention"
            : gaps.length + " results without mentions",
        fix: "Compare the cited sources with your page. Fill relevant gaps with clear answers and supporting evidence, then repeat these prompts.",
        evidence: gaps.map((p) => p.engine + " · " + p.prompt),
      });
  }
  for (const item of items) {
    if (item.status === "verified" || item.done || item.status === "done")
      continue;
    const gain = measured ? item.overall_points : item.readiness_points;
    tasks.push({
      title: item.title,
      category: item.category,
      area: "AI readiness",
      rank: item.category === "crawlers" ? 1 : 2,
      gain,
      reason:
        "+" +
        gain +
        (measured ? " overall" : " readiness") +
        " · " +
        item.effort,
      fix: item.why,
      evidence: item.steps,
    });
  }
  const reach = (task: Task) => (task.category ? 0 : task.evidence.length);
  tasks.sort(
    (a, b) =>
      a.rank - b.rank ||
      reach(b) - reach(a) ||
      (b.gain ?? 0) - (a.gain ?? 0) ||
      a.title.localeCompare(b.title),
  );
  return { tasks, vitals, broken, slow, groups, crawl };
}
