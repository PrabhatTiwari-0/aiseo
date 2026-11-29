const $ = (id) => document.getElementById(id);

function esc(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function scoreSeverity(score) {
  if (score >= 70) return "pass";
  if (score >= 45) return "warning";
  return "critical";
}

async function loadHealth() {
  try {
    const res = await fetch("/api/health");
    const data = await res.json();
    if (data.gemini_configured) {
      $("status-dot").classList.add("live");
      $("status-text").textContent = `Gemini Live (${data.gemini_model})`;
    } else {
      $("status-text").textContent = "Demo Mode (add GEMINI_API_KEY for live Google Search)";
    }
  } catch {
    $("status-text").textContent = "Server offline";
  }
}

async function loadHistory() {
  const res = await fetch("/api/scans");
  const items = await res.json();
  const box = $("history-list");

  if (!items.length) {
    box.innerHTML = '<div class="muted">No scans saved yet.</div>';
    return;
  }

  box.innerHTML = items.map((item) => `
    <div class="history-item" data-id="${esc(item.id)}">
      <div class="history-meta">
        <div class="history-brand">${esc(item.brand_name)}</div>
        <div class="muted history-url">${esc(item.url)}</div>
      </div>
      <span class="badge ${scoreSeverity(item.overall_score)}">${item.overall_score}/100</span>
    </div>
  `).join("");

  box.querySelectorAll(".history-item").forEach((el) => {
    el.addEventListener("click", async () => {
      const r = await fetch(`/api/scans/${encodeURIComponent(el.dataset.id)}`);
      if (r.ok) renderReport(await r.json());
    });
  });
}

function renderTechnicalTab(ta) {
  $("findings-list").innerHTML = ta.findings.map((f) => `
    <div class="finding">
      <div class="finding-head">
        <span>${esc(f.title)}</span>
        <span class="badge ${esc(f.severity)}">${esc(f.severity)}</span>
      </div>
      <div class="muted">${esc(f.detail)}</div>
      <div class="finding-fix"><strong>Fix:</strong> ${esc(f.recommendation)}</div>
    </div>
  `).join("");

  $("crawlers-body").innerHTML = ta.crawler_statuses.map((c) => `
    <tr>
      <td><code>${esc(c.bot_name)}</code></td>
      <td>${esc(c.owner)}</td>
      <td><span class="badge ${esc(c.status)}">${esc(c.status)}</span></td>
      <td class="muted">${esc(c.matched_rule)}</td>
    </tr>
  `).join("");

  const af = ta.answer_first;
  const sc = ta.schema_check;
  $("metrics-summary").innerHTML = `
    Raw words: <strong>${af.word_count}</strong> &middot;
    SSR extractable: <strong>${ta.render_check.ssr_extractable ? "Yes" : "No"}</strong> &middot;
    Question H2/H3s: <strong>${af.question_headings.length}/${af.h2_h3_count}</strong> &middot;
    Tables: <strong>${af.table_count}</strong> &middot;
    Lists: <strong>${af.list_count}</strong> &middot;
    JSON-LD types: <strong>${esc(sc.found_types.join(", ") || "None")}</strong> &middot;
    /llms.txt: <strong>${ta.llms_txt.exists ? "Present" : "Missing"}</strong>
  `;
}

function renderVisibilityTab(vis) {
  $("sov-list").innerHTML = vis.competitor_shares.map((s) => `
    <div class="sov-item">
      <div class="sov-head">
        <span><strong>${esc(s.name)}</strong> ${s.is_target_brand ? '<span class="badge pass">You</span>' : ""}</span>
        <span class="muted">${s.mentions} mention(s) (${s.share_pct}%)</span>
      </div>
      <div class="bar-wrap"><div class="bar-fill" style="width:${Math.max(4, s.share_pct)}%"></div></div>
    </div>
  `).join("") || '<div class="muted">No brand mentions tracked.</div>';

  $("citations-list").innerHTML = vis.top_citation_urls.map((src) => `
    <div class="citation-row">
      <div><strong>${esc(src.domain)}</strong></div>
      <a href="${esc(src.url)}" target="_blank" rel="noopener noreferrer">${esc(src.title || src.url)}</a>
    </div>
  `).join("") || '<div class="muted">No citations returned.</div>';

  $("prompts-breakdown").innerHTML = vis.prompt_results.map((p) => `
    <div class="finding">
      <div class="finding-head">
        <span>${esc(p.prompt)}</span>
        <span class="badge ${esc(p.sentiment)}">
          ${p.brand_mentioned ? `Rank #${p.brand_rank ?? "?"} · ${esc(p.sentiment)}` : "Absent"}
        </span>
      </div>
      <div class="muted">
        <strong>Brands in answer:</strong> ${esc(p.mentioned_brands.join(", ") || "None")}
        ${p.accuracy_notes ? ` &middot; <strong>Notes:</strong> ${esc(p.accuracy_notes)}` : ""}
      </div>
      <details>
        <summary class="answer-toggle">View AI Answer &amp; Sources</summary>
        <pre class="raw-answer">${esc(p.raw_answer || p.error || "")}</pre>
      </details>
    </div>
  `).join("");
}

function renderFixesTab(fixes) {
  $("rewrites-list").innerHTML = fixes.answer_first_rewrites.map((rw) => `
    <div class="finding">
      <div class="finding-head"><span>H2: ${esc(rw.suggested_h2)}</span></div>
      <div class="finding-fix">${esc(rw.suggested_answer)}</div>
      <div class="muted"><strong>Gap fixed:</strong> ${esc(rw.current_gap)} &middot; <em>${esc(rw.why_it_works)}</em></div>
    </div>
  `).join("");

  $("fix-llms").textContent = fixes.llms_txt;
  $("fix-org").textContent = fixes.json_ld_organization;
  $("fix-app").textContent = fixes.json_ld_product_or_app;
  $("fix-faq").textContent = fixes.json_ld_faq;
  $("fix-robots").textContent = fixes.robots_txt_snippet;
}

function renderReport(report) {
  $("empty-state").classList.add("hidden");
  $("report-view").classList.remove("hidden");

  $("rep-brand").textContent = report.brand_name;
  $("rep-url").textContent = report.url;
  const modeBadge = $("rep-mode-badge");
  const isLive = report.visibility.mode === "gemini_grounded";
  modeBadge.textContent = isLive ? "Live Gemini Grounded" : "Demo Mode";
  modeBadge.className = `badge rep-mode-badge ${isLive ? "pass" : "warning"}`;
  $("download-md-btn").href = `/api/scans/${encodeURIComponent(report.id)}/report.md`;

  $("kpi-overall").textContent = `${report.overall_score}/100`;
  $("kpi-tech").textContent = `${report.technical_audit.readiness_score}/100`;
  $("kpi-vis").textContent = `${report.visibility.visibility_score}/100`;
  $("kpi-mention").textContent = `${report.visibility.mention_rate_pct}%`;
  $("kpi-rank-sub").textContent = report.visibility.avg_rank
    ? `Avg rank: #${report.visibility.avg_rank}`
    : "Not ranked yet";

  renderTechnicalTab(report.technical_audit);
  renderVisibilityTab(report.visibility);
  renderFixesTab(report.fixes);
}

function bindEvents() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.add("hidden"));
      btn.classList.add("active");
      $(btn.dataset.tab).classList.remove("hidden");
    });
  });

  document.querySelectorAll(".copy-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const text = $(btn.dataset.target).textContent;
      await navigator.clipboard.writeText(text);
      const orig = btn.textContent;
      btn.textContent = "Copied!";
      setTimeout(() => { btn.textContent = orig; }, 1400);
    });
  });

  $("scan-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("form-error").classList.add("hidden");
    const btn = $("run-btn");
    btn.disabled = true;
    btn.textContent = "Scanning site & probing Gemini...";

    const competitors = $("competitors").value.split(",").map((s) => s.trim()).filter(Boolean);
    const prompts = $("prompts").value.split("\n").map((s) => s.trim()).filter(Boolean);
    const apiKey = $("api-key").value.trim() || null;

    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: $("url").value.trim(),
          brand_name: $("brand").value.trim(),
          industry: $("industry").value.trim(),
          competitors,
          prompts,
          gemini_api_key: apiKey,
          allow_demo_fallback: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Scan failed");
      renderReport(data);
      loadHistory();
    } catch (err) {
      $("form-error").textContent = err.message;
      $("form-error").classList.remove("hidden");
    } finally {
      btn.disabled = false;
      btn.textContent = "Run Audit & Visibility Scan";
    }
  });

  $("refresh-history").addEventListener("click", loadHistory);
}

bindEvents();
loadHealth();
loadHistory();
