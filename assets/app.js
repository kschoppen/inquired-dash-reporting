// inquirED Reporting Dashboard — data-driven shell. Each skill drops a JSON in /data + a tab.
// Internal working dashboard (inquired.com sign-in only; Kelsey, 2026-12-03): <meta name="audience" content="internal">
const TABS = [
  { id: "overview",    label: "Overview",           data: "data/overview.json",          render: renderOverview,
    meta: { desc: "Command center — funnel health, campaign signals, and weekly pulse across all products.", cadence: "Live", next: "Always current",
      sources: ["HubSpot CRM (contacts + deals)"] } },
  { id: "monthly",    label: "Monthly Digest",      data: "data/monthly-digest.json",    render: renderMonthly,
    meta: { desc: "Full-funnel monthly report: new contacts, MQLs, SQLs, revenue, win rate by segment, and SEO.", cadence: "Monthly", next: "~Aug 1, 2026",
      sources: ["HubSpot CRM", "HubSpot Marketing Email", "MKT1 AEO site audit (monthly)", "GA4", "Semrush (Position Tracking · AI Visibility · Keyword Gap)", "Google Ads", "LinkedIn Ads"] } },
  { id: "weekly",     label: "Weekly Digest",       data: "data/weekly-digest.json",     render: renderWeekly,
    meta: { desc: "Weekly funnel snapshot: stage entries, MQL velocity, open pipeline, and active account list.", cadence: "Weekly · Mondays", next: "Jul 21, 2026",
      sources: ["HubSpot CRM (contacts + deals)", "Google Search Console (brand lift)"] } },
  // Account Pulse (MQA) archived 2026-12-03 (Kelsey). To restore: put this entry back in TABS.
  // { id: "pulse",      label: "Account Pulse (MQA)", static: true,                    render: renderAccountPulse,
  // metaFile: "data/account-pulse.json",
  // meta: { desc: "Which MQA accounts to pass to Sales, marketing's down-funnel impact, what moved this week, and stale MQAs to demote, recycle or escalate.", cadence: "Weekly · Mondays", next: "Monday",
  // sources: ["HubSpot CRM (company MQA lifecycle stage + stage dates, mqa_signal, notes_last_contacted, owner)", "Airtable Account Decisions log (stale-MQA decisions)", "Refreshed by the Monday pulse routine (PULSE_ROUTINE.md)"] } },
  { id: "weekly-sync", label: "Weekly Sync (MQA)", static: true,                   render: renderWeeklySync,
    metaFile: "data/weekly-sync.json",
    meta: { desc: "The Monday sales and marketing call: HIH by product, accounts with new interest, warm accounts, states moving, comms going out, and data flags for RevOps. Read-only here; assign and mark actioned on the GTM Hub.", cadence: "Weekly · Mondays", next: "Monday",
      sources: ["HubSpot CRM (contacts, companies, deals, HIH lead lists)", "Weekly Digest data on this dash", "Asana Editorial Calendar", "Built by the weekly-sync-refresh skill; the same data file feeds the GTM Hub Sales tab page"] } },
  { id: "state-signal", label: "State Signal (MQA)", data: "data/state-signal.json",     render: renderStateSignal,
    meta: { desc: "MQA/Engaged accounts ranked by state, cross-referenced with real, cited state curriculum/literacy policy signals (all 50 states + DC), live Starbridge RFP data, and real account-driven campaign history.", cadence: "Weekly · Mondays", next: "Sep 22, 2026",
      sources: ["HubSpot CRM (company records — mqa_lifecycle_stage, notes_last_contacted, state_st, starbridge_id)", "State DOE / legislature sites (policy citations, via WebSearch)", "Starbridge (live RFP / buyer-intelligence Bridges)", "Starbridge (Warm Signals bridges — GFE/IJ/Inkwell, live)", "State adoption Airtable base (source of truth)", "Slack #rfps (confirmed procurement-stage updates, reviewed by a person)", "inquirED Fall 2025-2026 Account-Driven Campaign brief + post-mortems"] } },
  { id: "content",    label: "Content Performance", data: "data/content-performance.json", render: renderContentPerformance,
    meta: { desc: "How inquired.com content performs week to week, by product and content type: 90-day views, form submits, engagement and search clicks, with the pages that moved most. The same marketing-ops numbers as the GTM hub's Performance page, which has every page.", cadence: "Weekly · Mondays", next: "",
      sources: ["marketing-ops performance-history.json (GA4 views, form submits and engagement; Search Console clicks), written by its Page metrics Action"] } },
  { id: "brand",      label: "Brand",              data: "data/brand.json",             render: renderBrand,
    meta: { desc: "Brand awareness: how often people search Google for inquirED and Inkwell by name, each month against the same month a year earlier.", cadence: "Monthly", next: "First Monday of the month",
      sources: ["Google Search Console (sc-domain:inquired.com, web search), pulled by scripts/gsc_brand_lift.py in the Monday Dash routine", "September 2025 to November 2026 from the brand awareness tracker sheet (retired), pulled 2026-12-03"] } },
  { id: "search",     label: "Search",             data: "data/search.json",            render: renderSearch,
    meta: { desc: "Google Ads and organic search together: the change plan, weekly results, audit findings, and where paid and organic overlap or leave gaps.", cadence: "Weekly · Mondays", next: "Monday",
      sources: ["Google Ads API (read-only reporting)", "google-ads-advisor audit (growth-marketing plugin)", "Google Search Console", "Semrush Position Tracking (via the monthly digest)", "Change plan (data/search-plan.json)", "Refreshed by the Monday search routine (SEARCH_ROUTINE.md)"] } },
  { id: "aeo",        label: "AEO",                data: "data/aeo-visibility.json",    render: renderAeo,
    meta: { desc: "Answer engine optimization: how often ChatGPT, Gemini and Perplexity name and cite inquirED, by product and buying phase, plus the monthly site audit.", cadence: "Monthly", next: "First week of the month",
      sources: ["HubSpot AEO prompt export (monthly CSV), rolled up by the aeo-coach skill", "MKT1 AEO site audit (monthly cloud routine, AEO_ROUTINE.md)", "Targets and decisions: Reporting/aeo-coach/tracker.json (growth-marketing)"] } },
  { id: "competitive", label: "Competitive Intel",  static: true,                        render: renderCompetitiveIntel,
    metaFile: "data/competitive-intel.json",
    meta: { desc: "Competitive landscape scan across Inkwell (ELA), Inquiry Journeys (SS), and GF8 (PreK) — K–5 scope.", cadence: "Bi-monthly", next: "Sep 2026",
      sources: ["Competitor websites", "Meta Ad Library", "LinkedIn Ad Library", "Google Ads Transparency Center", "Semrush (keywords)", "Web search (weekly news signals)", "HubSpot (closed-lost deals)", "Gainsight (churn)"] } },
  { id: "nurture",     label: "Nurture Programs",   static: true,                        render: renderNurturePrograms,
    metaFile: "data/nurture-programs.json",
    meta: { desc: "HubSpot email nurture programs: lifecycle movement since launch, plus delivery, open, click and click-to-open by program and email.", cadence: "Weekly, Tue 7am ET", next: "Tuesday",
      sources: ["HubSpot Marketing Email", "HubSpot CRM (lifecycle + nurture_track)", "Manually maintained workflow registry (data/nurture-workflows.json)", "Refreshed by the Tuesday nurture routine (NURTURE_ROUTINE.md)"] } },
  { id: "teacher-nurture", label: "Teacher Nurture", static: true,                      render: renderTeacherNurture,
    metaFile: "data/teacher-nurture-snapshot.json",
    meta: { desc: "IJ Teacher Marketing Program in Mailchimp: teachers by phase with week-over-week movement, plus send/open/click performance for all six automation flows.", cadence: "Weekly, Tue 7:30am ET", next: "Tuesday",
      sources: ["Mailchimp Marketing API (saved phase segments + flow email reports)", "Gainsight fields synced into Mailchimp (Phase Status, Activation Substate, Active User Flag)", "Flow registry (data/teacher-nurture.json)"] } },
  { id: "defs",       label: "Definitions",         data: "data/definitions.json",       render: renderDefinitions,
    meta: { desc: "Reference — how every metric, stage, segment, and product is defined in this dashboard.", cadence: "Updated as needed", next: "On metric change",
      sources: ["Static reference — maintained manually, no live data pull"] } },
];
// inquirED brand palette: green anchor, dark-purple data-viz accent (HIH), medium-purple secondary, pink accent
const IJ = "#144745", IJ_FADE = "rgba(20,71,69,0.30)", ROSE = "#F99792", PLUM = "#5B5A9E", AMBER = "#1C2660", GREY = "rgba(120,130,128,0.5)";
const PRODUCTS = [["all","All products"],["ij","Inquiry Journeys"],["inkwell","Inkwell (ELA)"],["wh","World History"],["gf8","Great First 8"]];
let DATA = null, PRODUCT = "all";
const charts = [];

const fmtN = (n) => n == null ? "—" : Number(n).toLocaleString("en-US");
const escapeHtml = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt$ = (n) => n == null ? "—" : "$" + Math.round(n).toLocaleString("en-US");
const rate = (a, b) => (b && a != null) ? +(a / b * 100).toFixed(1) : null;
function deltaHTML(cur, prev, o = {}) {
  if (cur == null || prev == null || prev === 0) return '<span class="delta flat">—</span>';
  const p = ((cur - prev) / Math.abs(prev)) * 100, cls = Math.abs(p) < 0.5 ? "flat" : (p > 0 ? "up" : "down");
  return `<span class="delta ${cls}">${p > 0 ? "▲" : p < 0 ? "▼" : "→"} ${Math.abs(p).toFixed(0)}%${o.label ? ` <span class="sub">${o.label}</span>` : ""}</span>`;
}
const card = (l, v, d = "", cap = "") => `<div class="card"><div class="label">${l}</div><div class="value">${v}</div><div>${d}</div>${cap ? `<div class="cap">${cap}</div>` : ""}</div>`;
const note = (t) => `<p class="insight">💬 ${t}</p>`;
function mkChart(id, cfg) { const el = document.getElementById(id); if (el) charts.push(new Chart(el, cfg)); }
// ---- contact drill-down drawer (weekly) — IDs only, no PII; links to gated HubSpot records ----
function closeDrawer() { const s = document.getElementById("drawerScrim"), dr = document.getElementById("drawer"); if (s) s.classList.remove("on"); if (dr) dr.classList.remove("on"); }
function openDrawer(title, rows) {
  let sc = document.getElementById("drawerScrim");
  if (!sc) {
    sc = document.createElement("div"); sc.id = "drawerScrim"; sc.className = "scrim"; sc.onclick = closeDrawer;
    const dr = document.createElement("div"); dr.id = "drawer"; dr.className = "drawer";
    document.body.appendChild(sc); document.body.appendChild(dr);
  }
  const dr = document.getElementById("drawer");
  const body = rows.length
    ? rows.map((r) => `<a class="drow" href="https://app.hubspot.com/contacts/4451852/record/0-1/${r[0]}" target="_blank" rel="noopener">Open contact ↗<span class="dmeta">${[r[1], r[2]].filter(Boolean).join(" · ") || "—"}</span></a>`).join("")
    : '<p class="flag" style="padding:14px 18px">No records for this week.</p>';
  dr.innerHTML = `<div class="drawer-head"><strong>${title}</strong><button class="drawer-x" id="drawerX">✕</button></div>
    <div class="drawer-sub">Each row opens the record in HubSpot (access-gated). No names are stored here — segment · source shown for context.</div>
    <div class="drawer-body">${body}</div>`;
  document.getElementById("drawerX").onclick = closeDrawer;
  document.getElementById("drawerScrim").classList.add("on"); dr.classList.add("on");
}
// stage series honoring the product toggle
function ser(m, stage) { return m.map((x) => PRODUCT === "all" ? (x.funnel ? x.funnel[stage] : null) : (x.by_product && x.by_product[PRODUCT] ? x.by_product[PRODUCT][stage] : null)); }
function revSer(m) { return PRODUCT === "all" ? null : m.map((x) => x.rev_by_product ? x.rev_by_product[PRODUCT] : null); }

// ---- helpers for new monthly layout ----
const spkOpts = { plugins: { legend: { display: false } }, maintainAspectRatio: false, scales: { x: { display: false }, y: { display: false, beginAtZero: true } }, elements: { point: { radius: 0 } }, animation: false };

function funnelStage(name, count, prevCount, subLabel, cssClass, yoyCount) {
  const momD = (count != null && prevCount != null && prevCount > 0) ? Math.round((count - prevCount) / prevCount * 100) : null;
  const yoyD = (count != null && yoyCount != null && yoyCount > 0) ? Math.round((count - yoyCount) / yoyCount * 100) : null;
  const pill = (v, lbl) => v == null ? "" : `<span class="delta ${v > 0 ? "up" : v < 0 ? "down" : "flat"}">${v > 0 ? "↑" : v < 0 ? "↓" : ""}${Math.abs(v)}% ${lbl}</span>`;
  return `<div class="funnel-stage">
    <div class="funnel-box ${cssClass}">
      <div class="f-stage-name">${name}</div>
      <div class="f-count">${count != null ? fmtN(count) : "—"}</div>
      ${momD != null || yoyD != null ? `<div class="f-deltas">${pill(momD, "MoM")}${pill(yoyD, "YoY")}</div>` : ""}
    </div>
    ${subLabel ? `<div class="f-sub-label">${subLabel}</div>` : ""}
  </div>`;
}

// step-conversion bridge: sits in the strip under the stage row, spanning the centers of two stages
function funnelBridge(step, col, cur, yoyRate) {
  const pp = (cur != null && yoyRate != null) ? +(cur - yoyRate).toFixed(1) : null;
  const cls = pp == null ? "flat" : pp > 0 ? "up" : pp < 0 ? "down" : "flat";
  return `<div class="f-bridge" style="grid-column:${col} / span 2">
    <div class="f-bridge-bracket"></div>
    <div class="f-bridge-step">${step}</div>
    <div class="f-bridge-rate">${cur != null ? cur + "%" : "—"}</div>
    <div class="f-bridge-yoy ${cls}">${pp == null ? "YoY n/a" : `${pp > 0 ? "↑" : pp < 0 ? "↓" : ""}${Math.abs(pp)} pts YoY`}</div>
    ${yoyRate != null ? `<div class="f-bridge-ly">LY ${yoyRate}%</div>` : ""}
  </div>`;
}

function topPageRows(pages, valKey, valClass, valFmt) {
  if (!pages || !pages.length) return `<p class="pending-note">⚠ Data pending — skill update needed.</p>`;
  return pages.map((p) => `<div class="top-page-row">
    <span class="top-page-path">${p.path}</span>
    <span class="${valClass}">${valFmt(p[valKey])}</span>
    ${p.type ? `<span class="top-page-type">${p.type}</span>` : ""}
  </div>`).join("");
}

// ---- Overview: command center ----
// The KPI strip accepts either shape overview.json has shipped: the rich tile array
// (label/value/delta/sub/spark) or the flat block the weekly routine writes
// ({hih_pool, mql_to_sql_pct, closed_won_mtd}). Anything else degrades to no tiles
// rather than throwing and blanking the whole tab.
const KPI_FLAT_META = {
  hih_pool:       { label: "HIH Pool",        sub: "All contacts at intent tier High", fmt: fmtN },
  mql_to_sql_pct: { label: "MQL → SQL Conv.", sub: "Latest weekly run",                          fmt: (v) => v + "%" },
  closed_won_mtd: { label: "Closed Won MTD",  sub: "Month to date",                              fmt: (v) => v },
};
function normalizeKpis(k) {
  if (Array.isArray(k)) return k;
  if (!k || typeof k !== "object") return [];
  return Object.keys(k).map((key) => {
    const meta = KPI_FLAT_META[key] || {};
    const raw = k[key];
    return {
      label: meta.label || key.replace(/_/g, " "),
      value: raw == null ? "—" : (meta.fmt ? meta.fmt(raw) : raw),
      delta: "", delta_dir: "flat", sub: meta.sub || "", spark: [],
    };
  });
}

function renderOverview(d) {
  charts.forEach((c) => c.destroy()); charts.length = 0;

  const s = d.summary || {};
  const signals = (s.signals || []).map((sig) =>
    `<span class="ov-chip ${sig.dir}">${sig.dir === "up" ? "↑" : sig.dir === "down" ? "↓" : "⚠"} ${sig.label}</span>`
  ).join("");

  const kpis = normalizeKpis(d.kpis);
  const kpiHTML = kpis.map((k, i) => `
    <div class="ov-kpi">
      <div class="ov-kpi-label">${k.label}</div>
      <div class="ov-kpi-value">${k.value != null ? k.value : "—"}</div>
      ${k.delta ? `<span class="ov-kpi-delta ${k.delta_dir || "flat"}">${k.delta}</span>` : ""}
      <div class="ov-kpi-sub">${k.sub || ""}</div>
      <div class="ov-kpi-spk"><canvas id="ovSpk${i}"></canvas></div>
    </div>`).join("");

  const ws = d.weekly_signal;
  function wsCard(entry, label) {
    if (!entry) return "";
    return `<div class="ov-weekly-signal${label === "previous" ? " ov-ws-previous" : ""}">
      <div class="ov-ws-meta">
        <span class="ov-ws-badge">AI Weekly Digest Summary</span>
        <span class="ov-ws-label">Generated ${new Date(entry.updated + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })} · Data week of ${entry.week_label.replace("Week of ", "")+", "+entry.updated.slice(0,4)}</span>
      </div>
      <div class="ov-ws-narrative">${entry.narrative}</div>
    </div>`;
  }
  // Support both old flat shape and new {current, previous} shape
  const wsCurrent = ws && ws.current ? ws.current : ws;
  const wsPrevious = ws && ws.previous ? ws.previous : null;
  const weeklySignalHTML = ws ? wsCard(wsCurrent) + wsCard(wsPrevious, "previous") : "";

  document.getElementById("view").innerHTML = `
    <div class="ov-narrative">
      <div class="ov-narr-meta">
        <span class="ov-ai-badge">AI Monthly Digest Summary</span>
        <span class="ov-narr-date">Generated ${new Date((d.monthly_summary_updated || d.updated) + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })} · Data month of ${(() => { const r = new Date((d.monthly_summary_updated || d.updated) + "T12:00:00Z"); r.setUTCMonth(r.getUTCMonth() - 1); return r.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }); })()}</span>
      </div>
      <div class="ov-narr-headline">${s.headline || ""}</div>
      <div class="ov-narr-body">${s.body || ""}</div>
      <div class="ov-signals">${signals}</div>
    </div>
    ${weeklySignalHTML}
    <div class="ov-section-label">Key metrics</div>
    <div class="ov-kpi-strip">${kpiHTML}</div>
    ${pipelineGoalSection(d.pipeline_goal, { full: false })}
    <div class="ov-defs-link"><a href="#" onclick="switchToTab('defs');return false;">View metric definitions →</a></div>`;

  // sparklines
  const spkColors = [IJ, PLUM, ROSE, "#1C6854"];
  kpis.forEach((k, i) => {
    const el = document.getElementById(`ovSpk${i}`);
    if (!el || !k.spark || !k.spark.length) return;
    const color = spkColors[i] || IJ;
    charts.push(new Chart(el, {
      type: "line",
      data: {
        labels: k.spark.map((_, j) => j),
        datasets: [{ data: k.spark, borderColor: color, borderWidth: 2,
          backgroundColor: color.startsWith("#") ? color + "18" : color,
          tension: 0.4, pointRadius: 0, fill: true }]
      },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false,
        plugins: { legend: { display: false }, tooltip: { enabled: false } },
        scales: { x: { display: false }, y: { display: false, beginAtZero: false } }
      }
    }));
  });
}

// ---- section links (built by the caller after #view is rendered) ----
// They sit under the active tab in the left rail, the way the GTM hub nests a group's pages.
function clearJumpRail() { document.querySelectorAll("#tabs-btns .rail-sub").forEach((x) => x.remove()); }
function buildJumpRail(sections) {
  clearJumpRail();
  const active = document.querySelector("#tabs-btns button.active");
  if (!active || !sections || !sections.length) return;
  const rail = document.createElement("div");
  rail.className = "rail-sub";
  rail.innerHTML = sections.map((s) => `<button type="button" data-jump="${s.id}">${s.label}</button>`).join("");
  active.after(rail);
  rail.querySelectorAll("button").forEach((b) => {
    b.onclick = () => {
      const el = document.getElementById(b.dataset.jump);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      setMenu(false);
    };
  });
  const targets = sections.map((s) => document.getElementById(s.id)).filter(Boolean);
  if (targets.length && "IntersectionObserver" in window) {
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        rail.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.jump === entry.target.id));
      });
    }, { rootMargin: "-15% 0px -70% 0px" });
    targets.forEach((t) => obs.observe(t));
  }
}

// ---- digest redesign helpers (Monthly + Weekly) — tiered layout, one comparison per tile, detail in drawers ----
const RD_PROD = [["ij", "Inquiry Journeys", "#4B7774"], ["inkwell", "Inkwell (ELA)", "#63245F"], ["wh", "World History", "#467C9D"], ["gf8", "Great First 8", "#079DD9"]];
const RD_SEG = [["single_small", "Single / Small", "#B1E0BB"], ["medium", "Medium", "#4A9FD8"], ["large", "Large", "#5B5A9E"], ["enterprise", "Enterprise", "#144745"]];
const RD_WHO = [["hih", "HIH", "contacts showing high intent."], ["mql", "MQLs", "contacts who became a Marketing Qualified Lead in the week."], ["sql", "SQLs", "contacts who became Sales Qualified in the week."], ["opp", "Opps", "contacts who reached Opportunity in the week."]];
const RD_STAGES = ["Sales Qualified", "Interest", "Consideration", "Conviction", "Desire", "Validation / Approval"];
const RD_PIPES = [["new_business", "New Business"], ["account_growth", "Account Growth"], ["renewal", "Renewal"]];
const fmtK = (n) => n == null ? "—" : n >= 1e6 ? "$" + (n / 1e6).toFixed(2).replace(/\.00$/, "") + "M" : n >= 1e3 ? "$" + Math.round(n / 1e3) + "K" : "$" + Math.round(n);

// Count change in % ("↑25% YoY"); rate change in points ("↓7 pts YoY"); small-base change as raw count ("+11").
function rdPct(cur, base, lbl) {
  if (cur == null || base == null || base === 0) return `<span class="d flat">— ${lbl}</span>`;
  const p = Math.round((cur - base) / Math.abs(base) * 100);
  return `<span class="d ${p > 0 ? "up" : p < 0 ? "down" : "flat"}">${p > 0 ? "↑" : p < 0 ? "↓" : ""}${Math.abs(p)}% ${lbl}</span>`;
}
function rdPts(cur, base, lbl) {
  if (cur == null || base == null) return `<span class="d flat">— ${lbl}</span>`;
  const p = +(cur - base).toFixed(1);
  return `<span class="d ${p > 0 ? "up" : p < 0 ? "down" : "flat"}">${p > 0 ? "↑" : p < 0 ? "↓" : ""}${Math.abs(p)} pts ${lbl}</span>`;
}
function rdRaw(cur, base) {
  if (cur == null || base == null || cur === base) return "";
  const d = cur - base;
  return `<span class="chg ${d > 0 ? "up" : "down"}" title="Last week: ${base}">${d > 0 ? "↑" : "↓"}${Math.abs(d)}</span>`;
}
// vs-average for weekly tiles: "5.0× avg", "−1 vs avg", "≈ avg"
// invert = true when a rise is bad news (e.g. disqualifications)
function rdVsAvg(cur, avg, invert) {
  if (cur == null || !avg) return { html: `<span class="d flat">—</span>`, st: "watch", lbl: "—" };
  const r = cur / avg, [hi, lo] = invert ? ["down", "up"] : ["up", "down"];
  if (r >= 1.2) return { html: `<span class="d ${hi}">${r.toFixed(1)}× avg</span>`, st: invert ? "bad" : "good", lbl: r >= 2 ? "Surge" : "Up" };
  if (r <= 0.8) return { html: `<span class="d ${lo}">${r.toFixed(1)}× avg</span>`, st: invert ? "good" : "bad", lbl: "Down" };
  const diff = Math.round(cur - avg);
  return { html: `<span class="d flat">${diff === 0 ? "≈ avg" : (diff > 0 ? "+" : "−") + Math.abs(diff) + " vs avg"}</span>`, st: "watch", lbl: "Flat" };
}
const rdStatus = (st, lbl) => `<span class="rd-status ${st}">${lbl}</span>`;
const rdTier = (n, title, why, extra) => `<div class="rd-tier"><span class="n">${n}</span><h2>${title}</h2>${why ? `<span class="why">${why}</span>` : ""}${extra || ""}</div>`;
const rdCov = (t) => `<span class="rd-cov">${t}</span>`;
const rdNeeds = () => `<span class="rd-needs">Needs new pull</span>`;
const rdCtx = (label, t) => t ? `<div class="rd-context"><b>${label}</b> ${t}</div>` : "";
const rdAbout = (title, body) => body ? `<details class="rd-about"><summary>${title}</summary><div class="cap">${body}</div></details>` : "";
function rdDz(title, right, body, opts = {}) {
  return `<details class="rd-dz ${opts.cls || ""}"${opts.open ? " open" : ""}${opts.id ? ` id="${opts.id}"` : ""}>
    <summary>${opts.tag ? `<span class="rd-tag">${opts.tag}</span>` : ""}<span class="dt">${title}${opts.src ? ` <span class="rd-src">${opts.src}</span>` : ""}</span><span class="ds">${right || ""}</span></summary>
    <div class="dbody">${body}</div></details>`;
}
function rdBars(rows, fmt) {
  const mx = Math.max(1, ...rows.map((r) => r[1] || 0));
  return `<div class="rd-bars">${rows.map((r) => `<div class="rd-bar"><span>${r[2] ? `<span class="dot" style="background:${r[2]}"></span>` : ""}${r[0]}</span><span class="t"><i style="width:${((r[1] || 0) / mx * 100).toFixed(1)}%${r[2] ? `;background:${r[2]}` : ""}"></i></span><span class="n">${fmt ? fmt(r[1]) : fmtN(r[1])}${r.length > 3 ? rdRaw(r[1], r[3]) : ""}</span></div>`).join("")}</div>`;
}
function rdTouchBar(v, rows) {
  const mx = Math.max(1, ...rows.map((r) => Math.max(r.first || 0, r.last || 0)));
  return `<span class="rd-touch"><i style="width:${((v || 0) / mx * 100).toFixed(1)}%"></i></span><b>${fmtN(v)}</b>`;
}
function rdRead(read) {
  if (!read || !(read.up || read.down || read.watch)) return "";
  return `<div class="rd-read">${[["up", "Up"], ["down", "Down"], ["watch", "Watch"]].map(([k, l]) => read[k] ? `<div><div class="k ${k}">${l}</div><p>${read[k]}</p></div>` : "").join("")}</div>`;
}
function rdKpi(o) {
  return `<div class="rd-kpi${o.hero ? " hero" : ""}">${o.st ? rdStatus(o.st, o.stLbl) : ""}
    <div class="lab">${o.label}</div><div class="val">${o.value}</div>
    ${o.bar != null ? `<div class="rd-meter"><i style="width:${Math.min(100, o.bar)}%"></i></div>` : ""}
    <div>${o.delta || ""} ${o.cmp ? `<span class="cmp">${o.cmp}</span>` : ""}</div>
    ${o.yoy ? `<div class="rd-yoy">${o.yoy}</div>` : ""}
    ${o.spark ? `<div class="rd-spk"><canvas id="${o.spark}"></canvas></div>` : ""}
    ${o.cap ? `<div class="cap">${o.cap}</div>` : ""}</div>`;
}
function rdMini(label, value, deltas, cap, spark, valStyle) {
  return `<div class="rd-mini"><div class="lab">${label}</div><div class="v"${valStyle ? ` style="${valStyle}"` : ""}>${value}</div><div>${deltas || ""}</div>${spark ? `<div class="rd-spk"><canvas id="${spark}"></canvas></div>` : ""}${cap ? `<div class="cap">${cap}</div>` : ""}</div>`;
}
function rdSpark(id, data, color) {
  mkChart(id, { type: "line", data: { labels: data.map((_, i) => i), datasets: [{ data, borderColor: color || IJ, borderWidth: 1.8, backgroundColor: "rgba(20,71,69,0.08)", fill: true, tension: 0.35, spanGaps: true, pointRadius: data.map((_, i) => i === data.length - 1 ? 2.5 : 0), pointBackgroundColor: color || IJ }] }, options: spkOpts });
}
// Point value labels for line charts — opt in per chart via options.plugins.rdLabels.on
if (window.Chart) Chart.register({ id: "rdLabels", afterDatasetsDraw(c, a, o) {
  if (!o || !o.on) return;
  const x = c.ctx; x.save(); x.font = "900 11px Lato, sans-serif"; x.textAlign = "center";
  c.data.datasets.forEach((ds, di) => { if (ds.rdNoLabel) return; c.getDatasetMeta(di).data.forEach((p, i) => {
    const v = ds.data[i]; if (v == null) return;
    x.fillStyle = (o.hi || []).includes(i) ? IJ : "#757575"; x.fillText(o.fmt ? o.fmt(v) : v, p.x, p.y - 9);
  }); });
  x.restore();
} });
// Benchmark bands with inline labels (MQL→SQL trend)
const rdBandLabels = { id: "rdBands", afterDatasetsDraw(c, a, o) {
  if (!o || !o.bands) return;
  const x = c.ctx, ar = c.chartArea; x.save(); x.font = "700 10px Lato, sans-serif"; x.fillStyle = "#757575"; x.textAlign = "left";
  o.bands.forEach(([v, t]) => x.fillText(t, ar.left + 6, c.scales.y.getPixelForValue(v) - 5)); x.restore();
} };
if (window.Chart) Chart.register(rdBandLabels);
const rdBand = (n, v) => ({ data: Array(n).fill(v), borderColor: "#aaa", borderDash: [5, 4], borderWidth: 1.2, pointRadius: 0, rdNoLabel: true });

// Brand lift block: branded search number + weekly/monthly chart, YouTube/Instagram as placeholders
function rdBrandBlock(bl, deltaLabel, chartId) {
  if (!bl) return "";
  const s = bl.series || [], last = s[s.length - 1] || {}, prev = s[s.length - 2] || {};
  const collecting = bl.status === "collecting" || !s.length;
  const cmp = bl.comparable && bl.comparable.channels ? bl.comparable.channels.branded : null;
  const clk = (e) => e && e.branded ? e.branded.clicks : null;
  const delta = collecting ? `<span class="d flat">Collecting</span>`
    : cmp ? `${rdPct(cmp.current, cmp.previous, deltaLabel)} <span class="cmp">same ${bl.comparable.days} settled days</span>`
    : rdPct(clk(last), clk(prev), deltaLabel);
  const cap = collecting ? "Organic clicks on branded queries · inquired.com"
    : `${fmtN(last.branded && last.branded.impressions)} impressions${last.provisional ? ` · provisional, ${last.settled_days} of 7 days final` : ""}`;
  const ph = (t) => `<div class="rd-ph"><div class="lab">${t}</div><div class="phv">Placeholder</div><div class="cap">Not in the Search Analytics API. Wiring TBD.</div></div>`;
  return `<div class="rd-g3b">
      ${rdKpi({ label: "Branded search clicks", value: collecting ? "—" : fmtN(clk(last)), delta, cap })}
      ${ph("YouTube in Google Search")}${ph("Instagram in Google Search")}
    </div>
    ${s.length >= 2 ? `<div class="rd-card" style="margin-top:12px"><div class="eyebrow">Branded search clicks by ${deltaLabel === "WoW" ? "week" : "month"}</div><div class="chartbox sm"><canvas id="${chartId}"></canvas></div>${last.provisional ? `<p class="cap">The ${last.label} point is provisional and revises upward on the next run.</p>` : ""}</div>` : ""}
    ${rdAbout("About this data", bl.note)}`;
}
function rdBrandChart(bl, chartId) {
  const s = (bl && bl.series) || [];
  if (s.length < 2) return;
  mkChart(chartId, { type: "line", data: { labels: s.map((x) => x.label), datasets: [{ data: s.map((x) => x.branded ? x.branded.clicks : null), borderColor: IJ, backgroundColor: "rgba(20,71,69,0.08)", fill: true, tension: 0.3, borderWidth: 2.5, pointRadius: s.map((x) => x.provisional ? 5 : 3), pointBackgroundColor: s.map((x) => x.provisional ? "#fff" : IJ), pointBorderColor: IJ, pointBorderWidth: 2, spanGaps: true }] },
    options: { maintainAspectRatio: false, layout: { padding: { top: 16 } }, plugins: { legend: { display: false }, rdLabels: { on: true, hi: [s.length - 1] } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { maxTicksLimit: 5 } } } } });
}

// Latest content_engagement snapshot in the weekly history (it isn't written every week)
function rdLatestCE(w) { for (let i = w.length - 1; i >= 0; i--) if (w[i].content_engagement) return w[i].content_engagement; return null; }
const rdPieceType = (t) => /-DL:/.test(t) ? "Download" : /-WEB:/.test(t) ? "Webinar" : /Demo|Contact/i.test(t) ? "Hand-raise" : "Form";
const rdPieceProd = (t) => /^(IJ|SS)/.test(t) ? "Inquiry Journeys" : /^ELA/.test(t) ? "Inkwell" : /^(GF8|ECE)/.test(t) ? "Great First 8" : /^WH/.test(t) ? "World History" : "—";

function renderMonthly(d) {
  charts.forEach((c) => c.destroy()); charts.length = 0;
  const m = d.months, last = m[m.length - 1], prev = m[m.length - 2] || {};
  const labels = m.map((x) => x.label), short = labels.map((l) => l.replace(" 20", "’"));
  const hih = ser(m, "hih"), mql = ser(m, "mql"), sql = ser(m, "sql");
  const conv = m.map((x, i) => rate(sql[i], mql[i]));

  const fu = (mo, s) => mo && mo.funnel ? mo.funnel[s] : null;
  const fp = (mo, s) => PRODUCT === "all" ? fu(mo, s) : (mo && mo.by_product && mo.by_product[PRODUCT] ? mo.by_product[PRODUCT][s] : null);
  const rv = (mo, k) => mo && mo.revenue ? mo.revenue[k] : null;

  const q = last.quality || {}, utm = q.utm_completeness_pct, utmPrev = (prev.quality || {}).utm_completeness_pct;
  const wv = last.web || {}, wt = d.web_trend || null, yoy = wv.yoy || {};
  const pLabel = PRODUCTS.find((p) => p[0] === PRODUCT)[1];

  // prior-year same month (e.g. Aug 2026 → Aug 2025) — the one comparison on the scorecard + funnel
  const [lastMon, lastYr] = (last.label || "").split(" ");
  const ly = m.find((x) => x.label === `${lastMon} ${+lastYr - 1}`) || {};
  const lyIdx = m.indexOf(ly);

  const hihVel = fu(last, "hih"), hihPrev = fu(prev, "hih"), hihLY = fu(ly, "hih");
  const hihPool = fu(last, "hih_pool_active");
  const heroConv = rate(fu(last, "sql"), fu(last, "mql")), lyConv = rate(fu(ly, "sql"), fu(ly, "mql"));

  const sessions = wv.sessions, sessionsPrev = (prev.web || {}).sessions;
  const lead = fu(last, "lead"), leadPrev = fu(prev, "lead");
  const sqlToOpp = rate(fu(last, "opp"), fu(last, "sql"));
  const sessionsLY = yoy.sessions != null ? yoy.sessions : (ly.web || {}).sessions;
  const stepConv = {
    lead: [rate(lead, sessions), rate(fu(ly, "lead"), sessionsLY)],
    mql:  [rate(fu(last, "mql"), lead), rate(fu(ly, "mql"), fu(ly, "lead"))],
    sql:  [heroConv, lyConv],
    opp:  [sqlToOpp, rate(fu(ly, "opp"), fu(ly, "sql"))],
  };

  // scorecard
  const pg = d.pipeline_goal || null, pgAct = pg ? pgTotal(pg.actual) : null, pgPct = pg && pg.goal && pg.goal.generated ? pgAct / pg.goal.generated * 100 : null;
  const won = rv(last, "total_won"), wonLY = rv(ly, "total_won");
  const convPts = heroConv != null && lyConv != null ? heroConv - lyConv : null;
  const sqlYoY = fu(ly, "sql") ? (fu(last, "sql") - fu(ly, "sql")) / fu(ly, "sql") * 100 : null;
  const st = (v, goodAt, badAt) => v == null ? ["watch", "—"] : v >= goodAt ? ["good", "Up"] : v <= badAt ? ["bad", "Down"] : ["watch", "Flat"];
  const [convSt, convLbl] = st(convPts, 2, -2), [sqlSt, sqlLbl] = st(sqlYoY, 5, -5);
  const wonSt = wonLY ? (won >= wonLY ? ["good", "Ahead"] : ["bad", "Behind"]) : ["watch", "—"];

  // leading indicators (product-scoped)
  const pr = (mo) => rate(fp(mo, "sql"), fp(mo, "mql"));
  const bp = last.by_product || {};

  document.getElementById("view").innerHTML = `
    <div class="rd">
    ${rdTier(1, "The read", "Written by the digest skill each run")}
    ${rdRead(last.read) || `<p class="cap">No summary for ${last.label} yet. The digest skill writes it on the next run.</p>`}
    <div class="rd-grid g4" style="margin-top:12px">
      ${rdKpi({ label: "MQL → SQL", value: heroConv != null ? heroConv + "%" : "—", st: convSt, stLbl: convLbl, delta: rdPts(heroConv, lyConv, "YoY"), cmp: lyConv != null ? `vs ${lyConv}%` : "", spark: "rdSpkConv" })}
      ${rdKpi({ label: "SQLs", value: fmtN(fu(last, "sql")), st: sqlSt, stLbl: sqlLbl, delta: rdPct(fu(last, "sql"), fu(ly, "sql"), "YoY"), cmp: `vs ${fmtN(fu(ly, "sql"))}`, spark: "rdSpkSql" })}
      ${pg ? rdKpi({ label: `Pipeline · ${pg.school_year}`, value: fmtK(pgAct), st: pgPct >= 50 ? "good" : "watch", stLbl: pgPct >= 50 ? "On track" : "Watch", bar: pgPct, cap: `${pgPct.toFixed(1)}% of ${fmtK(pg.goal.generated)} generated goal` }) : ""}
      ${rdKpi({ label: "Closed-won", value: fmtK(won), st: wonSt[0], stLbl: wonSt[1], delta: rdPct(won, wonLY, "YoY"), cmp: `vs ${fmtK(wonLY)}`, spark: "rdSpkWon" })}
    </div>

    <div id="sec-hih">${rdTier(1, "High-intent (HIH)", "North-star signal · spans all funnel stages")}</div>
    <div class="rd-grid g4">
      ${rdKpi({ label: "New this month", value: fmtN(hihVel), hero: true, delta: hihPrev != null ? `<span class="d ${hihVel >= hihPrev ? "up" : "down"}">${hihVel >= hihPrev ? "↑" : "↓"}${Math.abs(hihVel - hihPrev)} MoM</span>` : "", cmp: `vs ${fmtN(hihPrev)} in ${(prev.label || "").split(" ")[0]}` })}
      ${rdKpi({ label: `vs ${ly.label || "last year"}`, value: hihLY ? (hihVel / hihLY).toFixed(1) + "×" : "—", delta: hihLY != null ? `<span class="d ${hihVel >= hihLY ? "up" : "down"}">${hihVel >= hihLY ? "↑" : "↓"}${Math.abs(hihVel - hihLY)} YoY</span>` : "", cmp: `vs ${fmtN(hihLY)} in ${ly.label || "—"}` })}
      ${rdKpi({ label: "Active pool (90 days)", value: hihPool != null ? fmtN(hihPool) : "—", cap: hihPool != null ? "High-intent or HIH-form contacts who converted in the last 90 days" : "Not populated this run. Fills in when the digest skill writes the 90-day pool." })}
      <div class="rd-card"><div class="eyebrow" style="margin-bottom:8px">By product <span class="lc">· tagged only</span></div>${rdBars(RD_PROD.map(([k, l, c]) => [l, bp[k] ? bp[k].hih : null, c]))}</div>
    </div>
    <div class="rd-card" style="margin-top:12px">
      <div class="rd-row"><div class="eyebrow">HIH new contacts by month · last ${m.length} months</div><a class="hih-hs-link" style="margin:0" href="https://app.hubspot.com/contacts/4451852/objectLists/10586/filters" target="_blank" rel="noopener">View HIH list in HubSpot ↗</a></div>
      <div class="chartbox" style="height:220px"><canvas id="rdHih"></canvas></div>
      ${rdAbout("What is HIH?", "A signal layer that spans all funnel stages. A contact becomes HIH when they engage with high-intent content (ROI calculator, curriculum guide, demo request, whitepaper) regardless of lifecycle stage. It isn't a sequential gate, so there's no HIH→MQL conversion rate. Read it alongside the funnel.")}
    </div>

    <div id="sec-funnel">${rdTier(2, "Funnel", `Monthly new contacts per stage · YoY vs ${ly.label || "prior year"}`)}</div>
    <div class="funnel-panel">
      <div class="funnel-scroll"><div class="funnel-grid">
        ${funnelStage("Prospect", sessions, sessionsPrev, "web sessions", "f-prospect", sessionsLY)}
        ${funnelStage("Lead", lead, leadPrev, "new this month", "f-prospect", fu(ly, "lead"))}
        ${funnelStage("MQL", fu(last, "mql"), fu(prev, "mql"), "mktg qualified", "f-mql", fu(ly, "mql"))}
        ${funnelStage("SQL", fu(last, "sql"), fu(prev, "sql"), "sales qualified", "f-sql", fu(ly, "sql"))}
        ${funnelStage("Opp", fu(last, "opp"), fu(prev, "opp"), "open opportunity", "f-opp", fu(ly, "opp"))}
        <div class="f-strip-bg"></div>
        <div class="f-strip-label">Step<br>conversion</div>
        ${funnelBridge("Session → Lead", 2, ...stepConv.lead)}
        ${funnelBridge("Lead → MQL", 4, ...stepConv.mql)}
        ${funnelBridge("MQL → SQL", 6, ...stepConv.sql)}
        ${funnelBridge("SQL → Opp", 8, ...stepConv.opp)}
      </div></div>
      ${lead == null ? `<p class="data-empty">Lead count not yet populated. Run the monthly digest skill.</p>` : ""}
    </div>

    <div id="sec-leading">${rdTier(2, "Leading indicators by product", "", rdCov("Product-tagged only · won't sum to totals"))}</div>
    <div class="rd-card">
      <div class="rd-row">
        <div class="toolbar" style="margin:0">${PRODUCTS.map((p) => `<button class="chip ${p[0] === PRODUCT ? "on" : ""}" data-p="${p[0]}">${p[1]}</button>`).join("")}</div>
        <span class="cap" style="margin:0">${PRODUCT === "all" ? "Chips filter this section only" : `Filtered to <strong>${pLabel}</strong> · partial coverage`}</span>
      </div>
      <div class="rd-grid g5">
        ${rdMini("HIH new", fmtN(fp(last, "hih")), `${rdPct(fp(last, "hih"), fp(prev, "hih"), "MoM")} ${rdPct(fp(last, "hih"), fp(ly, "hih"), "YoY")}`, "", "rdSpkHih")}
        ${rdMini("MQLs", fmtN(fp(last, "mql")), `${rdPct(fp(last, "mql"), fp(prev, "mql"), "MoM")} ${rdPct(fp(last, "mql"), fp(ly, "mql"), "YoY")}`, "", "rdSpkMql")}
        ${rdMini("SQLs", fmtN(fp(last, "sql")), `${rdPct(fp(last, "sql"), fp(prev, "sql"), "MoM")} ${rdPct(fp(last, "sql"), fp(ly, "sql"), "YoY")}`, "", "rdSpkSql2")}
        ${rdMini("MQL → SQL", pr(last) != null ? pr(last) + "%" : "—", `${rdPts(pr(last), pr(prev), "MoM")} ${rdPts(pr(last), pr(ly), "YoY")}`, "B2B benchmark 13–22%", "rdSpkConv2")}
        ${rdMini("UTM attribution", utm != null ? utm + "%" : "—", rdPts(utm, utmPrev, "MoM"), `% of MQLs with a UTM · excl. offline, organic, AI · target 30%`, "", utm != null && utm < 30 ? "color:var(--down)" : "")}
      </div>
      <div class="rd-sub">
        <div class="rd-row"><div class="eyebrow">MQL → SQL conversion · ${m.length}-month trend</div></div>
        <div class="chartbox" style="height:230px"><canvas id="rdConv"></canvas></div>
        ${rdCtx("Context", funnelNarrative(d, last, pr(last), pr(prev)))}
      </div>
      <div class="rd-grid g2 rd-sub">
        <div><div class="eyebrow" style="margin-bottom:6px">HIH by source · ${last.label}</div>${rdBars((last.hih_by_source || []).map((s) => [s[0], s[1]]))}</div>
        <div><div class="eyebrow" style="margin-bottom:6px">By product · ${last.label}</div>${hihByProductTable(last)}</div>
      </div>
    </div>

    <div class="rd-group g-out" id="sec-lagging">
      <div class="rd-ghead"><span class="n">3</span><h2>Pipeline &amp; revenue</h2><span class="why">Lagging sales outcome · RevOps owns the official view</span></div>
      <div class="rd-banner">Under construction: the numbers in this section haven't been validated. QA and RevOps alignment are in progress, so treat them as directional until reconciled.</div>
      ${pg ? rdDz(`Pipeline vs ${pg.school_year} goal`, `<b>${fmtK(pgAct)}</b> of ${fmtK(pg.goal.generated)} generated · <b>${fmtK(pg.actual.won)}</b> of ${fmtK(pg.goal.closed_won)} won`,
        pipelineGoalSection(pg, { full: true, bare: true }) + rdAbout("How this goal is measured", pg.note), { open: true }) : ""}
      ${rdDz(`Closed-won · ${last.label}`, `<b>${fmt$(won)}</b> · ${rdPct(won, wonLY, "YoY")} · ${fmtN(rv(last, "wins"))} deals`, `
        <div class="rd-grid g4">
          ${rdMini("Closed-won", fmt$(won), `${rdPct(won, rv(prev, "total_won"), "MoM")} ${rdPct(won, wonLY, "YoY")}`, "total dollars won (non-test / non-RFP)")}
          ${rdMini("New business", fmt$(rv(last, "nb_won")), rdPct(rv(last, "nb_won"), rv(prev, "nb_won"), "MoM"), "new + pilot + pilot-expansion deals")}
          ${rdMini("Deals won", fmtN(rv(last, "wins")), `${rdPct(rv(last, "wins"), rv(prev, "wins"), "MoM")} ${rdPct(rv(last, "wins"), rv(ly, "wins"), "YoY")}`, "incl. $0 pilots")}
          ${rv(last, "win_rate_count_pct") != null ? rdMini("Win rate (count)", rv(last, "win_rate_count_pct") + "%", "", "monthly close-date basis · RevOps owns the official rate") : ""}
        </div>
        <div class="rd-sub"><div class="eyebrow">Closed-won by month · District + School</div><div class="chartbox"><canvas id="cRev"></canvas></div>${rdCtx("Context", laggingNarrative(last))}</div>
        ${last.deals ? dealDrill(last) : ""}
        ${last.rev_by_product ? rdAbout("Closed-won by product", `<table class="bd"><tbody>${RD_PROD.map(([k, l]) => `<tr><td>${l}</td><td>${fmt$(last.rev_by_product[k])}</td></tr>`).join("")}</tbody></table>${last.rev_by_product.note || ""}`) : ""}`, { open: true })}
    </div>

    <div class="rd-group g-ch">
      <div class="rd-ghead"><span class="n">3</span><h2>Channels</h2><span class="why">Top of funnel · each drawer shows its headline so you can skim it closed</span></div>
      ${wv.channels ? rdDz("Web acquisition", `<b>${fmtN(wv.sessions)}</b> sessions · ${rdPct(wv.sessions, yoy.sessions, "YoY")}`, `
        <div class="rd-grid g4" id="sec-web">
          ${rdMini("Sessions", fmtN(wv.sessions), `${rdPct(wv.sessions, sessionsPrev, "MoM")} ${rdPct(wv.sessions, yoy.sessions, "YoY")}`, yoy.sessions ? `vs ${fmtN(yoy.sessions)} same month last year` : "")}
          ${rdMini("Users", fmtN(wv.users), `${rdPct(wv.users, (prev.web || {}).users, "MoM")} ${rdPct(wv.users, yoy.users, "YoY")}`, yoy.users ? `vs ${fmtN(yoy.users)} last year` : "")}
          ${rdMini("Page views", fmtN(wv.views), `${rdPct(wv.views, (prev.web || {}).views, "MoM")} ${rdPct(wv.views, yoy.views, "YoY")}`, yoy.views ? `vs ${fmtN(yoy.views)} last year` : "")}
          ${wv.engaged_pct != null ? rdMini("Engagement rate", wv.engaged_pct + "%", "", "GA4 engaged sessions / sessions") : ""}
        </div>
        ${wt ? `<div class="rd-sub"><div class="eyebrow">Sessions by month · this year vs last year</div><div class="chartbox sm"><canvas id="rdWebTrend"></canvas></div></div>` : ""}
        <div class="rd-grid g2 rd-sub">
          <div><div class="eyebrow" style="margin-bottom:6px">Channel mix · sessions</div>${rdBars(wv.channels.slice().sort((a, b) => b[1] - a[1]).map((c) => [c[0], c[1]]))}${rdAbout("About channel grouping", d.web_note || "GA4's default channel grouping, independent of HubSpot lead-source UTMs.")}</div>
          <div><div class="eyebrow" style="margin-bottom:6px">Web conversions · GA4 key events</div>${wv.conversions ? rdBars(wv.conversions.map((c) => [c[0], c[1]])) : ""}<p class="cap">Macro web conversions sit upstream of HIH. A visitor downloads a resource or signs up here; if high-intent, they become an HIH lead.</p></div>
        </div>
        <div class="rd-sub"><div class="eyebrow" style="margin-bottom:6px">Top conversion pages <span class="source-badge ga4">GA4 API</span></div>
          ${wv.top_conversion_pages ? topPageRows(wv.top_conversion_pages, "completions", "top-page-conv", (v) => `${fmtN(v)} completions`) : `<p class="data-empty">Data pending. Populated by the monthly digest run (GA4 API; credentials in the routine env).</p>`}</div>`,
        { open: true, tag: "Web", cls: "ch-web", src: "GA4" }) : ""}
      ${rdDz("Organic search", (() => { const t = d.seo_topics || []; return `<b>${t.reduce((a, x) => a + (x.top10 || 0), 0)} of ${t.reduce((a, x) => a + (x.tracked || 0), 0)}</b> tracked keywords in the top 10`; })(), `
        <div class="rd-grid g2" id="sec-seo">
          <div><div class="eyebrow" style="margin-bottom:6px">Keyword rankings by topic</div>${seoSection(d)}</div>
          <div><div class="eyebrow" style="margin-bottom:6px">Top organic entry pages · ${last.label}</div>${last.seo_top_pages ? topPageRows(last.seo_top_pages, "visits", "top-page-traffic", (v) => `~${fmtN(v)} visits`) : `<p class="data-empty">Data pending. Populated by the monthly digest run (Semrush API).</p>`}</div>
        </div>
        ${rdCtx("Context", seoNarrative(d))}
        ${rdAbout("How these keywords are chosen", "The full set of keywords in our Semrush Position Tracking project, not a hand-picked list. Keywords are auto-grouped into topics by matching the keyword text (ela/reading → ELA, social studies → Social Studies, pre-k/preschool → ECE, product/brand names → Brand). Position is the current Google rank; “—” means tracked but not ranking. Volume is estimated US monthly searches. To add or remove keywords, edit the Semrush project. MoM starts once there's a prior month to compare.")}`,
        { open: true, tag: "SEO", cls: "ch-seo", src: "Semrush" })}
      ${rdDz("AI &amp; answer engines", last.ai_visibility ? `Visibility score <b>${last.ai_visibility.score}</b> ${last.ai_visibility.label} · ${fmtN(last.ai_visibility.citations)} citations` : `<span id="aeo-dz-head">Data pending</span>`, `
        <div class="${last.keyword_gap ? "rd-grid g2" : ""}" id="sec-aeo">
          <div><div class="eyebrow" style="margin-bottom:6px">AI visibility</div><div id="aeo-sum-box">${last.ai_visibility ? aiVisSection(last) : '<p class="data-empty">Loading AEO numbers…</p>'}</div></div>
          ${last.keyword_gap ? `<div><div class="eyebrow" style="margin-bottom:6px">Keyword gap · ELA &amp; SS only</div>${kwGapSection(last)}</div>` : ""}
        </div>
        <div id="aeo-audit-box" class="rd-sub"><p class="data-empty">Loading site AEO audit…</p></div>`,
        { open: true, tag: "AEO", cls: "ch-aeo", src: "HubSpot AEO" })}
    </div>

    <div id="sec-detail">${rdTier(4, "Reference", "")}</div>
    ${rdDz("Monthly detail · all products", `trailing ${m.length} months`, `<div class="tscroll"><table><thead><tr><th>Month</th><th>HIH</th><th>MQL</th><th>SQL</th><th>MQL→SQL</th><th>Wins</th><th>Closed-won</th></tr></thead><tbody>
      ${m.map((x) => `<tr><td>${x.label}</td><td>${fmtN(fu(x, "hih"))}</td><td>${fmtN(fu(x, "mql"))}</td><td>${fmtN(fu(x, "sql"))}</td><td>${rate(fu(x, "sql"), fu(x, "mql")) != null ? rate(fu(x, "sql"), fu(x, "mql")) + "%" : "—"}</td><td>${fmtN(rv(x, "wins"))}</td><td>${fmt$(rv(x, "total_won"))}</td></tr>`).join("")}
      </tbody></table></div>`)}
    ${d.notes ? rdDz("Data notes &amp; methodology", "backfill, product splits, corrections", `<p class="cap">${d.notes}</p>`) : ""}
    </div>`;

  document.querySelectorAll(".chip[data-p]").forEach((b) => b.onclick = () => { PRODUCT = b.dataset.p; renderMonthly(DATA); });

  loadAeoAudit();
  if (!last.ai_visibility) loadAeoSummary();
  buildJumpRail([
    { id: "sec-hih", label: "HIH" },
    { id: "sec-funnel", label: "Funnel" },
    { id: "sec-leading", label: "Leading ind." },
    { id: "sec-lagging", label: "Pipeline" },
    { id: "sec-web", label: "Web" },
    { id: "sec-seo", label: "SEO" },
    { id: "sec-aeo", label: "AEO" },
    { id: "sec-detail", label: "Detail" },
  ]);

  const grid = { color: "rgba(20,71,69,0.08)" };
  rdSpark("rdSpkConv", conv, IJ); rdSpark("rdSpkSql", sql, PLUM); rdSpark("rdSpkWon", m.map((x) => rv(x, "total_won")), IJ);
  rdSpark("rdSpkHih", ser(m, "hih"), AMBER); rdSpark("rdSpkMql", ser(m, "mql"), IJ); rdSpark("rdSpkSql2", ser(m, "sql"), PLUM);
  rdSpark("rdSpkConv2", m.map((x) => pr(x)), "#1a7f5a");

  // HIH monthly trend — every point labeled; prior-year month + latest month emphasized
  const hl = [lyIdx, m.length - 1].filter((i) => i >= 0);
  mkChart("rdHih", { type: "line", data: { labels: short, datasets: [{ data: hih, borderColor: IJ, backgroundColor: "rgba(20,71,69,0.08)", fill: true, tension: 0.3, borderWidth: 2.5, spanGaps: true,
      pointRadius: hih.map((_, i) => hl.includes(i) ? 6 : 3.5), pointBackgroundColor: hih.map((_, i) => hl.includes(i) ? IJ : "#fff"), pointBorderColor: IJ, pointBorderWidth: 2 }] },
    options: { maintainAspectRatio: false, layout: { padding: { top: 18 } }, plugins: { legend: { display: false }, rdLabels: { on: true, hi: hl } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, grid, ticks: { maxTicksLimit: 5 } } } } });

  const pconv = m.map((x) => pr(x));
  mkChart("rdConv", { type: "line", data: { labels: short, datasets: [
      { data: pconv, borderColor: IJ, backgroundColor: "rgba(20,71,69,0.08)", fill: true, tension: 0.3, borderWidth: 2.5, pointRadius: 3, pointBackgroundColor: IJ, spanGaps: true },
      rdBand(m.length, 45), rdBand(m.length, 22)] },
    options: { maintainAspectRatio: false, layout: { padding: { top: 18 } }, plugins: { legend: { display: false }, rdLabels: { on: true, fmt: (v) => v + "%", hi: [m.length - 1] }, rdBands: { bands: [[45, "Top performers 45%"], [22, "B2B benchmark 22%"]] } },
      scales: { x: { grid: { display: false } }, y: { beginAtZero: true, max: 100, grid, ticks: { callback: (v) => v + "%", maxTicksLimit: 6 } } } } });

  if (wt) mkChart("rdWebTrend", { type: "line", data: { labels: wt.labels, datasets: [
      { label: "This year", data: wt.current, borderColor: PLUM, borderWidth: 2.5, tension: 0.3, pointRadius: 2.5, pointBackgroundColor: PLUM },
      { label: "Last year", data: wt.prior, borderColor: "#999", borderDash: [5, 4], borderWidth: 1.5, tension: 0.3, pointRadius: 0 }] },
    options: { maintainAspectRatio: false, plugins: { legend: { position: "bottom", labels: { boxWidth: 10 } } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, grid, ticks: { maxTicksLimit: 5 } } } } });


  mkChart("cRev", { type: "bar", data: { labels: short, datasets: [
    { label: "District", data: m.map((x) => rv(x, "district_won")), backgroundColor: IJ, stack: "r" },
    { label: "School",   data: m.map((x) => rv(x, "school_won")),   backgroundColor: "#B1E0BB", stack: "r" }
  ] }, options: { maintainAspectRatio: false, plugins: { legend: { position: "bottom", labels: { boxWidth: 10 } }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmt$(c.raw)}` } } },
    scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, beginAtZero: true, grid, ticks: { callback: (v) => fmtK(v), maxTicksLimit: 5 } } } } });
}

function hihByProductTable(last) {
  const prods = [
    { key: "ij",      label: "Inquiry Journeys", color: "#144745" },
    { key: "inkwell", label: "Inkwell (ELA)",     color: "#F99792" },
    { key: "wh",      label: "World History",     color: "#5B5A9E" },
    { key: "gf8",     label: "Great First 8",     color: "#079DD9" },
  ];
  const bp = last.by_product || {};
  const totHih = last.funnel ? last.funnel.hih : null;
  const totMql = last.funnel ? last.funnel.mql : null;
  const totSql = last.funnel ? last.funnel.sql : null;
  const totConv = rate(totSql, totMql);
  const rows = prods.map((p) => {
    const r = bp[p.key] || {};
    const conv = rate(r.sql, r.mql);
    return `<tr><td><span class="dot" style="background:${p.color}"></span>${p.label}</td><td>${r.hih != null ? fmtN(r.hih) : "—"}</td><td>${r.mql != null ? fmtN(r.mql) : "—"}</td><td>${r.sql != null ? fmtN(r.sql) : "—"}</td><td>${conv != null ? conv + "%" : "—"}</td></tr>`;
  }).join("");
  return `<table>
    <thead><tr><th>Product</th><th>New HIH</th><th>New MQL</th><th>New SQL</th><th>MQL→SQL</th></tr></thead>
    <tbody>${rows}
    <tr><td><strong>All products</strong></td><td>${fmtN(totHih)}</td><td>${fmtN(totMql)}</td><td>${fmtN(totSql)}</td><td>${totConv != null ? totConv + "%" : "—"}</td></tr>
    </tbody></table>
  <p class="cap">New contacts created &amp; tagged this month · product-tagged subset · partial coverage · sums won't match all-product totals</p>`;
}

// ---- narratives ----
function funnelNarrative(d, last, conv, prevConv) {
  if (conv == null) return "MQL→SQL conversion — not enough data this month.";
  const benchLabel = conv >= 30 ? "well above the B2B benchmark (13–22%; top performers 30–45%)"
    : conv >= 13 ? "within the B2B benchmark range (13–22%)"
    : "below the B2B benchmark range (13–22%)";
  const momClause = prevConv != null
    ? (conv >= prevConv ? ` — up from ${prevConv}% last month` : ` — down from ${prevConv}% last month`)
    : "";
  const [, moStr] = (last.period || "").split("-");
  const mo = parseInt(moStr, 10);
  const seasonNote = (mo === 5 || mo === 6)
    ? " May–June volume dips are the seasonal district-buying crunch, not a lead-gen failure."
    : "";
  const flagNote = last.funnel_note ? ` ${last.funnel_note}` : "";
  return `MQL→SQL ${conv}%${momClause} — ${benchLabel}.${seasonNote}${flagNote}`;
}
function laggingNarrative(last) {
  const deals = (last.deals || []).filter((x) => x.amount > 0);
  const total = last.revenue ? last.revenue.total_won : null;
  const base = "Revenue lags ~2 quarters in K-12 (a deal closing now was sourced last fall).";
  if (!deals.length || !total) {
    return `${base} $ pipeline + official win rate live in RevOps.`;
  }
  const top = deals.slice().sort((a, b) => b.amount - a.amount)[0];
  const share = Math.round((top.amount / total) * 100);
  const concentrationNote = share >= 40
    ? ` Don't over-read a single month.`
    : ` A broad month across ${deals.length} paid deals, not one outlier.`;
  return `${base} ${top.name} (${fmt$(top.amount)}) is ${share}% of this month's ${fmt$(total)} won.${concentrationNote} $ pipeline + official win rate live in RevOps.`;
}
function seoNarrative(d) {
  const t = (n) => (d.seo_topics || []).find((x) => x.topic === n) || {};
  const ela = t("ELA (Inkwell)"), ece = t("ECE / Pre-K (GF8)");
  return `We own Brand (avg pos 1.1) and rank core Social Studies — but ELA is ${ela.top10 || 0}/${ela.tracked || 0} in top-10 and ECE/Pre-K is ${ece.top10 || 0}/${ece.tracked || 0}. The non-brand growth products are nearly invisible — the clearest SEO opportunity. (MoM deltas start next month.)`;
}

// ---- top conversion pages (monthly MoM/YoY + weekly WoW) ----
function topPagesSection(pages, priorPages, mode) {
  if (!pages || !pages.length) return '<p class="flag">Top conversion pages — data populates on next digest run.</p>';
  const priorMap = {};
  if (priorPages) priorPages.forEach((p) => { priorMap[p.path] = p.completions; });
  const isMonthly = mode === "monthly";
  return `<table><thead><tr><th>Page</th><th>Completions</th><th>${isMonthly ? "MoM" : "WoW"}</th>${isMonthly ? "<th>YoY</th>" : ""}<th>Type</th></tr></thead><tbody>
    ${pages.map((p) => `<tr>
      <td class="page-path">${p.path}</td>
      <td><strong>${fmtN(p.completions)}</strong></td>
      <td>${deltaHTML(p.completions, isMonthly ? p.prior_mom : priorMap[p.path])}</td>
      ${isMonthly ? `<td>${deltaHTML(p.completions, p.prior_yoy, {label:"YoY"})}</td>` : ""}
      <td><span class="page-type-badge">${p.type || ""}</span></td>
    </tr>`).join("")}
  </tbody></table>`;
}

// ---- SEO topic → keyword drill ----
function seoSection(d) {
  const topics = d.seo_topics || [];
  if (!topics.length) return '<p class="flag">SEO data unavailable.</p>';
  return `<table><thead><tr><th>Topic area</th><th>Tracked</th><th>Ranked</th><th>In top 10</th><th>Avg pos</th><th>MoM</th></tr></thead><tbody>
    ${topics.map((t) => `<tr><td><strong>${t.topic}</strong></td><td>${t.tracked}</td><td>${t.ranked}</td><td>${t.top10}</td><td>${t.avg_position != null ? t.avg_position : '<span class="cap">None ranked</span>'}</td><td><span class="delta flat">baseline</span></td></tr>`).join("")}
  </tbody></table>
  ${topics.map((t) => `<details class="kwd"><summary>${t.topic} — ${t.keywords.length} keywords</summary>
    <table><thead><tr><th>Keyword</th><th>Position</th><th>Volume</th><th>MoM</th></tr></thead><tbody>
    ${t.keywords.map((k) => `<tr><td>${k.kw}</td><td>${k.pos != null ? k.pos : '<span class="cap">Not ranked</span>'}</td><td>${fmtN(k.vol)}</td><td><span class="delta flat">baseline</span></td></tr>`).join("")}
    </tbody></table></details>`).join("")}`;
}

// ---- AI visibility section ----
function aiVisSection(m) {
  const av = m.ai_visibility;
  if (!av) return '<p class="data-empty">— Data pending — the monthly digest run reads the Semrush AI Visibility PDF from Google Drive (cloud-capable)</p>';
  const llms = av.by_llm || [];
  return `<div class="ai-vis-score">
      <span class="ai-vis-num">${av.score}</span><span class="ai-vis-denom">/100</span>
      <span class="ai-vis-badge ${av.label.toLowerCase()}">${av.label}</span>
    </div>
    <div class="ai-vis-stats">
      ${[["Mentions", av.mentions, av.mentions_delta_pct], ["Citations", av.citations, av.citations_delta_pct], ["Cited pages", av.cited_pages, av.cited_pages_delta_pct]].map(([lbl, val, delta]) =>
      `<div class="ai-vis-stat"><span class="ai-vis-stat-label">${lbl}</span><span class="ai-vis-stat-val">${val}</span>${delta != null ? `<span class="delta ${delta >= 0 ? "up" : "down"}">${delta > 0 ? "+" : ""}${delta}%</span>` : ""}</div>`
    ).join("")}
    </div>
    ${llms.length ? `<div class="ai-vis-llm">
      <div class="ai-vis-llm-hdr">By AI engine</div>
      ${llms.map((l) => `<div class="ai-vis-llm-row"><span class="ai-vis-llm-name">${l.llm}</span><div class="ai-vis-bar-wrap"><div class="ai-vis-bar" style="width:${l.pct}%"></div></div><span class="ai-vis-llm-pct">${l.pct}% · ${l.count}</span></div>`).join("")}
    </div>` : ""}`;
}

// ---- site AEO audit (monthly mkt1_aeo_audit, clean-context cloud routine) ----
const AEO_STATUS = { pass: ["Pass", "var(--iq-green)"], partial: ["Partial", "#b7791f"], fail: ["Fail", "#c53030"] };
function aeoAuditSection(a) {
  const pill = (st) => { const [t, c] = AEO_STATUS[st] || [st, "var(--muted)"]; return `<span style="font-size:11px;font-weight:700;color:${c}">${t}</span>`; };
  const count = (checks, st) => checks.filter((c) => c.status === st).length;
  const pillars = (a.pillars || []).map((p) => `<div><div class="eyebrow" style="margin-bottom:4px">${escapeHtml(p.name)}</div><p class="cap" style="margin:0">${count(p.checks, "pass")} pass · ${count(p.checks, "partial")} partial · ${count(p.checks, "fail")} fail</p></div>`).join("");
  const rows = (a.pillars || []).flatMap((p) => p.checks.map((c) => `<tr><td>${escapeHtml(p.name)}</td><td>${escapeHtml(c.check)}</td><td>${pill(c.status)}</td><td>${escapeHtml(c.note || "")}</td></tr>`)).join("");
  const f = a.fixes || {};
  const list = (items) => (items || []).map((x) => `<li>${escapeHtml(x)}</li>`).join("");
  return `<div class="eyebrow" style="margin-bottom:6px">Site AEO audit · ${escapeHtml(a.updated || "")} <span class="source-badge">${/aeo_site_check/.test(a.source || "") ? "Direct site check" : "MKT1 AEO audit"}</span> ${aeoStale("Audit", a.updated, 40, 60)}</div>
    <div class="rd-grid g3">${pillars}</div>
    ${(f.p0 || []).length ? `<div class="rd-sub"><div class="eyebrow" style="margin-bottom:4px">Fix first (P0)</div><ul class="cap" style="margin:0;padding-left:18px">${list(f.p0)}</ul></div>` : `<p class="cap">No P0 fixes this run.</p>`}
    ${rdDz("All checks and fixes", `${(f.p1 || []).length} P1 · ${(f.p2 || []).length} P2 fixes`, `<div class="tscroll"><table><thead><tr><th>Pillar</th><th>Check</th><th>Status</th><th>Notes</th></tr></thead><tbody>${rows}</tbody></table></div>
      ${(f.p1 || []).length ? `<div class="eyebrow" style="margin:10px 0 4px">P1</div><ul class="cap" style="padding-left:18px">${list(f.p1)}</ul>` : ""}
      ${(f.p2 || []).length ? `<div class="eyebrow" style="margin:10px 0 4px">P2</div><ul class="cap" style="padding-left:18px">${list(f.p2)}</ul>` : ""}`)}
    ${rdAbout("About this audit", `${/aeo_site_check/.test(a.source || "") ? `Monthly direct check of ${escapeHtml(a.site || "inquired.com")}: a script fetches a fixed set of public pages (the homepage, product pages and posts) and tests what an AI crawler can reach, read and cite. No model is involved, so a check that cannot run says so instead of guessing.` : `Monthly run of the MKT1 AEO audit on ${escapeHtml(a.site || "inquired.com")}, from a clean context (no memory or internal docs).`} Source: ${escapeHtml(a.source || "monthly AEO routine")}. Visibility numbers (are we named) are on the AEO tab.`)}`;
}
function loadAeoAudit() {
  const box = document.getElementById("aeo-audit-box");
  if (!box) return;
  fetch("data/aeo-audit.json", { cache: "no-store" })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((a) => { box.innerHTML = aeoAuditSection(a); })
    .catch(() => { box.innerHTML = '<p class="data-empty">Site AEO audit pending. The monthly cloud routine runs on the 8th (next: Tue Dec 8, 2026, 8:15 a.m. ET).</p>'; });
}

// ---- AEO tab (Search > AEO): visibility numbers from aeo-coach, site audit from the monthly routine ----
function aeoAge(iso) { const d = Math.floor((Date.now() - new Date(iso + "T12:00:00").getTime()) / 864e5); return Number.isFinite(d) ? d : null; }
function aeoStale(label, iso, amber, red) {
  const d = aeoAge(iso); if (d == null) return "";
  const c = d > red ? "#c53030" : d > amber ? "#b7791f" : "var(--iq-green)";
  return `<span class="source-badge" style="color:${c}">${label} updated ${d} day${d === 1 ? "" : "s"} ago${d > amber ? " · overdue" : ""}</span>`;
}
// Monthly tab: summary of the AEO tab's numbers when the Semrush AI visibility data is not there.
function loadAeoSummary() {
  const box = document.getElementById("aeo-sum-box"), head = document.getElementById("aeo-dz-head");
  fetch("data/aeo-visibility.json", { cache: "no-store" })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((d) => {
      const pc = (x) => x == null ? "—" : (x * 100).toFixed(1) + "%", ink = d.product.Inkwell;
      if (head) head.innerHTML = `Inkwell named <b>${pc(ink.named_rate)}</b> · cited <b>${pc(ink.cited_rate)}</b> ${aeoStale("Numbers", d.updated, 40, 60)}`;
      if (box) box.innerHTML = `<div class="ai-vis-stats">${[["Inkwell named", pc(ink.named_rate)], ["Inkwell cited", pc(ink.cited_rate)], ["Awareness named", pc(d.phase.Awareness.named_rate)]].map(([l, v]) => `<div class="ai-vis-stat"><span class="ai-vis-stat-label">${l}</span><span class="ai-vis-stat-val">${v}</span></div>`).join("")}</div>
        <p class="cap">${escapeHtml(d.window.start)} to ${escapeHtml(d.window.end)}, 3 AI engines, ${fmtN(ink.runs)} Inkwell runs. <strong>Full detail: the AEO tab.</strong></p>`;
    })
    .catch(() => { if (box) box.innerHTML = '<p class="data-empty">AEO numbers pending. See the AEO tab.</p>'; });
}
function renderAeo(d) {
  const view = document.getElementById("view");
  const pc = (x) => x == null ? "—" : (x * 100).toFixed(1) + "%";
  const ci = (a) => a ? `<span class="cap">95% range ${pc(a[0])} to ${pc(a[1])}</span>` : "";
  const row = (name, x) => `<tr><td>${escapeHtml(name)}</td><td class="num">${fmtN(x.runs)}</td><td class="num">${pc(x.named_rate)}</td><td class="num">${ci(x.named_ci)}</td><td class="num">${pc(x.cited_rate)}</td><td class="num">${fmtN(x.cited_not_named)}</td></tr>`;
  const tbl = (obj, order) => `<div class="tscroll"><table><thead><tr><th></th><th class="num">Runs</th><th class="num">Named</th><th class="num"></th><th class="num">Cited</th><th class="num">Cited, not named</th></tr></thead><tbody>${(order || Object.keys(obj)).filter((k) => obj[k]).map((k) => row(k, obj[k])).join("")}</tbody></table></div>`;
  const P = d.portfolio, ink = d.product.Inkwell, T = d.targets || {};
  const verdict = `Baseline, ${d.window.start} to ${d.window.end}: Inkwell is named in ${pc(ink.named_rate)} of ${fmtN(ink.runs)} AI answers and cited in ${pc(ink.cited_rate)}. Awareness questions name it ${pc(d.phase.Awareness.named_rate)} of the time. ${fmtN(P.cited_not_named)} answers used an inquirED page without naming us.`;
  view.innerHTML = `<div class="panel insight"><strong>Where AEO stands:</strong> ${verdict} ${aeoStale("Visibility", d.updated, 40, 60)}</div>
    <div class="cards">
      ${card("Inkwell named", pc(ink.named_rate), "", `Target ${pc((T.inkwell_named_rate || {}).apr_30_proposed)} by Apr 30 (proposed)`)}
      ${card("Inkwell cited", pc(ink.cited_rate), "", `${fmtN(ink.cited)} of ${fmtN(ink.runs)} runs`)}
      ${card("Inkwell prompts above zero", `${d.prompts_above_zero.inkwell} of ${d.prompts_above_zero.of}`, "", `Target ${(T.inkwell_prompts_above_zero || {}).apr_30_proposed} by Apr 30 (proposed)`)}
      ${card("Awareness named", pc(d.phase.Awareness.named_rate), "", `Target ${pc((T.awareness_named_rate || {}).apr_30_proposed)} by Apr 30 (proposed)`)}
    </div>
    ${(d.changes || []).length ? `<div class="panel"><h3>Change since last month</h3><div class="tscroll"><table><thead><tr><th></th><th class="num">Was</th><th class="num">Now</th><th class="num">Change</th><th>Read</th></tr></thead><tbody>${d.changes.map((c) => `<tr><td>${escapeHtml(c.cell)}</td><td class="num">${pc(c.was)}</td><td class="num">${pc(c.now)}</td><td class="num">${c.change_pts > 0 ? "+" : ""}${c.change_pts} pts</td><td>${c.verdict === "moved" ? "<strong>Moved</strong>" : "Not distinguishable from noise"}</td></tr>`).join("")}</tbody></table></div>${d.newly_above_zero ? `<p class="cap">${d.newly_above_zero} prompt${d.newly_above_zero === 1 ? "" : "s"} newly above zero.</p>` : ""}${(d.warnings || []).map((w) => `<p class="cap">${escapeHtml(w)}</p>`).join("")}</div>` : ""}
    <div class="panel"><h3>By product</h3>${tbl(d.product)}<p class="cap">Named means the answer text says the brand. Cited means one of our pages is in the sources. Great First Eight and Inquiry Journeys have few prompts, so read them loosely.</p></div>
    <div class="panel"><h3>By buying phase</h3>${tbl(d.phase, ["Awareness", "Consideration", "Evaluation", "Decision"])}<p class="cap">Read at phase level. A single prompt has too few runs a month to call a change.</p></div>
    <div class="panel"><h3>By AI engine</h3>${tbl(d.engine)}</div>
    ${(d.open_decisions || []).length ? `<div class="panel"><h3>Waiting on a decision</h3><ul class="cap" style="padding-left:18px">${d.open_decisions.map((x) => `<li><strong>${escapeHtml(x.id)}</strong> ${escapeHtml(x.text)}</li>`).join("")}</ul></div>` : ""}
    <div class="panel"><div id="aeo-audit-box"><p class="data-empty">Loading site audit…</p></div></div>
    <p class="cap">${escapeHtml(d.source)}. Next measurement: ${escapeHtml(d.next_measure_due || "")}. Changes are called only when a significance test passes. ${escapeHtml(d.competitors_note || "")}</p>`;
  loadAeoAudit();
}

// ---- keyword gap section ----
function kwGapSection(m) {
  const kg = m.keyword_gap;
  if (!kg) return '<p class="data-empty">— Data pending — the monthly digest run reads the Semrush Keyword Gap PDF from Google Drive (cloud-capable)</p>';
  const gaps = kg.top_gaps || [];
  return `<div class="kw-gap-hero"><span class="kw-gap-n">${kg.relevant_missing}</span> ELA/SS keywords we're missing <span class="muted">(of ${fmtN(kg.total_missing)} total — math excluded)</span></div>
    ${gaps.length ? `<table><thead><tr><th>Keyword</th><th>Est. volume</th></tr></thead><tbody>
      ${gaps.map((g) => `<tr><td>${g.kw}</td><td>${fmtN(g.vol)}</td></tr>`).join("")}
    </tbody></table>` : ""}
    ${kg.filter_note ? note(kg.filter_note) : ""}`;
}

// ---- AEO (HubSpot) sections — not currently called; the AEO panel shows a single
// "under construction" banner until HubSpot AEO permission clears. Re-wire these in
// (see the removed grid2 block in git history, commit "Split Organic Search into
// tinted SEO/AEO sections...") once month.aeo has real data. ----
function aeoVisSection(m) {
  const ae = m.aeo;
  if (!ae || ae.run_status !== "ok") {
    const reason = ae && ae.run_status === "no_permission"
      ? "HubSpot AEO permission not yet granted on this connection — reconnect the HubSpot integration once access is approved."
      : "Data pending — populated by the monthly digest run (HubSpot AEO, same connector as CRM data — no separate credential).";
    return `<p class="data-empty">— ${reason}</p>`;
  }
  return `<div class="ai-vis-score">
      <span class="ai-vis-num">${ae.visibility_score != null ? ae.visibility_score : "—"}</span><span class="ai-vis-denom">/100</span>
    </div>
    <div class="ai-vis-stats">
      ${[["Mentions", ae.mentions], ["Citations", ae.citations], ["Prompts tracked", ae.prompts_tracked]].map(([lbl, val]) =>
      `<div class="ai-vis-stat"><span class="ai-vis-stat-label">${lbl}</span><span class="ai-vis-stat-val">${val != null ? fmtN(val) : "—"}</span></div>`
    ).join("")}
    </div>`;
}

function aeoCompetitorSection(m) {
  const ae = m.aeo;
  if (!ae || ae.run_status !== "ok" || !ae.competitors || !ae.competitors.length) {
    return '<p class="data-empty">— Data pending — populated by the monthly digest run</p>';
  }
  return `<table><thead><tr><th>Brand</th><th>Mentions</th><th>Share of voice</th></tr></thead><tbody>
    ${ae.competitors.map((c) => `<tr><td>${c.name}</td><td>${fmtN(c.mentions)}</td><td>${c.share_pct}%</td></tr>`).join("")}
  </tbody></table>`;
}

function aeoAssistantSection(m) {
  const ae = m.aeo;
  if (!ae || ae.run_status !== "ok" || !ae.by_assistant || !ae.by_assistant.length) return "";
  return `<div class="panel" style="margin-bottom:0">
    <h3>Mentions by AI assistant <span class="muted">(${m.label} · HubSpot)</span></h3>
    <div class="ai-vis-llm">
      ${ae.by_assistant.map((a) => `<div class="ai-vis-llm-row"><span class="ai-vis-llm-name">${a.assistant}</span><div class="ai-vis-bar-wrap"><div class="ai-vis-bar" style="width:${a.pct}%"></div></div><span class="ai-vis-llm-pct">${a.pct}% · ${a.mentions}</span></div>`).join("")}
    </div>
  </div>`;
}

// ---- deal drill-down ----
function dealDrill(last) {
  const ds = last.deals || [];
  return `<details class="kwd"><summary>▸ ${ds.length} closed-won deals (${last.label}) — click to view + open in HubSpot</summary>
    <table><thead><tr><th>Deal</th><th>Segment</th><th>Pipeline</th><th>Type</th><th>Amount</th></tr></thead><tbody>
    ${ds.map((x) => `<tr><td><a href="${x.url}" target="_blank">${x.name} ↗</a></td><td>${x.segment}</td><td>${x.pipeline}</td><td>${x.type}</td><td>${fmt$(x.amount)}</td></tr>`).join("")}
    </tbody></table></details>`;
}

// ---- weekly tab ----
// Product rows for the disposition-by-product table
const WK_PIPE_PRODUCT_ROWS = [["ij", "Inquiry Journeys", "#144745"], ["inkwell", "Inkwell", "#F99792"], ["wh", "World History", "#5B5A9E"], ["gf8", "Great First 8", "#079DD9"]];

// ---- content engagement (intent tier + content tags — running totals, not a weekly-window count) ----
const CE_TIER_COLORS = { high: "#144745", medium: "#1C2660", low: "#94A3AE" };

function ceTagDeltaHTML(d) {
  if (d == null) return "";
  if (d === 0) return '<span class="delta flat">=</span>';
  return d > 0 ? `<span class="delta up">▲${fmtN(d)}</span>` : `<span class="delta down">▼${fmtN(Math.abs(d))}</span>`;
}

function contentEngagementSection(ce) {
  if (!ce) return "";
  const tier = ce.intent_tier || {};
  const tierCards = ["high", "medium", "low"].map((k) => {
    const label = k.charAt(0).toUpperCase() + k.slice(1) + " intent";
    return `<div class="card"><div class="label" style="color:${CE_TIER_COLORS[k]}">${label}</div><div class="value">${fmtN(tier[k])}</div><div class="cap">Contacts currently tagged${ce.intent_tier_prior && ce.intent_tier_prior[k] != null ? ` · ${ceTagDeltaHTML(tier[k] - ce.intent_tier_prior[k])} since ${ce.prior_as_of}` : ""}</div></div>`;
  }).join("");

  const tags = ce.top_content_tags || [];
  const tagRows = tags.map((t) => `<tr><td>${t.tag}</td><td>${fmtN(t.count)}</td><td>${ceTagDeltaHTML(t.delta)}</td></tr>`).join("");

  return `
    <div class="panel"><h3>Content engagement <span class="muted">(as of ${ce.as_of || "—"})</span></h3>
      ${note("Running totals — how many contacts currently carry each value, not new this week. The change column compares against the previous stored snapshot.")}
      <div class="cards">${tierCards}</div>
      <h4>Top content tags</h4>
      ${tagRows ? `<table class="bd"><thead><tr><th>Tag</th><th>Contacts</th><th>${ce.prior_as_of ? `Since ${ce.prior_as_of}` : "WoW"}</th></tr></thead><tbody>${tagRows}</tbody></table>` : `<p class="cap">No tagged contacts yet.</p>`}
      ${note("Content tags are multi-select — a contact with more than one tag counts toward each, so this won't sum to total contacts.")}
    </div>`;
}

function dispositionProductTable(last) {
  const bp = (last.disposition && last.disposition.by_product) || {};
  const rows = WK_PIPE_PRODUCT_ROWS.map(([k, label, color]) => {
    const r = bp[k] || {};
    return `<tr><td><span class="dot" style="background:${color}"></span>${label}</td><td>${r.dq != null ? fmtN(r.dq) : "—"}</td><td>${r.nurture != null ? fmtN(r.nurture) : "—"}</td></tr>`;
  }).join("");
  return `<table><thead><tr><th>Product</th><th>Disqualified</th><th>Sent to nurture</th></tr></thead><tbody>${rows}</tbody></table>`;
}

// ---- pipeline vs. goal (weekly compact + monthly full) — shared by both tabs ----
const PG_SEGMENT_ROWS = [["single_small", "Single / Small"], ["medium", "Medium"], ["large", "Large"], ["enterprise", "Enterprise"]];
const PG_PRODUCT_ROWS = [["ij", "Inquiry Journeys"], ["inkwell", "Inkwell"], ["wh", "World History"], ["gf8", "Great First 8"], ["untagged", "Untagged"]];
const PG_PIPELINE_ROWS = [["district", "District"], ["school", "School"], ["new_business", "New Business"]];

function pgTotal(b) { return ((b && b.open) || 0) + ((b && b.lost) || 0) + ((b && b.won) || 0); }
function pgBarSegs(b) {
  const t = pgTotal(b) || 1;
  const wonPct = ((b && b.won) || 0) / t * 100, lostPct = ((b && b.lost) || 0) / t * 100, openPct = ((b && b.open) || 0) / t * 100;
  return `<div class="stack-bar"><div class="stack-seg won" style="width:${wonPct}%"></div><div class="stack-seg lost" style="width:${lostPct}%"></div><div class="stack-seg open" style="width:${openPct}%"></div></div>`;
}
function pgBreakdownRows(rowDefs, data) {
  return rowDefs.map(([k, label]) => `<div class="stack-row"><span class="lbl">${label}</span>${pgBarSegs(data && data[k])}<span class="val">${fmt$(pgTotal(data && data[k]))}</span></div>`).join("");
}
function pgBreakdownTable(rowDefs, data) {
  const body = rowDefs.map(([k, label]) => { const b = (data && data[k]) || {}; return `<tr><td>${label}</td><td>${fmt$(b.open)}</td><td>${fmt$(b.lost)}</td><td>${fmt$(b.won)}</td></tr>`; }).join("");
  return `<table class="bd"><thead><tr><th></th><th>Open</th><th>Lost</th><th>Won</th></tr></thead><tbody>${body}</tbody></table>`;
}

function pipelineGoalSection(pg, opts = {}) {
  if (!pg) return "";
  const goal = pg.goal || {}, actual = pg.actual || {}, ref = pg.reference_year || {};
  const total = pgTotal(actual);
  const pipelinePct = goal.generated ? Math.min(100, total / goal.generated * 100) : 0;
  const wonPct = goal.closed_won ? Math.min(100, (actual.won || 0) / goal.closed_won * 100) : 0;
  const showTarget = total > 100;
  const bd = showTarget ? { segment: pg.by_segment, product: pg.by_product, pipeline: pg.by_pipeline, label: pg.school_year }
                        : { segment: ref.by_segment, product: ref.by_product, pipeline: ref.by_pipeline, label: `${ref.school_year || "last year"} for reference` };

  return `
  <div class="panel">${opts.bare ? "" : `<h3>Pipeline vs. ${pg.school_year || ""} Goal</h3>`}
    <p class="cap" style="margin-top:0">Deal Start Year = ${(pg.field_value || (pg.school_year || "").replace("SY", ""))} · District + School + New Business pipelines · as of ${pg.as_of || "—"}${opts.full ? "" : " · updates weekly"}${pg.hubspot_list_url ? ` · <a class="hih-hs-link" style="margin:0;padding:2px 9px;font-size:11.5px" href="${pg.hubspot_list_url}" target="_blank" rel="noopener">View deals in HubSpot ↗</a>` : ""}</p>
    <div class="goal-row">
      <div class="goal-block">
        <div class="goal-top"><span class="goal-label">Pipeline generated</span><span class="goal-pct">${pipelinePct.toFixed(1)}%</span></div>
        <div class="goal-nums">${fmt$(total)} <span class="of">/ ${fmt$(goal.generated)} goal</span></div>
        <div class="goal-bar-wrap"><div class="goal-bar-fill pipeline" style="width:${pipelinePct}%"></div></div>
      </div>
      <div class="goal-block">
        <div class="goal-top"><span class="goal-label">Closed-won</span><span class="goal-pct">${wonPct.toFixed(1)}%</span></div>
        <div class="goal-nums">${fmt$(actual.won)} <span class="of">/ ${fmt$(goal.closed_won)} goal</span></div>
        <div class="goal-bar-wrap"><div class="goal-bar-fill won" style="width:${wonPct}%"></div></div>
      </div>
    </div>
    ${ref.generated ? `<p class="cap">Last full year (${ref.school_year}): ${fmt$(ref.generated)} generated · ${fmt$(ref.closed_won)} closed-won · ${ref.win_rate_pct}% win rate — the basis for this year's targets.</p>` : ""}
    ${opts.full ? `
    <h4 style="font-size:11px;font-weight:900;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);margin:18px 0 8px">By segment <span style="text-transform:none;font-weight:400;letter-spacing:0">— ${bd.label}</span></h4>
    ${pgBreakdownRows(PG_SEGMENT_ROWS, bd.segment)}
    ${note(`<span class="dot" style="background:var(--iq-green)"></span>Won &nbsp; <span class="dot" style="background:var(--lost)"></span>Lost &nbsp; <span class="dot" style="background:var(--iq-purple-lt)"></span>Open — bar width is share of that segment's own total. Descriptive context, not a separate goal per segment.`)}
    <div class="grid2">
      <div>
        <h4 style="font-size:11px;font-weight:900;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);margin:14px 0 6px">By product <span style="text-transform:none;font-weight:400;letter-spacing:0">— ${bd.label}</span></h4>
        ${pgBreakdownTable(PG_PRODUCT_ROWS, bd.product)}
        ${note("Multi-tagged deals count toward each product — won't sum to the total above.")}
      </div>
      <div>
        <h4 style="font-size:11px;font-weight:900;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);margin:14px 0 6px">By pipeline <span style="text-transform:none;font-weight:400;letter-spacing:0">— ${bd.label}</span></h4>
        ${pgBreakdownTable(PG_PIPELINE_ROWS, bd.pipeline)}
        ${note("District, School, and New Business Sales pipelines only — Awareness (never reaches Closed Won), Renewal (retention, not new growth), Account Growth, and Partnerships are excluded from this goal.")}
      </div>
    </div>` : `<p class="cap">Full segment / product / district-school breakdown lives on the Monthly Digest tab.</p>`}
  </div>`;
}

function renderWeekly(d) {
  charts.forEach((c) => c.destroy()); charts.length = 0;
  const w = d.weeks || [], last = w[w.length - 1] || {}, prev = w[w.length - 2] || {};
  const labels = w.map((x) => x.label);
  const f = (o, s) => (o && o.funnel) ? o.funnel[s] : null;
  const conv = w.map((x) => rate(f(x, "sql"), f(x, "mql")));
  const pipe = d.pipeline || {};

  // baseline = prior 8 complete weeks (excludes the latest week)
  const base = w.slice(-9, -1);
  const avg = (s) => base.length ? base.reduce((a, x) => a + (f(x, s) || 0), 0) / base.length : null;
  const avgD = (k) => { const b = base.filter((x) => x.disposition && x.disposition[k] != null); return b.length ? b.reduce((a, x) => a + x.disposition[k], 0) / b.length : null; };
  const baseConv = base.length ? rate(base.reduce((a, x) => a + (f(x, "sql") || 0), 0), base.reduce((a, x) => a + (f(x, "mql") || 0), 0)) : null;
  const lastConv = rate(f(last, "sql"), f(last, "mql"));
  const spk = (s) => w.slice(-9).map((x) => f(x, s));
  // YoY = same ISO week last year (`last.yoy`, written by the routine). HIH has no YoY: it's a current-state tier.
  const ly = last.yoy || null;
  const yoyLine = (s) => {
    if (!ly || ly[s] == null) return `<span class="rd-cov"${ly && ly[s + "_note"] ? ` title="${escapeHtml(ly[s + "_note"])}"` : ""}>No YoY data</span>`;
    return `${rdPct(f(last, s), ly[s], "YoY")} <span class="cmp">LY ${fmtN(ly[s])}</span>`;
  };
  const tile = (s, label, hero) => {
    const a = avg(s), v = rdVsAvg(f(last, s), a);
    return rdKpi({ label, value: fmtN(f(last, s)), hero, st: v.st, stLbl: v.lbl, delta: v.html, cmp: a != null ? `avg ${a.toFixed(1)}` : "", yoy: yoyLine(s), spark: `rdW_${s}` });
  };
  const lyConv = ly ? rate(ly.sql, ly.mql) : null;
  const convPts = lastConv != null && baseConv != null ? lastConv - baseConv : null;
  const convSt = convPts == null ? ["watch", "—"] : convPts >= 3 ? ["good", "Up"] : convPts <= -3 ? ["bad", "Down"] : ["watch", "Flat"];

  // breakdowns
  const bp = last.by_product || {}, bpp = prev.by_product || {}, bs = last.by_segment || {}, bsp = prev.by_segment || {};
  const g = (o, k, s) => o[k] ? o[k][s] : null;
  const tagged = (o, rows, s) => rows.reduce((a, [k]) => a + (g(o, k, s) || 0), 0);


  // "Who moved this week": one panel per funnel stage (HIH / MQL / SQL / Opp), same layout each, toggled by chips
  const unt = (wk, b, rows, s) => b && b.untagged && b.untagged[s] != null ? b.untagged[s] : Math.max(0, (f(wk, s) || 0) - tagged(b || {}, rows, s));
  const whoRows = (rows, b, bp0, s, sort) => {
    const out = rows.map(([k, l, c]) => [l, g(b, k, s), c, g(bp0, k, s)]);
    if (sort) out.sort((a, c) => (c[1] || 0) - (a[1] || 0));
    const u = unt(last, b, rows, s), up = unt(prev, bp0, rows, s);
    if (u > 0) out.push(["Unassigned", u, "#C9CFCD", up]);
    return out;
  };
  // Opps tab shows deals (entered Interest in New Business / Account Growth), not contacts: every contact walks SQL → Opp automatically, so contact Opps just repeat SQLs
  const dealsPanel = (i) => {
    const dl = last.deals_opp, dp = prev.deals_opp || null;
    if (!dl) return `<div class="rd-who" data-who-body="opp"${i ? " hidden" : ""}><p class="data-empty">Opp deals fill in on the next weekly run.</p></div>`;
    const prodRows = RD_PROD.map(([k, l, c]) => [l, dl.by_product[k], c, dp ? dp.by_product[k] : null]).sort((a, b) => (b[1] || 0) - (a[1] || 0));
    if (dl.by_product.untagged > 0) prodRows.push(["Unassigned", dl.by_product.untagged, "#C9CFCD", dp ? dp.by_product.untagged : null]);
    const segRows = RD_SEG.map(([k, l, c]) => [l, dl.by_segment[k], c, dp ? dp.by_segment[k] : null]);
    if (dl.by_segment.other > 0) segRows.push(["Unassigned", dl.by_segment.other, "#C9CFCD", dp ? dp.by_segment.other : null]);
    return `<div class="rd-who" data-who-body="opp"${i ? " hidden" : ""}>
      <p class="cap" style="margin:0 0 8px"><b>${fmtN(dl.count)}</b> Opp deals this week ${dp ? rdRaw(dl.count, dp.count) : ""} · <b>${fmt$(dl.amount)}</b> · ${dl.definition} A deal tagged with two products counts toward both.</p>
      <div class="rd-grid g2">
        <div class="rd-card"><div class="rd-row"><div class="eyebrow">Opp deals by product${dp ? " · vs last week" : ""}</div>${rdCov("Every product on the deal")}</div>${rdBars(prodRows)}</div>
        <div class="rd-card"><div class="rd-row"><div class="eyebrow">Opp deals by company size${dp ? " · vs last week" : ""}</div></div>${rdBars(segRows)}</div>
      </div>
      <details class="rd-dz"><summary><span class="dt">Opp deals this week</span><span class="ds"><b>${fmtN(dl.count)}</b> deals · open to see each HubSpot deal</span></summary>
        <div class="dbody"><div class="tscroll"><table><thead><tr><th>Deal</th><th>Pipeline</th><th>Company size</th><th>Product</th><th>Amount</th><th>Status</th></tr></thead><tbody>${dl.drill.map((r) => `<tr><td><a class="lnk" href="https://app.hubspot.com/contacts/4451852/record/0-3/${r[0]}" target="_blank" rel="noopener">${escapeHtml(r[1])} ↗</a></td><td>${r[2]}</td><td>${r[3] || '<span class="cap">untagged</span>'}</td><td>${r[4] || "—"}</td><td>${fmt$(r[5])}</td><td>${r[6]}</td></tr>`).join("")}</tbody></table></div></div></details>
    </div>`;
  };
  const whoPanel = (s, label, def, i) => {
    const drill = (last.drill && last.drill[s]) || [], isH = s === "hih", segAllZero = RD_SEG.every(([k]) => !g(bs, k, s));
    return `<div class="rd-who" data-who-body="${s}"${i ? " hidden" : ""}>
      <p class="cap" style="margin:0 0 8px"><b>${fmtN(f(last, s))}</b> ${label} this week ${rdRaw(f(last, s), f(prev, s))} · ${def}${isH && d.hih_exclusions ? ` ${d.hih_exclusions}${last.funnel && last.funnel.hih_excluded ? ` This week: ${["internal", "higher_ed", "competitor", "junk"].filter((k) => k !== "junk" || last.funnel.hih_excluded.junk).map((k) => `${last.funnel.hih_excluded[k] || 0} ${{ internal: "inquirED", higher_ed: "higher-ed", competitor: "competitor", junk: "junk" }[k]}`).join(", ")} removed.` : ""}` : ""}</p>
      <div class="rd-grid g2">
        <div class="rd-card"><div class="rd-row"><div class="eyebrow">${label} by product · vs last week</div>${rdCov(isH ? "Primary product per contact" : "Every product a contact is tagged with")}</div>
          ${rdBars(whoRows(RD_PROD, bp, bpp, s, true))}</div>
        <div class="rd-card"><div class="rd-row"><div class="eyebrow">${label} by company size · vs last week</div>${segAllZero ? rdCov("Not captured this run") : ""}</div>
          ${rdBars(whoRows(RD_SEG, bs, bsp, s, false))}
          ${segAllZero ? `<p class="cap">This run didn't record company size for ${label}, so every row shows 0.</p>` : ""}</div>
      </div>
      ${s === "sql" ? `<p class="cap" style="margin:8px 0 0">MQL→SQL by company size: ${RD_SEG.map(([k, l]) => { const r = rate(g(bs, k, "sql"), g(bs, k, "mql")); return `${l} ${r != null ? r + "%" : "—"}`; }).join(" · ")}</p>` : ""}
      <details class="rd-dz"><summary><span class="dt">${label} contacts this week</span><span class="ds"><b>${fmtN(f(last, s))}</b> contacts · ${drill.length ? (drill.length < (f(last, s) || 0) ? `showing ${drill.length}, open to see each HubSpot record` : "open to see each HubSpot record") : "list not stored this run"}</span></summary>
        <div class="dbody">
          <p class="cap" style="margin-top:0">One row per contact: HubSpot record (access-gated), company size, source, product. No names or emails, because the repo is public.</p>
          ${drill.length ? `<div class="tscroll"><table><thead><tr><th>HubSpot record</th><th>Company size</th><th>Source</th><th>Product</th></tr></thead><tbody>${drill.map((r) => `<tr><td><a class="lnk" href="https://app.hubspot.com/contacts/4451852/record/0-1/${r[0]}" target="_blank" rel="noopener">Open contact ↗</a></td><td>${r[1] || '<span class="cap">untagged</span>'}</td><td>${r[2] || "—"}</td><td>${r[3] || "—"}</td></tr>`).join("")}</tbody></table></div>`
            : `<p class="data-empty">The ${last.label} run didn't store the contact list. It fills in on the next run.</p>`}
        </div></details>
    </div>`;
  };

  // top converting pieces
  const pieces = last.top_pieces || null, ce = rdLatestCE(w);
  const pAvg = !!(pieces && pieces.some((p) => p.avg8 != null));
  const piecesTbl = pieces && pieces.length
    ? pieces.map((p) => { const nm = p.offer || p.tag || "—"; return `<tr><td><b>${escapeHtml(nm)}</b></td><td>${p.type || rdPieceType(nm)}</td><td>${p.product || rdPieceProd(nm)}</td><td><b>${fmtN(p.fills)}</b></td>${pAvg ? `<td>${p.avg8 != null ? rdVsAvg(p.fills, p.avg8).html : "—"}</td>` : ""}<td>${fmtN(p.new_contacts)}</td><td>${fmtN(p.to_hih)}</td><td>${fmtN(p.to_mql)}</td></tr>`; }).join("")
    : ((ce && ce.top_content_tags) || []).map((t) => `<tr><td><b>${t.tag}</b><span class="rd-rt">${fmtN(t.count)} running total</span></td><td>${rdPieceType(t.tag)}</td><td>${rdPieceProd(t.tag)}</td><td>—</td><td>—</td><td>—</td><td>—</td><td>—</td></tr>`).join("");

  // open pipeline (active pipelines only; legacy District/School hidden)
  // stage detail: prefer `active` (with weekly movement), else fall back to the plain by_stage counts
  const bst = pipe.by_stage || {};
  const act = pipe.active || (RD_PIPES.some(([k]) => (bst[k] || []).length) ? Object.fromEntries(RD_PIPES.map(([k]) => [k, { stages: bst[k] || [] }])) : null);
  const hasMove = !!pipe.active;
  const normStage = (n) => String(n || "").toLowerCase().replace(/[^a-z]/g, "");
  // Each pipeline shows the RevOps stage list (New Business / Account Growth) plus any stage it actually uses
  // (Renewal runs Nurture / Engaged / Desire; Closed Won / Lost rows carry the week's exits).
  const STAGE_ORDER = ["Sales Qualified", "Nurture", "Interest", "Engaged", "Consideration", "Conviction", "Desire", "Validation / Approval", "Closed Won", "Closed Lost"];
  const stageRows = (p, key) => {
    const data = (p && p.stages) || [], byName = {};
    data.forEach((s) => { byName[normStage(s.stage)] = s; });
    const names = STAGE_ORDER.filter((n) => byName[normStage(n)] || (key !== "renewal" && RD_STAGES.includes(n)));
    data.forEach((s) => { if (!STAGE_ORDER.some((n) => normStage(n) === normStage(s.stage))) names.push(s.stage); });
    const cell = (s, k, fmt) => s && s[k] != null ? (fmt ? fmt(s[k]) : fmtN(s[k])) : "—";
    const isClosed = (n) => /^closed/i.test(n), isSQ = (n) => normStage(n) === "salesqualified";
    const rows = names.map((n) => { const s = byName[normStage(n)]; return `<tr${isSQ(n) || isClosed(n) ? ' class="untagged"' : ""}><td>${n}${isSQ(n) ? ' <span class="rd-pill">not pipeline</span>' : normStage(n) === "interest" ? ' <span class="rd-pill">pipeline starts</span>' : ""}</td><td>${cell(s, "count")}</td><td>${cell(s, "amount", fmt$)}</td><td>${cell(s, "entered")}</td><td>${cell(s, "forward")}</td><td>${cell(s, "back")}</td></tr>`; }).join("");
    const open = data.filter((s) => !isSQ(s.stage) && !isClosed(s.stage));
    const sum = (arr, k) => arr.length ? arr.reduce((a, s) => a + (s[k] || 0), 0) : null;
    return rows + `<tr style="font-weight:900"><td>Total in pipeline</td><td>${fmtN(sum(open, "count"))}</td><td>${sum(open, "amount") != null ? fmt$(sum(open, "amount")) : "—"}</td><td>${fmtN(sum(data, "entered"))}</td><td>${fmtN(sum(data, "forward"))}</td><td>${fmtN(sum(data, "back"))}</td></tr>`;
  };
  const moved = pipe.moved_deals || null, actProd = pipe.active_by_product || null;
  const movedBody = (moved && moved.length
      ? `<div class="tscroll"><table class="bd"><thead><tr><th>Deal</th><th>Pipeline</th><th>From → to</th><th>Amount</th><th>Company size</th></tr></thead><tbody>${moved.map((x) => `<tr><td><a class="lnk" href="${x.url}" target="_blank" rel="noopener">${escapeHtml(x.name)} ↗</a></td><td>${x.pipeline || "—"}</td><td>${x.from || (/^closed/i.test(x.to || "") ? "—" : "New")} → ${x.to || "—"}</td><td>${fmt$(x.amount)}</td><td>${x.segment || "—"}</td></tr>`).join("")}</tbody></table></div>`
      : `<p class="data-empty">One row per deal that changed stage in the ISO week, linking to the HubSpot deal. ${moved ? "No deals moved this week." : "Fills in once the new pull runs."}</p>`);
  const movedDz = rdDz("Deals that moved this week", moved ? `<b>${moved.length}</b> deals changed stage` : "deals that changed stage this week", movedBody, { cls: "inner" });
  const prodBody = actProd
    ? `<div class="tscroll"><table class="bd"><thead><tr><th>Product</th><th>Open deals</th><th>$ open</th></tr></thead><tbody>${RD_PROD.map(([k, l, c]) => `<tr><td><span class="dot" style="background:${c}"></span>${l}</td><td>${fmtN((actProd[k] || {}).count)}</td><td>${fmt$((actProd[k] || {}).amount)}</td></tr>`).join("")}<tr class="untagged"><td>Untagged</td><td>${fmtN((actProd.untagged || {}).count)}</td><td>${fmt$((actProd.untagged || {}).amount)}</td></tr></tbody></table></div><p class="cap">Deals tagged with more than one product count toward each.</p>`
    : `<p class="data-empty">Re-pulled for New Business, Account Growth and Renewal once the new pull runs.</p>`;
  const prodDz = rdDz("Open deals by product", "active pipelines only", prodBody, { cls: "inner" });
  const disp = last.disposition || {}, dispPrev = prev.disposition || {};
  const reasonTbl = (rows, k) => rows && rows.length
    ? (() => { const tot = rows.reduce((a, r) => a + r.count, 0), ha = rows.some((r) => r.avg8 != null); return rows.map((r) => `<tr><td>${r.reason}</td><td>${fmtN(r.count)}</td><td>${tot ? Math.round(r.count / tot * 100) + "%" : "—"}</td>${ha ? `<td>${r.avg8 != null ? rdVsAvg(r.count, r.avg8).html : "—"}</td>` : ""}</tr>`).join(""); })()
    : `<tr class="untagged"><td colspan="4">Grouped by the ${k} reason on the lead. Top reasons first.</td></tr>`;
  const dqAvg = avgD("dq"), nuAvg = avgD("nurture");

  document.getElementById("view").innerHTML = `
    <div class="rd">
    <div class="rd-row" style="margin-bottom:2px"><span class="cap" style="margin:0">Compares to the prior ${base.length}-week average (${base.length ? `${base[0].label} – ${base[base.length - 1].label}` : "—"}) · <a href="#" class="lnk" id="rdToMonthly">Pipeline vs goal lives on Monthly ›</a></span></div>
    <p class="cap" style="margin:0 0 4px">${rdNeeds()} marks sections the weekly skill doesn't collect yet. Those show the layout only, with no numbers.</p>

    ${rdTier(1, "The read", "Written by the digest skill each run")}
    ${rdRead(last.read) || (last.note ? rdCtx(`Data note · ${last.label}`, last.note) : `<p class="cap">No summary for ${last.label || "this week"} yet.</p>`)}
    <div class="rd-grid g5" style="margin-top:12px">
      ${tile("hih", "HIH new", true)}${tile("mql", "MQLs")}${tile("sql", "SQLs")}${tile("opp", "Opps")}
      ${rdKpi({ label: "MQL → SQL", value: lastConv != null ? lastConv + "%" : "—", st: convSt[0], stLbl: convSt[1], delta: rdPts(lastConv, baseConv, ""), cmp: baseConv != null ? `avg ${baseConv}%` : "", yoy: lyConv != null ? `${rdPts(lastConv, lyConv, "YoY")} <span class="cmp">LY ${lyConv}%</span>` : `<span class="rd-cov">No YoY data</span>`, spark: "rdW_conv" })}
    </div>

    <div id="sec-whih">${rdTier(1, "Who moved this week", "HIH, MQLs, SQLs and Opps · pick a stage")}</div>
    <div class="toolbar" style="margin:0 0 10px">${RD_WHO.map(([s, l], i) => `<button class="chip ${i === 0 ? "on" : ""}" data-who="${s}">${s === "opp" ? "Opp deals" : l} <b>${fmtN(s === "opp" && last.deals_opp ? last.deals_opp.count : f(last, s))}</b></button>`).join("")}</div>
    ${RD_WHO.map(([s, l, def], i) => s === "opp" ? dealsPanel(i) : whoPanel(s, l, def, i)).join("")}
    ${rdAbout("How these are counted", "HIH counts each contact once, under its primary product (priority Inkwell → IJ → World History → Great First 8). MQL and SQL count a contact toward every product it's tagged with, so product rows can add up to more than the total, and Unassigned is contacts with no product. Opp deals count a deal toward every product on it. Company size is partially populated: Unassigned is contacts without one. Changes show as raw counts because weekly bases are small. Every contact moves SQL to Opportunity to Customer automatically, so contact Opps repeat SQLs; the Opps tab shows deals instead.")}

    ${rdTier(2, "Trend", `Last ${w.length} weeks`)}
    <div class="rd-grid g2">
      <div class="rd-card"><div class="eyebrow">Funnel by week</div><div class="chartbox" style="height:230px"><canvas id="wFunnel"></canvas></div><p class="cap">HIH shaded, MQL and SQL as lines.</p></div>
      <div class="rd-card"><div class="eyebrow">MQL→SQL by week</div><div class="chartbox" style="height:230px"><canvas id="wConvRates"></canvas></div><p class="cap">Dashed line = ${base.length}-week average. Within-week stage entries, so read it as direction, not a cohort rate.</p></div>
    </div>

    <div id="sec-wtop">${rdTier(2, "Top converting pieces", "Form fills by offer this week", pieces ? "" : rdNeeds())}</div>
    <div class="rd-card">
      <div class="tscroll"><table class="bd"><thead><tr><th>Offer / form</th><th>Type</th><th>Product</th><th>Fills</th>${pAvg ? "<th>vs 8-wk avg</th>" : ""}<th>New contacts</th><th>Became HIH</th><th>Became MQL</th></tr></thead><tbody>${piecesTbl || `<tr class="untagged"><td colspan="8">No offers yet.</td></tr>`}</tbody></table></div>
      ${pieces ? "" : `<p class="cap">Offer names come from the HubSpot content tags the skill already reads${ce ? ` (as of ${ce.as_of})` : ""}. Weekly counts fill in once the new pull runs.</p>`}
      ${rdAbout("Definition", "A fill is a HubSpot form submission in the ISO week, grouped by the offer's content tag. Became HIH / MQL counts fillers whose intent tier or lifecycle stage changed in the same week. Page-level conversion rates stay on the Content Performance tab.")}
    </div>

    <div id="sec-wpipe">${rdTier(2, "Open pipeline", `Active pipelines · snapshot ${pipe.as_of || ""} + movement this week`, hasMove ? "" : rdNeeds())}</div>
    <div class="rd-card">
      <div class="toolbar" style="margin:0 0 10px">${RD_PIPES.map(([k, l], i) => `<button class="chip ${i === 0 ? "on" : ""}" data-pipe="${k}">${l}</button>`).join("")}</div>
      ${RD_PIPES.map(([k, l], i) => `<div class="rd-pipe" data-pipe-body="${k}"${i ? " hidden" : ""}><div class="tscroll"><table class="bd"><thead><tr><th>${l} stage</th><th>Open deals</th><th>$ open</th><th>Entered this week</th><th>Moved forward</th><th>Moved back / lost</th></tr></thead><tbody>${stageRows(act && act[k], k)}</tbody></table></div></div>`).join("")}
      <p class="cap">Stages follow the RevOps source of truth. Sales Qualified is a booked meeting, not pipeline. Legacy District / School pipelines are hidden while RevOps finishes the migration.</p>
      ${movedDz}
      ${prodDz}
    </div>

    <div id="sec-wdisp">${rdTier(3, "Lead disposition", "Contacts leaving the active funnel this week")}</div>
    <div class="rd-card">
      <div class="rd-grid g2">
        ${rdMini("Disqualified (DQ)", fmtN(disp.dq), `${rdVsAvg(disp.dq, dqAvg, true).html} <span class="cmp">${dqAvg != null ? "avg " + Math.round(dqAvg) : ""}</span>`, "", "rdW_dq")}
        ${rdMini("Sent to nurture", fmtN(disp.nurture), `${rdVsAvg(disp.nurture, nuAvg).html} <span class="cmp">${nuAvg != null ? "avg " + Math.round(nuAvg) : ""}</span>`, "", "rdW_nu")}
      </div>
      ${rdDz("DQ reasons", disp.dq_reasons ? `top: <b>${escapeHtml((disp.dq_reasons[0] || {}).reason || "—")}</b>` : rdNeeds(), `<div class="tscroll"><table class="bd"><thead><tr><th>Reason</th><th>Leads</th><th>Share</th>${(disp.dq_reasons || []).some((r) => r.avg8 != null) ? "<th>vs 8-wk avg</th>" : ""}</tr></thead><tbody>${reasonTbl(disp.dq_reasons, "disqualification")}</tbody></table></div>${disp.dq_reasons_note ? `<p class="cap">${disp.dq_reasons_note}</p>` : ""}`, { cls: "inner" })}
      ${rdDz("Nurture reasons", disp.nurture_reasons ? `top: <b>${escapeHtml((disp.nurture_reasons[0] || {}).reason || "—")}</b>` : rdNeeds(), `<div class="tscroll"><table class="bd"><thead><tr><th>Reason</th><th>Contacts</th><th>Share</th>${(disp.nurture_reasons || []).some((r) => r.avg8 != null) ? "<th>vs 8-wk avg</th>" : ""}</tr></thead><tbody>${reasonTbl(disp.nurture_reasons, "nurture")}</tbody></table></div>`, { cls: "inner" })}
      ${disp.by_product ? rdDz("DQ &amp; nurture by product", "product-tagged subset", dispositionProductTable(last) + `<p class="cap">Coverage runs lower here than on the funnel metrics, so these won't sum to the totals.</p>`, { cls: "inner" }) : ""}
      ${rdAbout("About disposition", "Disposition reflects lifecycle stage exits: contacts removed from active funnel consideration this week. High DQ weeks can point to list quality or targeting issues.")}
    </div>

    <div id="sec-wbrand">${rdTier(3, "Brand &amp; content lift", "Branded search (Google Search Console) + how contacts engage with content")}</div>
    ${rdBrandBlock(d.brand_lift, "WoW", "wBrandLift")}
    <div class="rd-grid g2" style="margin-top:12px">
      <div class="rd-card"><div class="rd-row"><div class="eyebrow">What brings MQLs in vs. what they convert on</div>${last.content_touch ? rdCov(`${fmtN(last.content_touch.total - last.content_touch.unassigned)} of ${fmtN(last.content_touch.total)} MQLs have a form`) : ""}</div>
        ${last.content_touch ? `<div class="tscroll"><table class="bd"><thead><tr><th>Piece</th><th>First touch</th><th>Last touch</th></tr></thead><tbody>${last.content_touch.rows.map((r) => `<tr><td>${escapeHtml(r.piece)}${r.product && r.product !== "—" ? ` <span class="cap">${r.product}</span>` : ""}</td><td>${rdTouchBar(r.first, last.content_touch.rows)}</td><td>${rdTouchBar(r.last, last.content_touch.rows)}</td></tr>`).join("")}</tbody></table></div><p class="cap">${last.content_touch.population}. ${last.content_touch.note}</p>`
          : `<p class="data-empty">Fills in on the next Monday run.</p>`}</div>
      <div class="rd-card"><div class="rd-row"><div class="eyebrow">HIH from existing contacts</div>${last.hih_existing ? rdCov(`vs ${fmtN(f(last, "hih"))} new HIH`) : ""}</div>
        ${last.hih_existing ? `<div class="val" style="font-size:30px;font-weight:900;color:var(--iq-green)">${fmtN(last.hih_existing.count)}</div><p class="cap" style="margin-top:0">existing contacts, High intent now, converted this week</p>
          ${rdBars(last.hih_existing.by_piece.map((r) => [escapeHtml(r.piece), r.count, IJ]))}
          <p class="cap">${last.hih_existing.note}</p>
          ${last.hih_existing.drill && last.hih_existing.drill.length ? rdDz("Existing-contact HIH", `<b>${last.hih_existing.drill.length}</b> contacts`, `<div class="tscroll"><table><thead><tr><th>HubSpot record</th><th>Company size</th><th>Product</th><th>Converted on</th></tr></thead><tbody>${last.hih_existing.drill.map((r) => `<tr><td><a class="lnk" href="https://app.hubspot.com/contacts/4451852/record/0-1/${r[0]}" target="_blank" rel="noopener">Open contact ↗</a></td><td>${r[1] || '<span class="cap">untagged</span>'}</td><td>${r[2] || "—"}</td><td>${escapeHtml(r[3] || "—")}</td></tr>`).join("")}</tbody></table></div>`, { cls: "inner" }) : ""}`
          : `<p class="data-empty">Fills in on the next Monday run.</p>`}</div>
    </div>
    ${ce ? rdDz("Content engagement", `intent tiers + top content tags · as of ${ce.as_of || "—"}`, contentEngagementSection(ce), { cls: "inner" }) : ""}

    <div id="sec-wref">${rdTier(4, "Reference", "")}</div>
    ${rdDz("Weekly detail", `last ${w.length} weeks`, `<div class="tscroll"><table><thead><tr><th>Week of</th><th>HIH</th><th>MQL</th><th>SQL</th><th>Opp</th><th>MQL→SQL</th><th>DQ</th><th>Nurture</th></tr></thead><tbody>
      ${w.map((x, i) => `<tr${x.note ? ' class="has-note"' : ""}><td>${x.label}${x.note ? ` <span class="week-note-flag" title="${x.note.replace(/"/g, "&quot;")}">⚠</span>` : ""}</td><td>${fmtN(f(x, "hih"))}</td><td>${fmtN(f(x, "mql"))}</td><td>${fmtN(f(x, "sql"))}</td><td>${fmtN(f(x, "opp"))}</td><td>${conv[i] != null ? conv[i] + "%" : "—"}</td><td>${x.disposition ? fmtN(x.disposition.dq) : "—"}</td><td>${x.disposition ? fmtN(x.disposition.nurture) : "—"}</td></tr>`).join("")}
      </tbody></table></div>`)}
    ${rdDz("Data notes", `${last.label || ""} run note + method`, `${last.note ? `<p class="cap"><strong>${last.label}:</strong> ${last.note}</p>` : ""}${d.notes ? `<p class="cap">${d.notes}</p>` : ""}`)}
    </div>`;

  const toM = document.getElementById("rdToMonthly"); if (toM) toM.onclick = (e) => { e.preventDefault(); switchToTab("monthly"); };
  document.querySelectorAll(".chip[data-who]").forEach((b) => b.onclick = () => {
    document.querySelectorAll(".chip[data-who]").forEach((x) => x.classList.toggle("on", x === b));
    document.querySelectorAll("[data-who-body]").forEach((el) => { el.hidden = el.dataset.whoBody !== b.dataset.who; });
  });
  document.querySelectorAll(".chip[data-pipe]").forEach((b) => b.onclick = () => {
    document.querySelectorAll(".chip[data-pipe]").forEach((x) => x.classList.toggle("on", x === b));
    document.querySelectorAll("[data-pipe-body]").forEach((el) => { el.hidden = el.dataset.pipeBody !== b.dataset.pipe; });
  });

  buildJumpRail([
    { id: "sec-whih", label: "Who moved" },
    { id: "sec-wtop", label: "Top pieces" },
    { id: "sec-wpipe", label: "Pipeline" },
    { id: "sec-wdisp", label: "Disposition" },
    { id: "sec-wbrand", label: "Brand & content" },
    { id: "sec-wref", label: "Reference" },
  ]);

  const grid = { color: "rgba(20,71,69,0.08)" };
  ["hih", "mql", "sql", "opp"].forEach((s) => rdSpark(`rdW_${s}`, spk(s), s === "sql" ? PLUM : IJ));
  rdSpark("rdW_conv", w.slice(-9).map((x) => rate(f(x, "sql"), f(x, "mql"))), IJ);
  rdSpark("rdW_dq", w.slice(-9).map((x) => x.disposition ? x.disposition.dq : null), "#b3261e");
  rdSpark("rdW_nu", w.slice(-9).map((x) => x.disposition ? x.disposition.nurture : null), PLUM);

  rdBrandChart(d.brand_lift, "wBrandLift");

  mkChart("wFunnel", { type: "line", data: { labels, datasets: [
      { label: "HIH", data: w.map((x) => f(x, "hih")), borderColor: "#B1E0BB", backgroundColor: "rgba(177,224,187,0.35)", fill: true, borderWidth: 1.5, tension: 0.3, pointRadius: 0 },
      { label: "MQL", data: w.map((x) => f(x, "mql")), borderColor: IJ, borderWidth: 2.5, tension: 0.3, pointRadius: 2 },
      { label: "SQL", data: w.map((x) => f(x, "sql")), borderColor: PLUM, borderWidth: 2.5, tension: 0.3, pointRadius: 2 } ] },
    options: { maintainAspectRatio: false, plugins: { legend: { position: "bottom", labels: { boxWidth: 10 } } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, grid, ticks: { maxTicksLimit: 5 } } } } });

  mkChart("wConvRates", { type: "line", data: { labels, datasets: [
      { data: conv, borderColor: IJ, backgroundColor: "rgba(20,71,69,0.08)", fill: true, borderWidth: 2.5, tension: 0.3, spanGaps: true, pointRadius: 3, pointBackgroundColor: IJ },
      rdBand(w.length, baseConv) ] },
    options: { maintainAspectRatio: false, layout: { padding: { top: 16 } }, plugins: { legend: { display: false }, rdLabels: { on: true, fmt: (v) => v + "%", hi: [w.length - 1] } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, max: 100, grid, ticks: { callback: (v) => v + "%", maxTicksLimit: 5 } } } } });

}

// ---- content performance tab ----
// ---- Content Performance tab (Kelsey, 2026-11-17) ----
// Reads marketing-ops' performance-history.json (copied in by SIGNALS_ROUTINE.md PHASE B2): one 90-day snapshot a week.
// The dash shows the trend and what moved; the GTM hub's Marketing ops > Performance page has every page, from the
// same numbers. Content types match the hub's (src/pages/marketing/ops/performance.astro TYPE): keep them in step.
const HUB_PERFORMANCE = "https://inquired-gtm-hub.netlify.app/marketing/ops/performance/";
const CP_TYPE = { "Webinars": "Webinars", "HV Landers": "Landing pages and downloads", "Blog post": "Blog posts", "SS Pillar Page": "Pillar pages", "ELA Pillar Page": "Pillar pages", "Product Page": "Product pages", "State page": "State pages", "Resource/Blog Library": "Resource library" };
const CP_PRODUCTS = ["Inkwell", "Inquiry Journeys", "Great First Eight", "World History", "inquirED General"];
const cpType = (p) => CP_TYPE[p.category] || "Other pages";
const cpSum = (pages) => pages.reduce((t, p) => ({ views: t.views + p.views, submits: t.submits + (p.submits || 0), sessions: t.sessions + (p.sessions || 0), engaged: t.engaged + (p.engaged || 0), clicks: t.clicks + (p.clicks || 0) }), { views: 0, submits: 0, sessions: 0, engaged: 0, clicks: 0 });
const cpPct = (a, b) => (b ? `${((a / b) * 100).toFixed(1)}%` : "—");
const cpDelta = (now, before, money = false) => {
  if (before == null) return "";
  const d = now - before;
  if (!d) return `<span class="muted">no change</span>`;
  const pct = before ? ` (${d > 0 ? "+" : ""}${((d / before) * 100).toFixed(0)}%)` : "";
  return `<span style="color:${d > 0 ? "#2E7D32" : "#C62828"}">${d > 0 ? "+" : ""}${fmtN(d)}${pct}</span> vs last week`;
};
function renderContentPerformance(d) {
  charts.forEach((c) => c.destroy()); charts.length = 0;
  const weeks = (d.weeks || []).filter((w) => (w.pages || []).length);
  const view = document.getElementById("view");
  if (!weeks.length) {
    view.innerHTML = `<div class="panel"><h3>Content Performance: awaiting first run</h3><p class="insight">This tab fills in on the next Monday refresh. Every page is on the <a href="${HUB_PERFORMANCE}" target="_blank" rel="noopener">hub's Performance page</a>.</p></div>`;
    return;
  }
  const product = window.__cpProduct || "";
  const pick = (w) => (w.pages || []).filter((p) => !product || p.product === product);
  const last = weeks[weeks.length - 1], prev = weeks.length > 1 ? weeks[weeks.length - 2] : null;
  const now = cpSum(pick(last)), before = prev ? cpSum(pick(prev)) : null;

  // By content type, this week, with last week's views for the change.
  const types = [...new Set(pick(last).map(cpType))].map((t) => {
    const n = cpSum(pick(last).filter((p) => cpType(p) === t));
    const b = prev ? cpSum(pick(prev).filter((p) => cpType(p) === t)) : null;
    return { t, n, b, count: pick(last).filter((p) => cpType(p) === t).length };
  }).sort((a, b) => b.n.views - a.n.views);

  // Movers: the pages whose 90-day views or form submits changed most since last week.
  const before1 = new Map((prev ? pick(prev) : []).map((p) => [p.slug, p]));
  const moved = pick(last).filter((p) => before1.has(p.slug)).map((p) => ({ p, dv: p.views - before1.get(p.slug).views, ds: (p.submits || 0) - (before1.get(p.slug).submits || 0) }));
  const up = moved.filter((m) => m.dv > 0).sort((a, b) => b.dv - a.dv).slice(0, 5);
  const down = moved.filter((m) => m.dv < 0).sort((a, b) => a.dv - b.dv).slice(0, 5);
  const best = pick(last).filter((p) => p.views >= 100 && p.submits > 0).sort((a, b) => b.submits / b.views - a.submits / a.views)[0];
  const verdict = [
    before ? `90-day views are ${now.views >= before.views ? "up" : "down"} ${fmtN(Math.abs(now.views - before.views))} and form submits ${now.submits >= before.submits ? "up" : "down"} ${fmtN(Math.abs(now.submits - before.submits))} since last week.` : `First week of history: changes show from next Monday.`,
    best ? `${best.name} converts best (${cpPct(best.submits, best.views)} of ${fmtN(best.views)} views).` : "",
    up[0] ? `Biggest gain: ${up[0].p.name} (+${fmtN(up[0].dv)} views).` : "",
  ].filter(Boolean).join(" ");
  const link = (p) => `<a href="https://inquired.com${p.slug === "/" ? "" : p.slug}" target="_blank" rel="noopener">${p.name}</a>`;
  const moverRows = (list) => list.length ? list.map((m) => `<tr><td>${link(m.p)}</td><td>${cpType(m.p)}</td><td class="num">${m.dv > 0 ? "+" : ""}${fmtN(m.dv)}</td><td class="num">${m.ds > 0 ? "+" : ""}${fmtN(m.ds)}</td></tr>`).join("") : `<tr><td colspan="4" class="muted">None yet.</td></tr>`;

  view.innerHTML = `
    <div class="toolbar" role="group" aria-label="Product"><span class="tlabel">Product</span>
      ${["", ...CP_PRODUCTS].map((pr) => `<button type="button" class="chip${pr === product ? " on" : ""}" data-cp-product="${pr}">${pr || "All products"}</button>`).join("")}
    </div>
    <div class="panel insight"><strong>Verdict:</strong> ${verdict}</div>
    <div class="cards">
      ${card("Views (90 days)", fmtN(now.views), before ? cpDelta(now.views, before.views) : "")}
      ${card("Form submits (90 days)", fmtN(now.submits), before ? cpDelta(now.submits, before.submits) : "", `${cpPct(now.submits, now.views)} of views`)}
      ${card("Engagement", cpPct(now.engaged, now.sessions), "", "Visits of 10s+, 2+ pages, or a conversion")}
      ${card("Search clicks (90 days)", fmtN(now.clicks), before ? cpDelta(now.clicks, before.clicks) : "")}
    </div>
    <div class="panel"><h3>90-day totals, week by week</h3><canvas id="cpTrend" height="110"></canvas>
      ${weeks.length < 2 ? `<p class="muted">The line starts with the week of ${last.as_of}; it grows one point every Monday.</p>` : ""}</div>
    <div class="panel"><h3>By content type</h3>
      <table class="cp-tbl"><thead><tr><th>Type</th><th class="num">Pages</th><th class="num">Views</th><th class="num">Change</th><th class="num">Form submits</th><th class="num">Submit rate</th><th class="num">Engagement</th></tr></thead>
      <tbody>${types.map((r) => `<tr><td>${r.t}</td><td class="num">${r.count}</td><td class="num">${fmtN(r.n.views)}</td><td class="num">${r.b ? cpDelta(r.n.views, r.b.views).replace(" vs last week", "") : ""}</td><td class="num">${fmtN(r.n.submits)}</td><td class="num">${cpPct(r.n.submits, r.n.views)}</td><td class="num">${cpPct(r.n.engaged, r.n.sessions)}</td></tr>`).join("")}</tbody></table></div>
    <div class="panel"><h3>Biggest movers since last week</h3>
      ${prev ? `<table class="cp-tbl"><thead><tr><th>Page</th><th>Type</th><th class="num">Views</th><th class="num">Form submits</th></tr></thead>
        <tbody><tr class="cp-sec"><td colspan="4">Up</td></tr>${moverRows(up)}<tr class="cp-sec"><td colspan="4">Down</td></tr>${moverRows(down)}</tbody></table>`
        : `<p class="muted">Movers show from next Monday, once there are two weeks to compare.</p>`}</div>
    <div class="cc-threshold">Each number covers the 90 days ending ${last.as_of}, so a week's change is the newest week in minus the oldest week out.
      Form submits count every form on a page (GA4). Every page, with issues and edits, is on the <a href="${HUB_PERFORMANCE}" target="_blank" rel="noopener">GTM hub's Performance page</a>.</div>`;

  const series = weeks.map((w) => cpSum(pick(w)));
  mkChart("cpTrend", { type: "line", data: { labels: weeks.map((w) => w.as_of), datasets: [
    { label: "Views (90 days)", data: series.map((x) => x.views), borderColor: "#144745", backgroundColor: "#144745", yAxisID: "y", tension: 0.2 },
    { label: "Form submits (90 days)", data: series.map((x) => x.submits), borderColor: "#5B5A9E", backgroundColor: "#5B5A9E", yAxisID: "y1", tension: 0.2 },
  ] }, options: { plugins: { legend: { position: "bottom" } }, scales: { y: { beginAtZero: true, title: { display: true, text: "Views" } }, y1: { beginAtZero: true, position: "right", grid: { drawOnChartArea: false }, title: { display: true, text: "Form submits" } } } } });
  document.querySelectorAll("[data-cp-product]").forEach((b) => b.addEventListener("click", () => {
    window.__cpProduct = b.dataset.cpProduct;
    renderContentPerformance(d);
  }));
}

// ---- Search tab (Google Ads + organic search) ----
// Data: data/search.json from scripts/build_search.py (SEARCH_ROUTINE.md, Mondays). Read-only on every source.
const usd = (n) => n == null ? "—" : "$" + Math.round(n).toLocaleString("en-US");
const srPct = (n) => n == null ? "—" : Math.round(n * 100) + "%";
const srEsc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const srSrc = (txt) => `<p class="sr-src">Source: ${txt}</p>`;
// A target line under a card: green when on track, red when not. t = plan.targets[key].
function srTarget(t, actual, pending) {
  if (!t) return "";
  const ok = actual == null ? null : (t.direction === "max" ? actual <= t.value : actual >= t.value);
  const st = ok == null ? "" : ok ? "On track" : "Off track";
  return `<div class="sr-target ${ok == null ? "" : ok ? "on" : "off"}" title="${srEsc(t.why || "")}">${srEsc(t.label)}${st ? ` · <b>${st}</b>` : ""}${pending ? ` <span class="sr-prop">proposed</span>` : ""}</div>`;
}
// Tapered funnel (SVG): fixed taper so small stages stay readable; the numbers carry the scale.
function srFunnel(c) {
  const steps = [["Contacts from Google Ads", c.contacts], ["Reached MQL", c.reached.mql], ["Reached SQL", c.reached.sql], ["Reached opportunity", c.reached.opportunity], ["Reached customer", c.reached.customer]];
  const fills = ["#144745", "#5B5A9E", "#1C2660", "#F99792", "#1a7f5a"], ink = ["#fff", "#fff", "#fff", "#1C2660", "#fff"];
  const H = 64, gap = 8, cx = 390, top = 320, shrink = 46, n = steps.length, max = c.contacts || 1;
  const width = (k) => top - k * shrink;
  const layers = steps.map(([label, v], k) => {
    const y = k * (H + gap) + 10, w1 = width(k) / 2, w2 = (width(k) - shrink * 0.8) / 2;
    const pct = Math.round(v / max * 100), mid = y + H / 2;
    const prev = k ? steps[k - 1][1] : null;
    return `<g>
      <path d="M${cx - w1},${y} L${cx + w1},${y} L${cx + w2},${y + H} L${cx - w2},${y + H} Z" fill="${fills[k]}"/>
      <ellipse cx="${cx}" cy="${y}" rx="${w1}" ry="7" fill="${fills[k]}" opacity="0.75"/>
      <ellipse cx="${cx}" cy="${y + H}" rx="${w2}" ry="7" fill="${fills[k]}"/>
      <text x="${cx}" y="${mid + 2}" text-anchor="middle" fill="${ink[k]}" font-size="22" font-weight="800">${pct}%</text>
      <text x="${cx}" y="${mid + 20}" text-anchor="middle" fill="${ink[k]}" font-size="12" opacity="0.9">${fmtN(v)} contacts</text>
      <line x1="196" y1="${mid}" x2="${cx - (w1 + w2) / 2 - 6}" y2="${mid}" stroke="${fills[k]}" stroke-width="1.5"/>
      <text x="190" y="${mid - 2}" text-anchor="end" font-size="13.5" font-weight="700" fill="currentColor">${label}</text>
      ${prev ? `<text x="190" y="${mid + 14}" text-anchor="end" font-size="11" fill="currentColor" opacity="0.65">${Math.round(v / prev * 100)}% of the step before</text>` : ""}
    </g>`;
  }).join("");
  return `<svg class="sr-funnel-svg" viewBox="0 0 560 ${n * (H + gap) + 20}" role="img" aria-label="Funnel: ${steps.map(([l, v]) => `${l} ${v}`).join(", ")}">${layers}</svg>`;
}
const SR_TIER = { green: "Low risk", yellow: "One per campaign, then 14 days", red: "One at a time in the account", held: "Held", done: "Done" };
// ---- Brand tab ---- Google searches that name inquirED or Inkwell, by month (data/brand.json, scripts/gsc_brand_lift.py).
// Months are compared with the same month a year earlier, never the month before: the school year moves the numbers.
function renderBrand(d) {
  charts.forEach((c) => c.destroy()); charts.length = 0;
  const view = document.getElementById("view"), m = d.months || [];
  if (!m.length) { view.innerHTML = `<div class="panel"><h3>Brand: awaiting first run</h3></div>`; return; }
  const by = Object.fromEntries(m.map((x) => [x.period, x]));
  const lyOf = (x) => x ? by[`${+x.period.slice(0, 4) - 1}${x.period.slice(4)}`] || null : null;
  const v = (x, k, f = "impressions") => x && x[k] ? x[k][f] : null;
  const last = m[m.length - 1], ly = lyOf(last);
  const yoy = (x, k, f, lbl = "YoY") => { const l = lyOf(x); return l && v(l, k, f) ? rdPct(v(x, k, f), v(l, k, f), lbl) : `<span class="d flat">No year-earlier month</span>`; };

  // school years run Aug–Jul; the chart lays this one over last
  const syOf = (p) => +p.slice(5) >= 8 ? +p.slice(0, 4) : +p.slice(0, 4) - 1;
  const cur = syOf(last.period), MM = ["08", "09", "10", "11", "12", "01", "02", "03", "04", "05", "06", "07"];
  const syData = (y) => MM.map((mm) => v(by[`${+mm >= 8 ? y : y + 1}-${mm}`], "brand"));
  const syName = (y) => `${y}–${String(y + 1).slice(2)}`;
  const monthName = (x) => new Date(x.period + "-15T12:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

  const pB = ly && v(ly, "brand") ? Math.round((v(last, "brand") - v(ly, "brand")) / v(ly, "brand") * 100) : null;
  const read = `Google showed inquired.com ${fmtN(v(last, "brand"))} times in ${monthName(last)} for searches that name us${pB != null ? `, ${pB >= 0 ? "up" : "down"} ${Math.abs(pB)}% from ${monthName(ly)}` : ""}. Inkwell searches: ${fmtN(v(last, "inkwell"))}${ly && v(ly, "inkwell") ? `, against ${fmtN(v(ly, "inkwell"))} a year earlier` : ` (Inkwell had almost no searches a year earlier)`}.`;

  const rows = m.slice().reverse().map((x) => `<tr><td>${x.label}${x.partial_days ? ` <span class="muted">${x.partial_days} days</span>` : ""}</td><td class="num">${fmtN(v(x, "brand"))}</td><td class="num">${lyOf(x) ? yoy(x, "brand", "impressions", "") : `<span class="muted">—</span>`}</td><td class="num">${fmtN(v(x, "brand", "clicks"))}</td><td class="num">${fmtN(v(x, "inkwell"))}</td><td class="num">${fmtN(v(x, "inkwell", "clicks"))}</td></tr>`).join("");
  const RX = ["Brand pattern", "Careers and jobs", "Inkwell searches"];
  const how = (d.measured || []).length ? `<table class="cp-tbl"><tbody>${d.measured.map((r) => `<tr><td><b>${escapeHtml(r.item)}</b></td><td>${RX.includes(r.item) ? `<code style="word-break:break-all">${escapeHtml(r.detail)}</code>` : escapeHtml(r.detail)}</td></tr>`).join("")}</tbody></table>` : "";

  view.innerHTML = `<div class="rd">
    ${rdTier(1, "Brand searches", `${monthName(last)}, compared with the same month a year earlier`)}
    <p class="cap" style="margin:0 0 12px">${read}</p>
    <div class="rd-grid g3">
      ${rdKpi({ label: "inquirED brand searches", value: fmtN(v(last, "brand")), delta: yoy(last, "brand", "impressions"), cmp: ly ? `vs ${fmtN(v(ly, "brand"))}` : "", cap: "Times Google showed inquired.com for a search that names us" })}
      ${rdKpi({ label: "Brand search clicks", value: fmtN(v(last, "brand", "clicks")), delta: yoy(last, "brand", "clicks"), cmp: ly ? `vs ${fmtN(v(ly, "brand", "clicks"))}` : "", cap: "Clicks fall when Google answers on the results page, so searches lead" })}
      ${rdKpi({ label: "Inkwell searches", value: fmtN(v(last, "inkwell")), delta: yoy(last, "inkwell", "impressions"), cmp: ly && v(ly, "inkwell") ? `vs ${fmtN(v(ly, "inkwell"))}` : "", cap: `${fmtN(v(last, "inkwell", "clicks"))} clicks · plain “inkwell” is left out` })}
    </div>
    <div class="rd-grid g2" style="margin-top:12px">
      <div class="rd-card"><div class="eyebrow">Brand searches by month, school year ${syName(cur)} against ${syName(cur - 1)}</div><div class="chartbox"><canvas id="brSy"></canvas></div></div>
      <div class="rd-card"><div class="eyebrow">Inkwell searches by month</div><div class="chartbox"><canvas id="brInk"></canvas></div></div>
    </div>
    ${rdTier(2, "Every month", "The long-term record: Search Console keeps only 16 months")}
    <div class="rd-card"><table class="cp-tbl"><thead><tr><th>Month</th><th class="num">Brand searches</th><th class="num">Change from a year earlier</th><th class="num">Brand clicks</th><th class="num">Inkwell searches</th><th class="num">Inkwell clicks</th></tr></thead><tbody>${rows}</tbody></table></div>
    ${rdAbout("How it's measured", how)}
  </div>`;

  mkChart("brSy", { type: "line", data: { labels: MM.map((mm) => new Date(`2000-${mm}-15T12:00:00Z`).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })), datasets: [
      { label: syName(cur), data: syData(cur), borderColor: IJ, backgroundColor: "rgba(20,71,69,0.08)", fill: true, tension: 0.3, borderWidth: 2.5, pointRadius: 3, pointBackgroundColor: IJ, spanGaps: false },
      { label: syName(cur - 1), data: syData(cur - 1), borderColor: GREY, borderDash: [5, 4], borderWidth: 2, pointRadius: 2, pointBackgroundColor: GREY, tension: 0.3, rdNoLabel: true }] },
    options: { maintainAspectRatio: false, layout: { padding: { top: 16 } }, plugins: { legend: { display: true, position: "bottom", labels: { boxWidth: 14 } }, rdLabels: { on: true, fmt: (n) => n >= 1000 ? (n / 1000).toFixed(1) + "K" : n } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { maxTicksLimit: 5 } } } } });
  mkChart("brInk", { type: "bar", data: { labels: m.map((x) => x.label.replace(" 20", " ’")), datasets: [{ data: m.map((x) => v(x, "inkwell")), backgroundColor: "#63245F", borderRadius: 3 }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { maxTicksLimit: 5 } } } } });
  renderPaidVideo();
}

// Paid video views under the Brand tab (data/paid-video.json, scripts/paid_video.py). Loaded on its own, so the tab still draws without it.
async function renderPaidVideo() {
  let pv = null;
  try { const r = await fetch("data/paid-video.json", { cache: "no-store" }); if (r.ok) pv = await r.json(); } catch (e) {}
  const host = document.querySelector("#view .rd");
  const all = pv ? pv.months || [] : [], li = all.filter((x) => x.linkedin), yt = all.filter((x) => x.youtube);
  if (!host || (!li.length && !yt.length)) return;
  const lab = (x) => new Date(x.period + "-15T12:00:00Z").toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
  const short = (x) => lab(x).replace(" 20", " ’");
  const camps = (o) => o.campaigns.map((c) => `${escapeHtml(c.name)}: ${fmtN(c.views)}`).join("; ");
  const lastLi = li[li.length - 1], lastYt = yt[yt.length - 1];
  const sec = document.createElement("div");
  sec.innerHTML = `${rdTier(3, "Paid video views", "LinkedIn video ads and Google Ads (Performance Max) video views by month.")}
    <div class="rd-grid g3">
      ${lastLi ? rdKpi({ label: `LinkedIn video views, ${lab(lastLi)}`, value: fmtN(lastLi.linkedin.views), cap: `${fmtN(lastLi.linkedin.impressions)} impressions · ${camps(lastLi.linkedin)}` }) : ""}
      ${lastYt ? rdKpi({ label: `Google Ads video views, ${lab(lastYt)}`, value: fmtN(lastYt.youtube.views), cap: `${fmtN(lastYt.youtube.impressions)} impressions · ${camps(lastYt.youtube)}` }) : rdKpi({ label: "Google Ads video views", value: "—", cap: "Not pulled yet" })}
    </div>
    <div class="rd-grid g2" style="margin-top:12px">
      ${li.length ? `<div class="rd-card"><div class="eyebrow">LinkedIn video views by month</div><div class="chartbox sm"><canvas id="brLi"></canvas></div></div>` : ""}
      ${yt.length ? `<div class="rd-card"><div class="eyebrow">Google Ads video views by month</div><div class="chartbox sm"><canvas id="brYt"></canvas></div></div>` : ""}
    </div>
    ${rdAbout("Where these come from", `<p>LinkedIn: Marketing API, adAnalytics (video views), ad account 508696656, monthly and by campaign. Google Ads: Google Ads API, metrics.video_trueview_views, monthly and by campaign. Both pulled ${escapeHtml(pv.updated)} by scripts/paid_video.py. Months with no video views have no bar. The Google Ads campaigns are Performance Max, which serve across YouTube and other Google placements, so these are not views of a single YouTube video campaign.</p>`)}`;
  host.appendChild(sec);
  const bar = (id, ms, key, color) => mkChart(id, { type: "bar", data: { labels: ms.map(short), datasets: [{ data: ms.map((x) => x[key].views), backgroundColor: color, borderRadius: 3 }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { maxTicksLimit: 5 } } } } });
  if (li.length) bar("brLi", li, "linkedin", "#144745");
  if (yt.length) bar("brYt", yt, "youtube", "#d97b29");
}

function renderSearch(d) {
  charts.forEach((c) => c.destroy()); charts.length = 0;
  const view = document.getElementById("view");
  const p = d.paid, o = d.organic, ov = d.overlap || {}, plan = d.plan || { items: [] };
  if (!p && !o) { view.innerHTML = `<div class="panel"><h3>Search: awaiting first run</h3></div>`; return; }
  const pw = p ? `${p.window.start} to ${p.window.end}` : "", ow = o ? `${o.window.start} to ${o.window.end}` : "";
  const nbShare = p && p.conversions ? p.brand.conversions / p.conversions : null;
  const open = plan.items.filter((i) => i.status !== "done");
  const verdict = [
    p ? `Google Ads spent ${usd(p.spend)} over ${p.window.days} days for ${fmtN(Math.round(p.conversions))} conversions; ${srPct(nbShare)} of them came from the brand campaign, from people already searching for inquirED.` : "",
    p ? `Without brand, a conversion cost ${usd(p.nonbrand.cpa)}, and ${srPct(p.zero_conv_term_share)} of search-term spend converted nothing.` : "",
    o ? `Organic search brought ${fmtN(o.nonbrand_clicks)} non-brand clicks in the same stretch.` : "",
    open.length ? `${open.length} plan items are open. ${plan.phase || ""}` : "",
  ].filter(Boolean).join(" ");

  const statusChip = (s) => `<span class="sr-chip sr-st-${s}">${s}</span>`;
  const tierChip = (t) => `<span class="sr-chip sr-t-${t}" title="${SR_TIER[t] || ""}">${t}</span>`;
  const planRows = plan.items.map((i) => `<tr><td>${srEsc(i.id)}</td><td>${tierChip(i.tier)}</td><td><strong>${srEsc(i.title)}</strong><div class="muted">${srEsc(i.detail || "")}</div></td><td>${srEsc(i.campaign)}</td><td>${statusChip(i.status)}${i.decided ? `<div class="muted">${i.decided}</div>` : ""}${i.follow_up ? `<div class="muted">Check ${i.follow_up}</div>` : ""}</td></tr>`).join("");

  const sev = { high: 0, medium: 1, low: 2 };
  const finds = p ? [...p.findings].sort((a, b) => sev[a.severity] - sev[b.severity] || (b.dollars || 0) - (a.dollars || 0)) : [];
  const findRows = finds.map((f) => `<details class="ss-drill"><summary><span class="sr-chip sr-sev-${f.severity}">${f.severity}</span> ${srEsc(f.finding)}${f.dollars ? ` <span class="muted">${usd(f.dollars)} at stake</span>` : ""}</summary>
      ${f.evidence.length ? `<ul class="sr-ev">${f.evidence.map((e) => `<li>${srEsc(e)}</li>`).join("")}</ul>` : ""}</details>`).join("");

  const campRows = p ? p.campaigns.map((c) => `<tr${c.product === "Brand" ? ' class="sr-brand"' : ""}><td>${srEsc(c.name)}</td><td>${c.product}</td><td>${c.type === "PERFORMANCE_MAX" ? "PMax" : "Search"}</td><td class="num">${usd(c.spend)}</td><td class="num">${fmtN(c.clicks)}</td><td class="num">${c.conversions}</td><td class="num">${usd(c.cpa)}</td><td class="num">${c.budget_lost_is == null ? "—" : srPct(c.budget_lost_is)}</td></tr>`).join("") : "";
  const imp = p ? Object.entries(p.hubspot_imports || {}).map(([k, v]) => `${k} ${fmtN(v)}`).join(" · ") : "";

  const qRows = (list, cols) => list && list.length ? list.map((r) => `<tr>${cols.map((c) => `<td class="${c.num ? "num" : ""}">${c.f(r)}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${cols.length}" class="muted">None this run.</td></tr>`;
  const th = (cols) => `<thead><tr>${cols.map((c) => `<th class="${c.num ? "num" : ""}">${c.h}</th>`).join("")}</tr></thead>`;
  const qCols = [{ h: "Query", f: (r) => srEsc(r.query) }, { h: "Clicks", num: 1, f: (r) => fmtN(r.clicks) }, { h: "Impressions", num: 1, f: (r) => fmtN(r.impressions) }, { h: "Avg position", num: 1, f: (r) => r.position }];
  const pgCols = [{ h: "Page", f: (r) => `<a href="https://www.inquired.com${r.page}" target="_blank" rel="noopener">${srEsc(r.page)}</a>` }, { h: "Clicks", num: 1, f: (r) => fmtN(r.clicks) }, { h: "Impressions", num: 1, f: (r) => fmtN(r.impressions) }, { h: "Avg position", num: 1, f: (r) => r.position }];
  const bothCols = [{ h: "Search", f: (r) => srEsc(r.term) }, { h: "Paid cost", num: 1, f: (r) => usd(r.paid_cost) }, { h: "Paid conv.", num: 1, f: (r) => r.paid_conv }, { h: "Organic position", num: 1, f: (r) => r.organic_position }, { h: "Organic clicks", num: 1, f: (r) => fmtN(r.organic_clicks) }];
  const gapCols = [{ h: "Search", f: (r) => srEsc(r.term) }, { h: "Paid cost", num: 1, f: (r) => usd(r.paid_cost) }, { h: "Paid conv.", num: 1, f: (r) => r.paid_conv }, { h: "Organic position", num: 1, f: (r) => r.organic_position ?? "Not ranking" }];
  const sem = o && o.semrush;
  const T = plan.targets || {}, tp = !!plan.targets_status && /proposed/i.test(plan.targets_status);
  const yoy = o && o.nonbrand_clicks_last_year ? o.nonbrand_clicks / o.nonbrand_clicks_last_year - 1 : null;
  const c = d.crm, g = d.guide;

  const gx = d.ga4, bw = p && p.brand_watch, kwd = p && p.keywords;
  const bwDone = bw ? bw.filter((w) => w.complete) : [];
  const bwLast = bwDone.length ? bwDone[bwDone.length - 1] : null, bwPrev = bwDone.length > 1 ? bwDone[bwDone.length - 2] : null;
  const usd2 = (v) => "$" + Number(v).toFixed(2);
  const bwText = bwLast ? `In the week of ${bwLast.week}, brand search cost ${bwLast.cpc == null ? "n/a" : usd2(bwLast.cpc)} per click and showed on ${bwLast.impression_share == null ? "an unknown share" : srPct(bwLast.impression_share)} of eligible searches${bwPrev && bwPrev.impression_share != null && bwLast.impression_share != null ? ` (${srPct(bwPrev.impression_share)} the week before)` : ""}. ${bwLast.rank_lost_is ? `${srPct(bwLast.rank_lost_is)} was lost to ad rank` : ""}${bwLast.rank_lost_is && bwLast.budget_lost_is ? " and " : ""}${bwLast.budget_lost_is ? `${srPct(bwLast.budget_lost_is)} to budget` : ""}${bwLast.rank_lost_is || bwLast.budget_lost_is ? "." : ""}` : "";
  const brandPanel = bw && bw.length ? `<div class="panel"><h3>Brand search watch</h3>
      <p class="insight">${bwText} Brand search is where competitors can bid on our name, so a falling impression share is the early warning.</p>
      <canvas id="srBrandWatch" height="90"></canvas>
      ${srSrc(`Google Ads API (campaign report, segments.week, Search campaigns named Brand). Impression share is weighted by impressions across brand campaigns. The latest week is partial until Sunday. Pulled ${d.paid_updated}.`)}</div>` : "";
  const ck = d.crm_keywords, ckMap = ck ? Object.fromEntries(ck.rows.map((r) => [r.keyword, r])) : {};
  const rate = (a, b) => (b ? srPct(a / b) : "n/a");
  const ckCols = [{ h: "Keyword", f: (r) => srEsc(r.keyword) }, { h: "Contacts", num: 1, f: (r) => fmtN(r.contacts) }, { h: "MQL", num: 1, f: (r) => fmtN(r.mql) },
    { h: "MQL rate", num: 1, f: (r) => rate(r.mql, r.contacts) }, { h: "SQL", num: 1, f: (r) => fmtN(r.sql) }, { h: "SQL rate", num: 1, f: (r) => rate(r.sql, r.contacts) },
    ...(gx && gx.keywords ? [{ h: "Site engaged", num: 1, f: (r) => { const k = gx.keywords[r.keyword]; return k && k.engagement_rate != null ? srPct(k.engagement_rate) : "n/a"; } }] : [])];
  const kwCols = [{ h: "Keyword", f: (r) => srEsc(r.keyword) }, { h: "Product", f: (r) => srEsc(r.product) }, { h: "Match", f: (r) => srEsc(r.match) },
    { h: "Quality score", num: 1, f: (r) => r.quality_score == null ? "n/a" : r.quality_score }, { h: "Spend", num: 1, f: (r) => usd(r.spend) },
    { h: "Clicks", num: 1, f: (r) => fmtN(r.clicks) }, { h: "Conv.", num: 1, f: (r) => r.conversions }, { h: "Cost/conv.", num: 1, f: (r) => r.cpa == null ? "none" : usd(r.cpa) },
    ...(gx && gx.keywords ? [{ h: "Site sessions", num: 1, f: (r) => { const k = gx.keywords[r.keyword]; return k ? fmtN(k.sessions) : "n/a"; } },
      { h: "Engaged", num: 1, f: (r) => { const k = gx.keywords[r.keyword]; return k && k.engagement_rate != null ? srPct(k.engagement_rate) : "n/a"; } }] : []),
    ...(ck ? [{ h: "Contacts", num: 1, f: (r) => { const k = ckMap[r.keyword]; return k ? fmtN(k.contacts) : "0"; } },
      { h: "MQL", num: 1, f: (r) => { const k = ckMap[r.keyword]; return k ? fmtN(k.mql) : "0"; } },
      { h: "SQL", num: 1, f: (r) => { const k = ckMap[r.keyword]; return k ? fmtN(k.sql) : "0"; } }] : [])];
  const kwPanel = kwd && kwd.rows.length ? `<div class="panel"><h3>Non-brand keywords, last ${p.window.days} days</h3>
      <p class="insight">The top ${kwd.rows.length} of ${fmtN(kwd.total_keywords)} non-brand keywords by spend, ${usd(kwd.shown_spend)} of ${usd(kwd.total_spend)}. Brand keywords are left out.</p>
      <table class="cp-tbl">${th(kwCols)}<tbody>${qRows(kwd.rows, kwCols)}</tbody></table>
      ${srSrc(`Google Ads API (keyword report), ${pw}, pulled ${d.paid_updated}. Keywords with the same text in more than one campaign are combined; quality score is the average.${gx && gx.keywords ? ` Site sessions and engagement come from Google Analytics 4 (${gx.window.start} to ${gx.window.end}, matched on keyword text).` : ""}${ck ? ` Contacts, MQL and SQL come from HubSpot (original source drill-down 2, contacts created ${ck.window.start} to ${ck.window.end}, so a longer window than the spend), pulled ${ck.pulled}.` : ""}`)}</div>` : "";
  const ckPanel = ck ? `<div class="panel"><h3>Search keywords in HubSpot</h3>
      <p class="insight">${fmtN(ck.contacts)} contacts came in from Google Ads over the year, and ${fmtN(ck.mql)} reached MQL and ${fmtN(ck.sql)} reached SQL. ${(() => { const nk = ck.rows.find((r) => r.keyword === "(no keyword recorded)"); return nk ? `${fmtN(nk.contacts)} of them have no keyword recorded.` : ""; })()}</p>
      <table class="cp-tbl">${th(ckCols)}<tbody>${qRows(ck.rows.slice(0, 25), ckCols)}</tbody></table>
      ${srSrc(`HubSpot CRM (contacts by original source = paid search, grouped by original source drill-down 2, which carries the keyword; lifecycle "date entered" fields), contacts created ${ck.window.start} to ${ck.window.end}, pulled ${ck.pulled}. The top 25 of ${fmtN(ck.rows.length)} keywords by contacts. "Reached" counts anyone who ever entered the stage. The keyword is the one that brought the first visit, and a contact's school or district may already be a customer.`)}</div>` : "";
  const ga4Panel = gx ? `<div class="panel"><h3>Site sessions: Inkwell and Inquiry Journeys pages</h3>
      <p class="insight">${(() => { const t = Object.fromEntries(gx.section_totals.map((x) => [x.key, x])); return `Over ${gx.window.days} days, Inkwell pages had ${fmtN(t.ela.sessions)} sessions and Inquiry Journeys and social studies pages had ${fmtN(t.ss.sessions)}. Of the paid search sessions, ${gx.paid_by_product.filter((x) => x.product === "Inkwell" || x.product === "Inquiry Journeys").map((x) => `${fmtN(x.sessions)} were from ${x.product} campaigns (${x.engagement_rate == null ? "n/a" : srPct(x.engagement_rate)} engaged)`).join(" and ")}.`; })()}</p>
      <canvas id="srSections" height="90"></canvas>
      <h4>Paid search sessions by product</h4>
      <table class="cp-tbl"><thead><tr><th>Product</th><th class="num">Sessions</th><th class="num">Engagement rate</th><th class="num">Key events</th></tr></thead><tbody>${gx.paid_by_product.map((x) => `<tr><td>${srEsc(x.product)}</td><td class="num">${fmtN(x.sessions)}</td><td class="num">${x.engagement_rate == null ? "n/a" : srPct(x.engagement_rate)}</td><td class="num">${fmtN(x.key_events)}</td></tr>`).join("")}</tbody></table>
      <p class="muted">Read engagement rate with care: it runs high on pages where a key event fires as soon as the page loads (for example some Inkwell landing pages), so compare products by key events as well.</p>
      ${srSrc(`Google Analytics 4 (property ${srEsc(gx.property)}), pages grouped by landing page path (Inkwell: /integrated-ela-curriculum and /learn/inkwell; Inquiry Journeys: /inquiry-based-social-studies, /learn/inquiry-journeys and the social studies implementation brief), paid sessions grouped by Google Ads campaign name. ${gx.window.start} to ${gx.window.end}, pulled ${d.ga4_updated}. The latest week is partial until Sunday.`)}</div>` : "";

  view.innerHTML = `
    <div class="panel insight"><strong>Where search stands:</strong> ${verdict}</div>
    ${(() => { const al = d.alerts || {}; const sec = (k, t) => (al[k] || []).length ? `<div class="sr-al sr-al-${k}"><h4>${t}</h4><ul>${al[k].map((x) => `<li>${srEsc(x)}</li>`).join("")}</ul></div>` : "";
      const body = sec("alarms", "Needs a look") + sec("wins", "Good news") + sec("due", "Due this week");
      return `<div class="panel"><h3>This week</h3>${body || `<p class="muted">Nothing due, no alarms. Next check: Monday.</p>`}${srSrc(`scripts/search_alerts.py, ${srEsc(al.computed || "not run yet")}: follow-ups and review dates from data/search-changes.json; alarms and wins from this tab's numbers against last week.`)}</div>`; })()}
    <div class="cards">
      ${p ? card("Ad spend", usd(p.spend), srTarget(T.spend_90d, p.spend, tp), `${p.window.days} days · ${pw}`) : ""}
      ${p ? card("Non-brand cost per conversion", usd(p.nonbrand.cpa), srTarget(T.nonbrand_cpa, p.nonbrand.cpa, tp), `${usd(p.nonbrand.spend)} for ${Math.round(p.nonbrand.conversions)} conversions`) : ""}
      ${p ? card("Brand share of conversions", srPct(nbShare), srTarget(T.brand_share, nbShare, tp), `${Math.round(p.brand.conversions)} brand conversions for ${usd(p.brand.spend)}`) : ""}
      ${o ? card("Organic non-brand clicks", fmtN(o.nonbrand_clicks), srTarget(T.organic_nonbrand_yoy, yoy, tp), `${yoy == null ? "" : `${yoy >= 0 ? "Up" : "Down"} ${srPct(Math.abs(yoy))} on the same 90 days last year · `}${fmtN(o.brand_clicks)} more on brand searches`) : ""}
      ${sem ? card("Tracked keywords in the top 10", `${fmtN(sem.top10)} of ${fmtN(sem.tracked)}`, srTarget(T.keywords_top10, sem.top10, tp), `Semrush · ${sem.period}`) : ""}
    </div>
    ${tp ? `<p class="muted sr-tnote">${srEsc(plan.targets_status)} Hover a target to see why it was set.</p>` : ""}

    ${c ? `<div class="panel"><h3>Where Google Ads contacts end up in HubSpot</h3>
      <p class="insight">${fmtN(c.contacts)} contacts came in from Google Ads between ${c.window.start} and ${c.window.end}. ${fmtN(c.reached.mql)} reached MQL and ${fmtN(c.reached.customer)} reached customer. Deals created in that year on those contacts: ${c.deals.won.count} won (${usd(c.deals.won.amount)}), ${c.deals.open.count} open (${usd(c.deals.open.amount)}) and ${c.deals.lost.count} lost.</p>
      ${srFunnel(c)}
      <div><h4>Current stage by Google Ads campaign</h4><table class="cp-tbl"><thead><tr><th>Campaign</th><th class="num">Lead</th><th class="num">MQL</th><th class="num">Opp.</th><th class="num">Customer</th></tr></thead>
        <tbody>${c.by_campaign.map((r) => { const lid = (plan.hubspot_lists || {})[r.source.replace(/ \(before Sonar\)$/, "")]; return `<tr><td>${lid ? `<a href="https://app.hubspot.com/contacts/4451852/objectLists/${lid}/filters" target="_blank" rel="noopener" title="Open this campaign's contacts in HubSpot">${srEsc(r.source)} ↗</a>` : srEsc(r.source)}</td><td class="num">${r.lead}</td><td class="num">${r.mql}</td><td class="num">${r.opportunity}</td><td class="num">${r.customer}</td></tr>`; }).join("")}</tbody></table>
        <p class="muted">Each campaign opens its HubSpot list (dynamic, last 365 days) for spot-checking contacts.</p></div>
      <p class="muted">Read with care: a contact counts as "customer" when their school or district is a customer, so some were customers before they clicked (seven came through brand search). Deals are associated with these contacts, not proven to come from the ad. Most opportunities and customers so far came from the older social studies campaign (14 of 15 opportunities, 16 of 26 customers); the Sonar campaigns started in April 2026, and district deals take months.</p>
      ${srSrc(`HubSpot CRM (contacts by original source = paid search, Google Ads campaign drill-down; lifecycle "date entered" fields; associated deals), pulled ${c.pulled}. ${srEsc(c.definition)}`)}</div>` : ""}

    <div class="panel"><h3>Plan: ${srEsc(plan.proposal || "")}</h3>
      <p class="insight">${srEsc(plan.phase || "")} Green changes are low risk to bidding. Yellow is one change per campaign, then 14 days. Red is one change at a time in the whole account, because changing conversion goals or bidding resets Google's learning.</p>
      <table class="cp-tbl sr-plan"><thead><tr><th>#</th><th>Tier</th><th>Change</th><th>Where</th><th>Status</th></tr></thead><tbody>${planRows}</tbody></table>
      ${srSrc("data/search-plan.json, kept by the google-ads-advisor skill from each written proposal. Changes are made by hand in Google Ads after Kelsey approves them.")}</div>

    ${p ? `<div class="panel"><h3>Google Ads by week</h3><canvas id="srPaidWeeks" height="100"></canvas>
      ${srSrc(`Google Ads API (campaign report, segments.week), pulled ${d.paid_updated}. The latest week is partial until Sunday.`)}</div>

    <div class="panel"><h3>Campaigns, last ${p.window.days} days</h3>
      <table class="cp-tbl"><thead><tr><th>Campaign</th><th>Product</th><th>Type</th><th class="num">Spend</th><th class="num">Clicks</th><th class="num">Conv.</th><th class="num">Cost/conv.</th><th class="num">Lost to budget</th></tr></thead><tbody>${campRows}</tbody></table>
      <p class="muted">"Lost to budget" is the share of eligible ad impressions missed because the daily budget ran out (Search only). HubSpot imports into Google Ads (tracked, not bid on) over the same window: ${imp || "none"}.</p>
      ${srSrc(`Google Ads API (campaign report and conversion actions), ${pw}, pulled ${d.paid_updated}.`)}</div>

    ${brandPanel}
    ${kwPanel}

    <div class="panel"><h3>Audit findings</h3>
      <p class="insight">The advisor's checks, rerun every Monday. ${p.changes_30d} changes were made in the account in the last 30 days.</p>
      ${findRows}
      ${srSrc(`google-ads-advisor audit (growth-marketing plugin, scripts/gads.py), read-only, ${pw}, run ${d.paid_updated}.`)}</div>` : ""}

    ${ckPanel}
    ${ga4Panel}

    ${o ? `<div class="panel"><h3>Organic search by week</h3><canvas id="srOrgWeeks" height="100"></canvas>
      ${srSrc(`Google Search Console (${o.site}, Search Analytics by date; brand = inquirED and product-name queries), pulled ${d.organic_updated}. Google finalizes the last 2–3 days late.`)}</div>

    <div class="panel"><h3>Paid and organic together</h3>
      <div class="grid2">
        <div><h4>Searches we pay for and already rank top 3</h4><p class="muted">Possible savings: the organic listing may win these clicks for free.</p>
          <table class="cp-tbl">${th(bothCols)}<tbody>${qRows(ov.paid_and_top3, bothCols)}</tbody></table></div>
        <div><h4>Searches that convert on paid but don't rank organically</h4><p class="muted">Content ideas. Leaves out competitor, grades 6+ and non-buyer searches.</p>
          <table class="cp-tbl">${th(gapCols)}<tbody>${qRows(ov.converting_without_rank, gapCols)}</tbody></table></div>
      </div>
      ${srSrc(`Google Ads search-terms report matched to Search Console queries, ${pw}. Non-brand only.`)}</div>

    <div class="panel"><h3>Organic detail, last ${o.window.days} days</h3>
      <div class="grid2">
        <div><h4>Top non-brand queries</h4><table class="cp-tbl">${th(qCols)}<tbody>${qRows(o.top_queries, qCols)}</tbody></table></div>
        <div><h4>Curriculum queries close to page one</h4><p class="muted">Average position 4–15, most impressions first.</p><table class="cp-tbl">${th(qCols)}<tbody>${qRows(o.near_page_one, qCols)}</tbody></table></div>
      </div>
      <h4>Top landing pages from search</h4><table class="cp-tbl">${th(pgCols)}<tbody>${qRows(o.top_pages, pgCols)}</tbody></table>
      ${sem ? `<h4>Semrush tracked keywords by topic (${sem.period})</h4><table class="cp-tbl"><thead><tr><th>Topic</th><th class="num">Tracked</th><th class="num">Top 10</th></tr></thead><tbody>${sem.topics.map((t) => `<tr><td>${srEsc(t.topic)}</td><td class="num">${t.tracked}</td><td class="num">${t.top10}</td></tr>`).join("")}</tbody></table>` : ""}
      ${srSrc(`Google Search Console (${o.site}), ${ow} (last year: ${o.last_year_window ? `${o.last_year_window.start} to ${o.last_year_window.end}` : "n/a"}), pulled ${d.organic_updated}${sem ? `; Semrush Position Tracking via the monthly digest (data/monthly-digest.json, ${sem.period})` : ""}.`)}</div>` : ""}

    ${g ? `<div class="panel"><h3>Google Ads: what to know</h3>
      <h4>How often to look, and what to do</h4>
      <table class="cp-tbl sr-plan"><thead><tr><th>When</th><th>What</th><th>Who</th></tr></thead><tbody>${g.cadence.map((r) => `<tr><td><strong>${srEsc(r.when)}</strong></td><td>${srEsc(r.what)}</td><td>${srEsc(r.who)}</td></tr>`).join("")}</tbody></table>
      ${g.sections.map((sec) => `<details class="ss-drill"><summary>${srEsc(sec.title)}</summary><ul class="sr-ev">${sec.points.map((pt) => `<li>${srEsc(pt)}</li>`).join("")}</ul></details>`).join("")}
      ${srSrc(`data/search-guide.json, written with the google-ads-advisor skill's guardrails (Google Ads help: learning period, conversion goals, auto-apply), updated ${g.updated}.`)}</div>` : ""}`;

  if (p) mkChart("srPaidWeeks", { type: "bar", data: { labels: p.weeks.map((w) => w.week + (w.complete === false ? " (partial)" : "")), datasets: [
    { type: "line", label: "Spend ($)", data: p.weeks.map((w) => w.spend), borderColor: "#5B5A9E", backgroundColor: "#5B5A9E", yAxisID: "y1", tension: 0.2 },
    { label: "Non-brand conversions", data: p.weeks.map((w) => w.nonbrand_conv), backgroundColor: "#144745", stack: "c" },
    { label: "Brand conversions", data: p.weeks.map((w) => w.brand_conv), backgroundColor: "rgba(20,71,69,0.30)", stack: "c" },
  ] }, options: { plugins: { legend: { position: "bottom" } }, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true, title: { display: true, text: "Conversions" } }, y1: { beginAtZero: true, position: "right", grid: { drawOnChartArea: false }, title: { display: true, text: "Spend" } } } } });
  if (bw && bw.length) mkChart("srBrandWatch", { type: "line", data: { labels: bw.map((w) => w.week + (w.complete ? "" : " (partial)")), datasets: [
    { label: "Cost per click ($)", data: bw.map((w) => w.cpc), borderColor: "#5B5A9E", backgroundColor: "#5B5A9E", yAxisID: "y", tension: 0.2 },
    { label: "Impression share", data: bw.map((w) => w.impression_share == null ? null : Math.round(w.impression_share * 1000) / 10), borderColor: "#144745", backgroundColor: "#144745", yAxisID: "y1", tension: 0.2 },
  ] }, options: { plugins: { legend: { position: "bottom" } }, scales: { y: { beginAtZero: true, title: { display: true, text: "Cost per click ($)" } }, y1: { min: 0, max: 100, position: "right", grid: { drawOnChartArea: false }, title: { display: true, text: "Impression share (%)" } } } } });
  if (gx) mkChart("srSections", { type: "bar", data: { labels: gx.weeks.map((w) => w.week + (w.complete ? "" : " (partial)")), datasets: [
    { label: "Inkwell pages", data: gx.weeks.map((w) => w.ela), backgroundColor: "#144745" },
    { label: "Inquiry Journeys and social studies pages", data: gx.weeks.map((w) => w.ss), backgroundColor: "#5B5A9E" },
  ] }, options: { plugins: { legend: { position: "bottom" } }, scales: { y: { beginAtZero: true, title: { display: true, text: "Sessions" } } } } });
  if (o) mkChart("srOrgWeeks", { type: "bar", data: { labels: o.weeks.map((w) => w.week + (w.complete ? "" : " (partial)")), datasets: [
    { label: "Non-brand clicks", data: o.weeks.map((w) => w.nonbrand_clicks), backgroundColor: "#144745", stack: "o" },
    { label: "Brand clicks", data: o.weeks.map((w) => w.clicks - w.nonbrand_clicks), backgroundColor: "rgba(20,71,69,0.30)", stack: "o" },
  ] }, options: { plugins: { legend: { position: "bottom" } }, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true, title: { display: true, text: "Clicks" } } } } });
}

// ---- definitions tab ----
function renderDefinitions(d) {
  charts.forEach((c) => c.destroy()); charts.length = 0;
  document.getElementById("view").innerHTML = `
    ${renderPipelineStructure(d.pipeline_structure)}
    <div class="panel glossary">
      ${d.intro ? `<p class="insight">${d.intro}</p>` : ""}
      ${(d.sections || []).map((s) => `<h3>${s.heading}</h3><dl>${s.terms.map((t) => `<dt>${t.term}</dt><dd>${t.def}</dd>`).join("")}</dl>`).join("")}
    </div>`;
}

// ---- Pipeline & CRM Structure — visual Source of Truth (Definitions tab) ----
function poStageSVG(stages) {
  if (!stages || !stages.length) return "";
  const w = 148, h = 64, gap = 10, pad = 16;
  const totalW = stages.length * w + (stages.length - 1) * gap + pad * 2;
  const boxes = stages.map((s, i) => {
    const x = pad + i * (w + gap);
    const active = s.in_pipeline !== false;
    const fill = active ? "var(--iq-green)" : "var(--surface)";
    const stroke = active ? "var(--iq-green)" : "var(--line)";
    const textFill = active ? "#fff" : "var(--muted)";
    const label = s.name.length > 14 ? s.name.replace(" / ", " /\n") : s.name;
    const lines = label.split("\n");
    const lineY = lines.length > 1 ? [h/2 - 6, h/2 + 10] : [h/2 + 5];
    const textEls = lines.map((ln, li) => `<text x="${x + w/2}" y="${lineY[li]}" text-anchor="middle" font-size="12" font-weight="700" fill="${textFill}" font-family="var(--font)">${ln}</text>`).join("");
    const arrow = i < stages.length - 1 ? `<text x="${x + w + gap/2}" y="${h/2 + 5}" text-anchor="middle" font-size="16" fill="var(--muted)">→</text>` : "";
    const startFlag = s.start ? `<text x="${x + w/2}" y="${h + 16}" text-anchor="middle" font-size="10" font-weight="700" fill="var(--iq-green)">▲ pipeline starts</text>` : "";
    return `<g>
      <rect x="${x}" y="0" width="${w}" height="${h}" rx="10" fill="${fill}" stroke="${stroke}" stroke-width="1.5" stroke-dasharray="${active ? "0" : "4,3"}" />
      ${textEls}
      ${arrow}
      ${startFlag}
    </g>`;
  }).join("");
  return `<div class="po-stage-scroll"><svg viewBox="0 0 ${totalW} 90" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;display:block;min-width:340px;">${boxes}</svg></div>`;
}

function poPipelineCard(p, kind) {
  return `<div class="po-card po-card-${kind}">
    <div class="po-card-name">${p.name}</div>
    <div class="po-card-id">${p.id}</div>
    <div class="po-card-note">${p.note || ""}</div>
  </div>`;
}

function renderPipelineStructure(ps) {
  if (!ps) return "";
  const pl = ps.pipelines || {};
  const fp = ps.forecast_plan || {};
  return `
  <div class="panel po-panel">
    <h3>📍 Pipeline &amp; CRM structure — Source of Truth <span class="muted" style="font-weight:400;font-size:12px;">(per RevOps · confirmed ${ps.updated || ""})</span></h3>
    <div class="po-overview">${ps.overview || ""}</div>

    <div class="po-subhead">Deal stages — where "pipeline" actually starts</div>
    ${poStageSVG(ps.stages)}

    <div class="po-subhead">Pipelines</div>
    <div class="po-legend">
      <span class="po-dot po-dot-active"></span> Active — counted in every marketing pipeline/revenue query
      <span class="po-dot po-dot-legacy"></span> Legacy — being retired, kept for historical continuity
      <span class="po-dot po-dot-excluded"></span> Excluded — never part of marketing pipeline reporting
    </div>
    <div class="po-pipelines">
      <div class="po-col">
        <div class="po-col-label po-col-label-active">Active</div>
        ${(pl.active || []).map((p) => poPipelineCard(p, "active")).join("")}
      </div>
      <div class="po-col">
        <div class="po-col-label po-col-label-legacy">Legacy — being retired</div>
        ${(pl.legacy || []).map((p) => poPipelineCard(p, "legacy")).join("")}
      </div>
      <div class="po-col">
        <div class="po-col-label po-col-label-excluded">Excluded</div>
        ${(pl.excluded || []).map((p) => poPipelineCard(p, "excluded")).join("")}
      </div>
    </div>

    <div class="po-subhead">Pipeline targets — where they'll come from</div>
    <div class="po-timeline">
      <div class="po-tl-step"><div class="po-tl-dot"></div><div class="po-tl-label">Today</div><div class="po-tl-text">${fp.today || ""}</div></div>
      <div class="po-tl-arrow">→</div>
      <div class="po-tl-step"><div class="po-tl-dot po-tl-dot-future"></div><div class="po-tl-label">~Nov 2026</div><div class="po-tl-text">${fp.next || ""}</div></div>
    </div>
    ${fp.future_model ? `${note(fp.future_model)}` : ""}

    ${ps.weighting_note ? note(ps.weighting_note) : ""}
    <p class="cap" style="margin-top:10px;">Source: ${ps.source || ""}</p>
  </div>`;
}

// ---- iframed reports ----
// These pages are whole documents (account-pulse.html and the rest). They fill the screen under the top bar and
// scroll on their own, so the shell puts the page header (eyebrow, title, description) inside them, at the top of
// their .main, styled by .dash-head in their own CSS. Opened on their own they keep their own header instead.
function embedReport(tabId, src, title) {
  const tab = TABS.find((t) => t.id === tabId);
  const view = document.getElementById("view");
  view.innerHTML = `<iframe class="report-frame" src="${src}" title="${title}"></iframe>`;
  view.firstChild.addEventListener("load", (e) => {
    try {
      const doc = e.target.contentDocument, main = doc.querySelector(".main");
      if (!main || doc.querySelector(".dash-head")) return;
      const head = doc.createElement("div");
      head.className = "dash-head";
      head.innerHTML = `<div class="dh-eyebrow">Reporting Dash</div><h1></h1><p></p>`;
      head.querySelector("h1").textContent = tab.label;
      head.querySelector("p").textContent = (tab.meta && tab.meta.desc) || "";
      main.prepend(head);
    } catch (err) { /* the page still works without the header */ }
  });
}

// ---- Account Pulse (MQA) tab ---- data-driven page, see account-pulse.html
// function renderAccountPulse() { embedReport("pulse", "account-pulse.html", "Account Pulse (MQA)"); }  // archived

// ---- Weekly Sync (MQA) tab ---- read-only view of the GTM Hub page, see weekly-sync.html
function renderWeeklySync() {
  embedReport("weekly-sync", "weekly-sync.html", "Weekly Sync (MQA)");
}

// ---- State Signal (MQA) tab ----
const SS_FIPS = {"01":"AL","02":"AK","04":"AZ","05":"AR","06":"CA","08":"CO","09":"CT","10":"DE","11":"DC","12":"FL","13":"GA","15":"HI","16":"ID","17":"IL","18":"IN","19":"IA","20":"KS","21":"KY","22":"LA","23":"ME","24":"MD","25":"MA","26":"MI","27":"MN","28":"MS","29":"MO","30":"MT","31":"NE","32":"NV","33":"NH","34":"NJ","35":"NM","36":"NY","37":"NC","38":"ND","39":"OH","40":"OK","41":"OR","42":"PA","44":"RI","45":"SC","46":"SD","47":"TN","48":"TX","49":"UT","50":"VT","51":"VA","53":"WA","54":"WV","55":"WI","56":"WY"};
const SS_LABELS = {ij:"Inquiry Journeys", inkwell:"Inkwell", gf8:"Great First 8"};
const SS_COLORS = {ij:"#4B7774", inkwell:"#63245F", gf8:"#079DD9", wh:"#467C9D"};
const SS_TIER_LABELS = {act_now:"High", watch:"Medium", low_priority:"Low"};
const SS_TIER_MAP_OPACITY = {act_now:0.9, watch:0.45, low_priority:0.18};
let SS_TOPO_CACHE = null;
function ssLoadUsTopo() {
  if (SS_TOPO_CACHE) return Promise.resolve(SS_TOPO_CACHE);
  return fetch("data/us-states-albers-10m.json", { cache: "no-store" }).then((r) => r.json()).then((topo) => {
    const fc = topojson.feature(topo, topo.objects.states);
    const ringPath = (ring) => "M" + ring.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join("L") + "Z";
    const geomPath = (g) => g.type === "Polygon" ? g.coordinates.map(ringPath).join(" ")
      : g.type === "MultiPolygon" ? g.coordinates.map((poly) => poly.map(ringPath).join(" ")).join(" ") : "";
    SS_TOPO_CACHE = fc.features.map((f) => ({ abbr: SS_FIPS[f.id], name: f.properties.name, d: geomPath(f.geometry) })).filter((f) => f.abbr);
    return SS_TOPO_CACHE;
  });
}

function renderStateSignal(d) {
  charts.forEach(function(c) { c.destroy(); }); charts.length = 0;
  let ssProduct = "ij";
  let ssSortMkt = "score"; // 'score' (priority score, desc) | 'alpha'
  let ssSortSales = "actionable"; // 'actionable' (desc) | 'alpha'

  // Actioned / Not Interested triage decisions, keyed "STATE-product" (e.g. "CA-inkwell").
  // Fetched once per tab load from the Decisions Airtable (via a Netlify function proxy)
  // and merged client-side onto the top_states/watch_states rows — never written on load,
  // only read. Shared across everyone who opens the dashboard (not localStorage).
  let decisionsMap = {};
  const ssDecisionKey = (state, product) => `${state}-${product}`;

  function decisionBadge(state, product) {
    const rec = decisionsMap[ssDecisionKey(state, product)];
    const dec = rec && rec.decision;
    if (dec === 'Actioned') return `<span class="ss-dec-badge ss-dec-badge-actioned"${rec.notes ? ` title="${escapeHtml(rec.notes)}"` : ''}>✓ Actioned</span>`;
    if (dec === 'Not Interested') return `<span class="ss-dec-badge ss-dec-badge-not"${rec.notes ? ` title="${escapeHtml(rec.notes)}"` : ''}>✕ Not interested</span>`;
    return '<span class="meta-small">—</span>';
  }

  function refreshAllDecisionBadges() {
    document.querySelectorAll('#view .ss-dec-cell[data-dec-key]').forEach((cell) => {
      const key = cell.getAttribute('data-dec-key');
      const sep = key.indexOf('-');
      cell.innerHTML = decisionBadge(key.slice(0, sep), key.slice(sep + 1));
    });
  }

  function decisionControlHtml(state, product) {
    const rec = decisionsMap[ssDecisionKey(state, product)] || {};
    const dec = rec.decision || '';
    const notes = rec.notes || '';
    const savedLine = rec.decidedAt ? `<span class="ss-dec-meta">Last set ${rec.decidedAt}${rec.decidedBy ? ' · ' + escapeHtml(rec.decidedBy) : ''}</span>` : '';
    return `<div class="ss-dec-panel" data-dec-state="${state}" data-dec-product="${product}">`
      + `<div class="ss-dec-label">Triage — ${state} × ${SS_LABELS[product] || product}</div>`
      + `<div class="ss-dec-btns">`
      + `<button type="button" class="ss-dec-btn ss-dec-btn-actioned${dec === 'Actioned' ? ' on' : ''}" data-dec-action="Actioned">✓ Actioned</button>`
      + `<button type="button" class="ss-dec-btn ss-dec-btn-not${dec === 'Not Interested' ? ' on' : ''}" data-dec-action="Not Interested">✕ Not interested</button>`
      + `<button type="button" class="ss-dec-btn ss-dec-btn-clear" data-dec-action="">Clear</button>`
      + `<span class="ss-dec-status" data-dec-status></span>`
      + `</div>`
      + `<textarea class="ss-dec-notes" data-dec-notes placeholder="Notes (optional) — why actioned / not interested, who followed up, etc.">${escapeHtml(notes)}</textarea>`
      + savedLine
      + `</div>`;
  }

  function wireDecisionPanel(container, state, product) {
    const panel = container.querySelector('.ss-dec-panel');
    if (!panel) return;
    const statusEl = panel.querySelector('[data-dec-status]');
    const notesEl = panel.querySelector('[data-dec-notes]');

    function setStatus(text, isErr) {
      statusEl.textContent = text;
      statusEl.style.color = isErr ? 'var(--down)' : 'var(--muted)';
    }

    async function saveDecision(decision) {
      setStatus('Saving…');
      try {
        const res = await fetch('/.netlify/functions/set-decision', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ state, product, decision, notes: notesEl.value })
        });
        if (!res.ok) throw new Error('save failed: ' + res.status);
        const row = await res.json();
        decisionsMap[ssDecisionKey(state, product)] = row;
        panel.querySelectorAll('.ss-dec-btn').forEach((b) => b.classList.remove('on'));
        const activeBtn = panel.querySelector(`[data-dec-action="${decision}"]`);
        if (activeBtn) activeBtn.classList.add('on');
        refreshAllDecisionBadges();
        setStatus('Saved ✓');
      } catch (e) {
        setStatus('Could not save — try again', true);
      }
    }

    panel.querySelectorAll('[data-dec-action]').forEach((btn) => {
      btn.addEventListener('click', () => saveDecision(btn.getAttribute('data-dec-action')));
    });
    notesEl.addEventListener('blur', () => {
      const currentDec = (decisionsMap[ssDecisionKey(state, product)] || {}).decision || '';
      saveDecision(currentDec);
    });
  }

  function loadDecisions() {
    fetch('/.netlify/functions/get-decisions', { cache: 'no-store' })
      .then((r) => r.json())
      .then((payload) => {
        (payload.decisions || []).forEach((row) => { decisionsMap[ssDecisionKey(row.state, row.product)] = row; });
        refreshAllDecisionBadges();
      })
      .catch(() => { /* triage badges just stay blank — everything else on the tab still works */ });
  }

  const nt = d.national_totals || {};
  const topStates = d.top_states || [];
  const watchStates = d.watch_states || [];
  const accountsByState = d.accounts_by_state || {};
  const policyByState = d.policy_context || {};
  const pastCampaigns = d.past_campaigns || [];
  const flags = d.data_flags || [];

  const warmByState = d.warm_signals_by_state || {};

  const ssDot = (prod) => `<span class="ss-dot" style="background:${SS_COLORS[prod] || '#999'}"></span>${SS_LABELS[prod] || prod || '—'}`;
  const hsLink = (url, name) => `<a href="${url}" target="_blank" rel="noopener" class="hs-link">${name || '(unnamed record)'}</a>`;
  const metaSmall = (t) => `<span class="meta-small">${t}</span>`;
  const sectionHdr = (label, color) => `<div class="section-label" style="border-left:3px solid ${color};padding-left:8px">${label}</div>`;
  const srcLinks = (sources) => (sources || []).map((s) => `<a href="${s.url}" target="_blank" rel="noopener">${s.title} ↗</a>`).join(' · ');

  const warmPulled = d.warm_signals_pulled || '';

  // Warm Signals (Starbridge board-meeting bridges) — shared rendering for a single entry
  function warmEntryHtml(w) {
    const statusClass = (w.status || '').toLowerCase();
    const relevance = (w.relevance || []).map((r) => `<li>${r}</li>`).join('');
    return `<div class="ss-warm-block">`
      + `<div class="ss-warm-head"><span class="ss-warm-label">📋 Board meeting signal — ${SS_LABELS[w.product] || w.product}</span>`
      + `<span class="ss-warm-score">Score ${w.score}</span></div>`
      + `<div class="ss-warm-meeting">${w.meeting || ''}</div>`
      + `<div class="ss-warm-date">${w.posted_date ? 'meeting posted ' + w.posted_date : ''} <span class="ss-warm-status ${statusClass}">${w.status}</span></div>`
      + (relevance ? `<div class="ss-warm-sub">Summarized relevance</div><ul>${relevance}</ul>` : '')
      + (w.talking_points ? `<div class="ss-warm-sub">Sales talking points</div><div class="ss-warm-talk">${w.talking_points}</div>` : '')
      + `<div class="ss-warm-cite">Source: Starbridge bridge <code>${w.source_bridge}</code>, pulled live via listBridgeRows${warmPulled ? ' on ' + warmPulled : ''} (Status New/Saved, Meeting Score ≥ 10 — displayed as-is).</div>`
      + `</div>`;
  }

  // The state-level "beyond accounts" Warm Signals block — only shows rows not already
  // surfaced by an account-level match, so a state's drawer never repeats the same signal twice.
  function warmStateBlockHtml(state, alreadyShownBuyers) {
    const w = warmByState[state];
    if (!w || !w.top || !w.top.length) return '';
    const extra = w.top.filter((row) => !alreadyShownBuyers.has(row.buyer));
    if (!extra.length) return '';
    return `<div class="ss-warm-state-block"><div class="ss-wa-label">Board activity flagged via Warm Signals — ${extra.length} district${extra.length > 1 ? 's' : ''} not yet on the account list above</div>`
      + extra.map(warmEntryHtml).join('')
      + `</div>`;
  }

  function draftEmail(acct, policy, product) {
    const prodLabel = SS_LABELS[product] || product;
    const why = acct.signal ? acct.signal.replace(/;/g, ', ') : 'recent engagement with ' + prodLabel;
    const policyLine = policy ? ` ${policy.headline}` : '';
    const subject = `Following up — ${prodLabel} at ${acct.name}`;
    const body = `Hi [Name],\n\nI saw ${acct.name} has an active signal on ${prodLabel} (${why}).${policyLine ? '\n\n' + policyLine.trim() : ''}\n\nDo you have 20 minutes this week or next to talk through what your team needs?\n\nBest,\n[Sales rep name]\ninquirED`;
    return {subject, body};
  }

  function usMapSvg(product, features) {
    const topSet = {}; topStates.forEach((s) => { topSet[s.state] = s; });
    // Only states that actually render a row in the Marketing table right now (Act now / Watch
    // tier) get highlighted — a Low priority watch state has no row below it, so it renders as
    // "no signal yet" gray, same as any other state with nothing to show.
    const watchSet = {}; watchStates.filter((s) => marketingTierOk(s.priority_tier)).forEach((s) => { watchSet[s.state] = s; });
    const paths = features.map((f) => {
      const top = topSet[f.abbr], watch = watchSet[f.abbr];
      let fill = "var(--line)", opacity = 1, title = f.name + ": no state policy signal identified yet";
      if (top && (product === "all" || top.product === product)) {
        fill = SS_COLORS[top.product] || "#999"; opacity = 1;
        title = `${f.name}: sales-ready signal (${SS_LABELS[top.product]}) - #${top.rank}, ${top.actionable} actionable accounts`;
      } else if (watch && (product === "all" || watch.product === product)) {
        fill = SS_COLORS[watch.product] || "#999";
        opacity = SS_TIER_MAP_OPACITY[watch.priority_tier] ?? 0.45;
        title = `${f.name}: ${SS_TIER_LABELS[watch.priority_tier] || "state to watch"} (${SS_LABELS[watch.product]}) - signal since ${watch.since}, ${watch.actionable} actionable accounts already in HubSpot`
          + (watch.starbridge_open_rfps > 0 ? `, ${watch.starbridge_open_rfps} open Starbridge RFP${watch.starbridge_open_rfps > 1 ? "s" : ""}` : "");
      }
      return `<path class="ss-us-state" data-state="${f.abbr}" d="${f.d}" fill="${fill}" fill-opacity="${opacity}"><title>${title}</title></path>`;
    }).join("");
    return `<svg viewBox="0 0 960 600" style="width:100%;height:auto;display:block;">${paths}</svg>`;
  }

  // A state only counts toward the Marketing table (and the map highlight) if it's Act now or
  // Watch tier — Low priority is dropped from both, per the redesign (41 -> 14 rows).
  function marketingTierOk(tier) { return tier === 'act_now' || tier === 'watch'; }
  function marketingRows(product) {
    return watchStates.filter((s) => (product === 'all' || s.product === product) && marketingTierOk(s.priority_tier));
  }

  function topStatesTable(product, sortMode) {
    let rows = topStates.filter((s) => product === 'all' || s.product === product);
    if (!rows.length) return '<p class="insight">No state policy signal identified for this product yet.</p>';
    rows = rows.slice().sort((a, b) => sortMode === 'alpha' ? a.state.localeCompare(b.state) : b.actionable - a.actionable);
    const body = rows.map((s) => `<tr class="ss-rank" data-state="${s.state}" data-product="${s.product}"><td>${s.state}</td><td>${ssDot(s.product)}</td><td style="text-align:right">${fmtN(s.qualified)}</td><td style="text-align:right"><strong>${fmtN(s.actionable)}</strong></td><td style="text-align:right">${penetrationCellHtml(s.state)}</td><td>${adoptionCellHtml(s.state)}</td><td class="ss-dec-cell" data-dec-key="${ssDecisionKey(s.state, s.product)}">${decisionBadge(s.state, s.product)}</td></tr><tr class="ss-drawer-row"><td colspan="7"></td></tr>`).join('');
    return `<table class="ss-dash"><thead><tr><th>State</th><th>Strongest signal</th><th>Qualified</th><th>Actionable</th><th>Penetration</th><th>Next adoption</th><th>Decision</th></tr></thead><tbody id="ssTopBody">${body}</tbody></table>`;
  }

  function watchStatesTable(product, sortMode) {
    let rows = marketingRows(product);
    if (!rows.length) return '<p class="insight">No watch-list state identified for this product yet.</p>';
    rows = rows.slice().sort((a, b) => sortMode === 'alpha' ? a.state.localeCompare(b.state) : b.priority_score - a.priority_score);
    const body = rows.map((s) => {
      const rfpBadge = s.starbridge_open_rfps > 0 ? `<span class="ss-rfp-badge">${s.starbridge_open_rfps} open RFP${s.starbridge_open_rfps > 1 ? 's' : ''}</span>` : '<span class="meta-small">—</span>';
      const tierBadge = s.priority_tier ? `<span class="ss-tier-badge ss-tier-${s.priority_tier}">${SS_TIER_LABELS[s.priority_tier] || s.priority_tier}</span>` : '<span class="meta-small">—</span>';
      return `<tr class="ss-rank ss-watch-row" data-wstate="${s.state}" data-product="${s.product}"><td>${s.state}</td><td>${tierBadge}</td><td>${ssDot(s.product)}</td><td style="text-align:right">${fmtN(s.qualified)}</td><td style="text-align:right">${fmtN(s.actionable)}</td><td>${oppCellHtml(s.state, s.product)}</td><td style="text-align:right">${penetrationCellHtml(s.state)}</td><td>${s.since}</td><td>${adoptionCellHtml(s.state)}</td><td class="ss-dec-cell" data-dec-key="${ssDecisionKey(s.state, s.product)}">${decisionBadge(s.state, s.product)}</td></tr><tr class="ss-drawer-row"><td colspan="10"></td></tr>`;
    }).join('');
    return `<table class="ss-dash"><thead><tr><th>State</th><th>Priority</th><th>Product</th><th>Qualified</th><th>Actionable</th><th>Open opp. (#rfps)</th><th>Penetration</th><th>Signal since</th><th>Next adoption</th><th>Decision</th></tr></thead><tbody id="ssWatchBody">${body}</tbody></table>`;
  }

  // Penetration: HubSpot partner districts / NCES regular local districts (display only, not scored).
  function penetrationCellHtml(state) {
    const p = (d.penetration_by_state || {})[state];
    if (!p || !p.districts) return '<span class="meta-small">—</span>';
    const pct = (p.rate * 100).toFixed(p.rate < 0.1 ? 1 : 0);
    return `<span title="${p.partner_districts} partner districts of ${p.districts} regular local districts (NCES 2024)">${pct}% <span class="meta-small">(${p.partner_districts}/${p.districts})</span></span>`;
  }

  // Open opportunity: #rfps scan items someone confirmed we are going after (scored), plus pending ones (not scored).
  function oppCellHtml(state, product) {
    const e = ((d.rfp_pursuit_by_state || {})[state] || {})[product];
    if (!e || !(e.pursued || e.pending)) return '<span class="meta-small">—</span>';
    const link = e.items && e.items[0] && e.items[0].slack ? e.items[0].slack : '#';
    return `<a class="ss-rfp-badge" href="${link}" target="_blank" rel="noopener">${e.pursued ? e.pursued + ' pursuing' : ''}${e.pursued && e.pending ? ', ' : ''}${e.pending ? e.pending + ' pending' : ''}</a>`;
  }

  function adoptionBadgeHtml(a) {
    if (a.flag) return `<span class="ss-adopt-badge ss-adopt-window" title="${a.flag}">${a.next_adoption} ⚠ check</span>`;
    if (a.status === 'open') return '<span class="ss-adopt-badge ss-adopt-open">Open market</span>';
    if (a.status === 'rolling') return '<span class="ss-adopt-badge ss-adopt-rolling">Rolling</span>';
    return `<span class="ss-adopt-badge ss-adopt-window">${a.next_adoption}</span>`;
  }

  // Column cell: one badge per product that has adoption info for the state. Never hides a row.
  function adoptionCellHtml(state) {
    const a = (d.adoption_by_state || {})[state];
    if (!a) return '<span class="meta-small">—</span>';
    return Object.keys(a).map((p) => `<div class="ss-adopt-line">${ssDot(p)} ${adoptionBadgeHtml(a[p])}</div>`).join('');
  }

  function adoptionHtml(state) {
    const a = (d.adoption_by_state || {})[state];
    if (!a) return '';
    return Object.keys(a).map((p) => {
      const x = a[p];
      const rows = [
        x.ela_list ? `<span><strong>ELA list:</strong> ${x.ela_list}</span>` : '',
        x.window ? `<span><strong>Adoption window:</strong> ${x.window}</span>` : `<span><strong>Next adoption:</strong> ${x.next_adoption}</span>`,
        x.next_step ? `<span><strong>Next step / depends on:</strong> ${x.next_step}</span>` : '',
        x.tam_k12 ? `<span><strong>TAM (K-12):</strong> ${x.tam_k12}</span>` : '',
        x.partners != null ? `<span><strong>Partners:</strong> ${x.partners}</span>` : ''
      ].filter(Boolean).join('');
      return `<div class="ss-adoption"><div class="ss-ad-row"><div class="ss-ad-label">🗓️ State adoption, ${state} x ${SS_LABELS[p] || p}</div>${adoptionBadgeHtml(x)}</div>`
        + `<div class="ss-ad-grid">${rows}</div>`
        + `<p class="ss-ad-note">A state adoption is a timing signal, not a reason to drop the state. The signals above still apply.</p>`
        + `<p class="ss-ad-src">Source: ${x.source}</p></div>`;
    }).join('');
  }

  function fieldSignalHtml(state) {
    const fs = (d.field_signal_by_state || {})[state];
    if (!fs) return '';
    const stageClass = fs.stage === 'lost' ? 'lost' : fs.stage === 'stalled' ? 'stalled' : 'forward';
    const conflict = fs.conflicts_with_product_tag
      ? `<div class="ss-fs-conflict"><strong>Conflicts with this state's product tag.</strong> This signal is ${SS_LABELS[fs.product] || fs.product}; confirm before changing the tag above.</div>`
      : '';
    return `<div class="ss-field-signal"><div class="ss-fs-row"><div class="ss-fs-label">💬 Field signal, ${state} x ${SS_LABELS[fs.product] || fs.product}</div><span class="ss-fs-stage ss-fs-${stageClass}">${fs.stage_label}</span></div>`
      + `<p>${fs.headline}</p>`
      + `<p class="ss-fs-meta">Confirmed by ${fs.confirmed_by} &middot; <a href="${fs.source_url}" target="_blank" rel="noopener">${fs.source_channel}, ${fs.posted_at} ↗</a></p>`
      + conflict + '</div>';
  }

  function guruFitHtml(state) {
    const g = (d.guru_fit_by_state || {})[state];
    if (!g) return '';
    const verdictClass = g.verdict === 'good' ? 'good' : g.verdict === 'not_yet' ? 'notyet' : 'gap';
    const verdictLabel = g.verdict === 'good' ? 'Good fit' : g.verdict === 'not_yet' ? 'Not yet' : 'No read yet';
    const src = `${g.source_label || 'Source:'} <a href="${g.source_url}" target="_blank" rel="noopener">${g.source_title}</a>${g.source_note || ''}`;
    return `<div class="ss-guru-fit"><div class="ss-gf-row"><div class="ss-gf-label">\ud83e\udded Guru: product fit, ${state} x ${SS_LABELS[g.product] || g.product}</div><span class="ss-gf-verdict ss-gf-${verdictClass}">${verdictLabel}</span></div>`
      + `<p>${g.why}</p>`
      + `<p class="ss-gf-src">${src}</p>`
      + (g.next_step ? `<p class="ss-gf-src" style="margin-top:6px"><strong>Next step:</strong> ${g.next_step}</p>` : '')
      + '</div>';
  }

  function stateDetailHtml(s) {
    const policy = policyByState[s.state];
    const accts = accountsByState[s.state] || [];
    let html = decisionControlHtml(s.state, s.product);
    if (policy) {
      html += `<div class="ss-state-ctx"><div class="ss-sc-label">State policy signal: ${s.state}</div>`
        + `<div class="ss-sc-item">→ ${policy.headline} <span class="ss-sc-src">(${policy.since})</span></div>`
        + `<div class="ss-sc-item" style="color:var(--muted)">${policy.detail || ''}</div>`
        + `<div class="ss-sc-item">Sources: ${srcLinks(policy.sources)}</div></div>`;
    }
    html += guruFitHtml(s.state);
    html += fieldSignalHtml(s.state);
    html += adoptionHtml(s.state);
    const shownBuyers = new Set();
    if (!accts.length) {
      html += '<p class="insight" style="margin:10px 16px">No account-level drill-down pulled for this state.</p>';
    } else {
      html += accts.map((a) => {
        const em = draftEmail(a, policy, s.product);
        const warmBadge = (a.warm_signal ? '<span class="ss-warm-badge">🔥 warm signal</span>' : '')
          + (a.warm_reached_out ? `<span class="ss-warm-badge" title="Source: Starbridge Warm Signals bridges, Status column, ${a.warm_reached_out} board-meeting signal${a.warm_reached_out > 1 ? 's' : ''} at Meeting Score 10 or higher">Reached out (call or email attempted)</span>` : '');
        if (a.warm_signal) shownBuyers.add(a.warm_signal.buyer);
        return `<details class="ss-drill"><summary>${a.name} — ${a.stage}, ${a.last_contacted ? 'no contact since ' + a.last_contacted : 'never contacted'}${warmBadge}</summary>`
          + `<div class="ss-contact-row">${hsLink(a.hs_url, 'HubSpot record')}<span class="ss-cwhy">${(a.segment || '—')} · ${a.owner} · ${a.signal || '(no signal recorded)'}</span></div>`
          + (a.warm_signal ? warmEntryHtml(a.warm_signal) : '')
          + `<div class="ss-email-draft"><div class="ss-em-label">Drafted starting point — personalize before sending</div>`
          + `<div class="ss-em-subject">Subject: ${em.subject}</div><div class="ss-em-body">${em.body}</div></div></details>`;
      }).join('');
    }
    html += warmStateBlockHtml(s.state, shownBuyers);
    return html;
  }

  function watchDetailHtml(s) {
    const policy = watchStates.find((w) => w.state === s.state) || s;
    const sb = (d.starbridge_by_state || {})[s.state];
    let html = decisionControlHtml(s.state, s.product);
    html += `<div class="ss-state-ctx"><div class="ss-sc-label">State context: ${s.state}</div>`
      + `<div class="ss-sc-item">→ ${policy.headline} <span class="ss-sc-src">(since ${policy.since})</span></div>`
      + `<div class="ss-sc-item">Sources: ${srcLinks(policy.sources)}</div></div>`;
    html += guruFitHtml(s.state);
    html += fieldSignalHtml(s.state);
    html += adoptionHtml(s.state);
    if (sb && sb.open_rfps_total > 0) {
      html += `<div class="ss-watch-action"><div class="ss-wa-label">Starbridge — ${sb.open_rfps_total} open RFP${sb.open_rfps_total > 1 ? 's' : ''} right now</div>`
        + (sb.status ? `<div class="ss-warm-cite">Open: ${sb.status.open} · Reached out (call or email attempted): ${sb.status.reached_out} · Dismissed: ${sb.status.dismissed}. Source: Starbridge RFP bridges (ELA RFPs, GF8 RFPs, IJ RFPs), Status column, pulled ${sb.status.pulled}.</div>` : '')
        + sb.top.map((r) => `<p style="margin:4px 0;font-size:12.5px"><strong>${r.buyer || 'Unnamed buyer'}</strong> (${(r.products || [r.product]).map((p) => SS_LABELS[p] || p).join(', ')}, match ${r.score}/5, due ${r.due || 'n/a'}) — ${r.summary || ''} ${r.url ? `<a href="${r.url}" target="_blank" rel="noopener">source ↗</a>` : ''}</p>`).join('')
        + '</div>';
    }
    html += warmStateBlockHtml(s.state, new Set());
    html += `<div class="ss-watch-action"><div class="ss-wa-label">Existing HubSpot footprint</div>`
      + `<p style="margin:0;font-size:12.5px">${fmtN(s.qualified)} qualified / ${fmtN(s.actionable)} actionable accounts already in the CRM for ${s.state} — this reads as an expansion play (existing relationship to build on), not a cold start.</p></div>`;
    html += `<div class="ss-watch-action"><div class="ss-wa-label">Marketing action needed, before Sales has anyone to call on ${SS_LABELS[s.product]}</div><ol>`
      + (d.outreach_playbook || []).map((a) => `<li>${a}</li>`).join('') + '</ol></div>';
    return html;
  }

  function campaignsTable() {
    if (!pastCampaigns.length) return '<p class="insight">No measured account-driven campaigns on record yet.</p>';
    const body = pastCampaigns.map((c) => `<tr>`
      + `<td>${c.state_label}</td><td>${ssDot(c.product)}</td><td>${c.campaign_date}</td>`
      + `<td>${c.open_rate}</td><td>${c.ctr}</td>`
      + `<td><ul>${(c.deal_metrics || []).map((m) => `<li>${m}</li>`).join('')}</ul></td>`
      + `<td><ul>${(c.takeaways || []).map((t) => `<li>${t}</li>`).join('')}</ul></td></tr>`).join('');
    return `<table class="ss-dash" style="font-size:12.5px"><thead><tr><th style="text-align:left">State</th><th style="text-align:left">Product</th><th style="text-align:left">Campaign date</th><th style="text-align:left">Open rate</th><th style="text-align:left">CTR</th><th style="text-align:left">Deal metrics</th><th style="text-align:left">Key takeaways</th></tr></thead><tbody>${body}</tbody></table>`;
  }

  // Opens/closes the inline drawer row directly beneath `row` (its very next sibling <tr>),
  // reusing whichever detail-html builder + Decision panel belongs to that table. Shared by
  // both a direct row click and a map click on the same state, so there is exactly one drawer
  // per row no matter how you trigger it. Returns true if the drawer is now open.
  function toggleRowDrawer(row, findRec, buildHtml, stateAttr) {
    const tbody = row.closest('tbody');
    const wasOpen = row.classList.contains('open');
    tbody.querySelectorAll('tr.ss-rank').forEach((r) => r.classList.remove('open'));
    tbody.querySelectorAll('tr.ss-drawer-row').forEach((r) => { r.classList.remove('on'); const c = r.querySelector('td'); if (c) c.innerHTML = ''; });
    if (wasOpen) return false;
    row.classList.add('open');
    const st = row.getAttribute(stateAttr);
    const pr = row.getAttribute('data-product');
    const rec = findRec(st, pr);
    const dr = row.nextElementSibling;
    const td = dr.querySelector('td');
    td.innerHTML = buildHtml(rec);
    dr.classList.add('on');
    wireDecisionPanel(td, rec.state, rec.product);
    return true;
  }

  function wireTableDrawers(tbodyId, findRec, buildHtml, stateAttr) {
    const tbody = document.getElementById(tbodyId);
    if (!tbody) return;
    tbody.querySelectorAll('tr.ss-rank').forEach((row) => {
      row.addEventListener('click', () => toggleRowDrawer(row, findRec, buildHtml, stateAttr));
    });
  }

  // Map click -> same shared drawer as clicking the row directly. If the clicked state has no
  // row in either table right now (Low priority, or genuinely no signal), show an inline note
  // instead of doing nothing.
  function ssHandleMapClick(abbr) {
    const infoBox = document.getElementById('ssMapInfo');
    if (infoBox) infoBox.innerHTML = '';
    const product = ssProduct;

    const topRec = topStates.find((s) => s.state === abbr && (product === 'all' || s.product === product));
    if (topRec) {
      const row = document.querySelector(`#ssTopBody tr.ss-rank[data-state="${abbr}"][data-product="${topRec.product}"]`);
      if (row) {
        if (!row.classList.contains('open')) toggleRowDrawer(row, (st, pr) => topStates.find((s) => s.state === st && s.product === pr), stateDetailHtml, 'data-state');
        row.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }

    const watchRec = marketingRows(product).find((s) => s.state === abbr);
    if (watchRec) {
      const row = document.querySelector(`#ssWatchBody tr.ss-rank[data-wstate="${abbr}"][data-product="${watchRec.product}"]`);
      if (row) {
        if (!row.classList.contains('open')) toggleRowDrawer(row, (st, pr) => watchStates.find((s) => s.state === st && s.product === pr), watchDetailHtml, 'data-wstate');
        row.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }

    const feat = (SS_TOPO_CACHE || []).find((f) => f.abbr === abbr);
    const label = feat ? feat.name : abbr;
    if (infoBox) infoBox.innerHTML = note(`No active signal for ${label} right now — see Data methodology and sources below for how a state qualifies.`);
  }

  function renderBody(product) {
    ssProduct = product;
    const filteredTop = topStates.filter((s) => product === 'all' || s.product === product);
    const filteredWatch = watchStates.filter((s) => product === 'all' || s.product === product);
    const mktRows = marketingRows(product);
    const topActionable = filteredTop.reduce((sum, s) => sum + s.actionable, 0);
    const topQualified = filteredTop.reduce((sum, s) => sum + s.qualified, 0);
    const ai = d.ai_summary;
    const aiVisible = ai && (product === 'all' || ai.product === product);

    document.getElementById('view').innerHTML =
      '<div class="chiprow" style="margin-bottom:14px">'
      + '<span class="meta-small" style="margin-right:6px">Product:</span>'
      + ['all', 'ij', 'inkwell', 'gf8'].map((p) => `<button class="chip${p === product ? ' on' : ''}" data-ssp="${p}">${p === 'all' ? 'All products' : SS_LABELS[p]}</button>`).join('')
      + '</div>'

      + (aiVisible ? `<div class="ss-ai-summary"><div class="ss-ai-label">✨ Most actionable state to watch</div>`
        + `<p><strong>${ai.state}</strong> (${SS_LABELS[ai.product]}) — ${ai.headline} ${fmtN((watchStates.find(w=>w.state===ai.state)||{}).qualified)} qualified / ${fmtN((watchStates.find(w=>w.state===ai.state)||{}).actionable)} actionable accounts already in HubSpot`
        + (ai.starbridge_open_rfps > 0 ? `, plus <strong>${ai.starbridge_open_rfps} open Starbridge RFP${ai.starbridge_open_rfps > 1 ? 's' : ''}</strong> right now.` : '.') + `</p>`
        + `<div class="ss-ai-note">${ai.note}</div></div>` : '')

      + '<div class="cards">'
      + card('States to watch', fmtN(filteredWatch.length), '', 'policy signal, real citations')
      + card('States with signal', fmtN(product === 'all' ? filteredTop.length : filteredTop.length), '', product === 'all' ? fmtN(nt.states_with_signal) + ' states have ≥1 qualified account nationally' : 'of ' + filteredTop.length + ' ranked for this product')
      + card('Qualified accounts', fmtN(product === 'all' ? nt.qualified : topQualified), '', product === 'all' ? 'MQA + Engaged, all states' : 'top-10 states shown for this product')
      + card('Actionable now', fmtN(product === 'all' ? nt.actionable : topActionable), '', 'no sales contact in 60+ days')
      + card('Warm signals (90d)', fmtN(d.warm_signals_90d_total || 0), '', 'board-meeting rows, Status New/Saved, Meeting Score ≥10, added last 90 days — Starbridge' + (warmPulled ? ', live pull ' + warmPulled : ''))
      + '</div>'

      // Map, made prominent — full-width panel above the tables (Option 1: map as primary
      // navigation tool), not squeezed into a grid2 half-column beside a table panel.
      + '<div class="panel">'
      + '<h3>Where the signal is <span class="muted">— click a state</span></h3>'
      + '<div class="ss-tilemap-wrap" id="ssMapWrap"><div class="loading">Loading map…</div></div>'
      + '<div id="ssMapInfo"></div>'
      + '<div class="ss-map-legend">'
      + '<span class="ss-lg-item"><span class="ss-lg-dot" style="background:#144745"></span>Inquiry Journeys</span>'
      + '<span class="ss-lg-item"><span class="ss-lg-dot" style="background:#5B5A9E"></span>Inkwell</span>'
      + '<span class="ss-lg-item"><span class="ss-lg-dot" style="background:#F99792"></span>Great First 8</span>'
      + '<span class="ss-lg-item"><span class="ss-lg-dot ss-lg-watch" style="background:#5B5A9E"></span>States to watch (darker = higher priority tier)</span>'
      + '<span class="ss-lg-item"><span class="ss-lg-dot" style="background:var(--line)"></span>No signal yet</span>'
      + '</div></div>'

      // One Marketing table, above Sales (swapped per Kelsey's call) — filtered to Act now +
      // Watch only (41 -> 14), sortable, drawer opens inline right below the clicked row.
      + '<div class="panel">'
      + `<h3>Top states to work (Marketing) <span class="muted">(${fmtN(mktRows.length)} states, High + Medium priority only)</span></h3>`
      + note('All 50 states + DC scanned for real, cited policy activity (state legislation, standards revisions, adoption cycles) outside the top-10 sales states, cross-referenced against live Starbridge RFP data where available. A marketing signal, not yet a sales one — no dedicated account drill-down here.')
      + note('Sorted by a priority score (0-100) by default — see Data methodology and sources at the bottom of this tab for the full point breakdown and sources. High ≥40 pts, Medium 25-39, Low <25 (dropped from this table).')
      + '<div class="chiprow" style="margin:12px 0 10px">'
      + '<span class="meta-small" style="margin-right:6px">Sort:</span>'
      + `<button class="chip${ssSortMkt === 'score' ? ' on' : ''}" data-sort-mkt="score">Priority score</button>`
      + `<button class="chip${ssSortMkt === 'alpha' ? ' on' : ''}" data-sort-mkt="alpha">Alphabetical</button>`
      + '</div>'
      + watchStatesTable(product, ssSortMkt)
      + '</div>'

      // One Sales table, below Marketing — same treatment, real account-level drawer + Decision panel.
      + '<div class="panel">'
      + '<h3>Top states to work (Sales) <span class="muted">(ranked by actionable)</span></h3>'
      + note('Actionable = at MQA or Engaged stage, no logged sales contact (call/email/meeting) in 60+ days. Product = the state\'s real, cited policy signal — not yet which product a specific account cares about (see flags below). Click a state for its policy context, real accounts, and a draft outreach starting point.')
      + '<div class="chiprow" style="margin:12px 0 10px">'
      + '<span class="meta-small" style="margin-right:6px">Sort:</span>'
      + `<button class="chip${ssSortSales === 'actionable' ? ' on' : ''}" data-sort-sales="actionable">Actionable count</button>`
      + `<button class="chip${ssSortSales === 'alpha' ? ' on' : ''}" data-sort-sales="alpha">Alphabetical</button>`
      + '</div>'
      + topStatesTable(product, ssSortSales)
      + '</div>'

      + sectionHdr('Past MQA campaigns', '#6a3e9a')
      + '<div class="panel">'
      + campaignsTable()
      + (d.past_campaigns_note ? note(d.past_campaigns_note) : '')
      + '</div>'

      + sectionHdr('What this tab doesn\'t do yet', '#c2540a')
      + '<div class="panel">' + flags.map((f) => note(f)).join('') + '</div>'

      + `<p class="flag" style="margin-top:4px">Source: HubSpot portal 4451852 (mqa_lifecycle_stage, notes_last_contacted, state_st) + verified policy research (WebSearch, cited per state) + Starbridge (RFP and Warm Signals bridges, live) · ${d.cadence || ''}</p>`;

    document.querySelectorAll('[data-ssp]').forEach((btn) => btn.addEventListener('click', () => renderBody(btn.getAttribute('data-ssp'))));
    document.querySelectorAll('[data-sort-mkt]').forEach((btn) => btn.addEventListener('click', () => { ssSortMkt = btn.getAttribute('data-sort-mkt'); renderBody(ssProduct); }));
    document.querySelectorAll('[data-sort-sales]').forEach((btn) => btn.addEventListener('click', () => { ssSortSales = btn.getAttribute('data-sort-sales'); renderBody(ssProduct); }));

    // One table, one drawer, opening inline right below the clicked row — reuses the exact
    // same detail-html + Decision panel the map click path uses.
    wireTableDrawers('ssTopBody', (st, pr) => topStates.find((s) => s.state === st && s.product === pr), stateDetailHtml, 'data-state');
    wireTableDrawers('ssWatchBody', (st, pr) => watchStates.find((s) => s.state === st && s.product === pr), watchDetailHtml, 'data-wstate');

    ssLoadUsTopo().then((features) => {
      const wrap = document.getElementById('ssMapWrap');
      if (wrap) {
        wrap.innerHTML = usMapSvg(product, features);
        wrap.querySelectorAll('.ss-us-state[data-state]').forEach((path) => {
          path.addEventListener('click', () => ssHandleMapClick(path.getAttribute('data-state')));
        });
      }
    }).catch(() => {
      const wrap = document.getElementById('ssMapWrap');
      if (wrap) wrap.innerHTML = '<p class="insight">Could not load the US map.</p>';
    });
  }

  renderBody('ij');
  loadDecisions();
}

function renderCompetitiveIntel() {
  embedReport("competitive", "competitive-intel.html", "Competitive Intel Dashboard");
}

function renderTeacherNurture() {
  embedReport("teacher-nurture", "teacher-nurture.html", "Teacher Nurture");
}

function renderNurturePrograms() {
  embedReport("nurture", "nurture-programs.html", "Nurture Programs");
}

// Parse a run date. Every data file stamps `updated` as YYYY-MM-DD; anything
// else returns null so callers can fall back instead of printing "Invalid Date".
function parseRunDate(v) {
  if (!v || v === "—") return null;
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? v + "T12:00:00Z" : v);
  return isNaN(d) ? null : d;
}
function formatRunDate(v) {
  const d = parseRunDate(v);
  if (!d) return v || "—"; // show the raw string rather than "Invalid Date"
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function nextRunLabel(cadence, lastRun) {
  if (!lastRun || lastRun === "—") return "—";
  if (cadence === "Weekly · Mondays") {
    // compute next Monday after lastRun
    const d = parseRunDate(lastRun);
    if (!d) return null; // unparseable — fall back to meta.next
    const day = d.getUTCDay(); // 0=Sun, 1=Mon
    const daysUntilMonday = day === 1 ? 7 : (8 - day) % 7;
    d.setUTCDate(d.getUTCDate() + daysUntilMonday);
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  }
  return null; // use hardcoded meta.next for non-weekly tabs
}

// The page header (eyebrow, title, description) and the top bar's title and freshness line.
// Iframed tabs fill the screen under the top bar, so they get the top bar only.
function renderTabMeta(tab, lastRun, nextOverride) {
  const el = document.getElementById("tab-meta");
  const fresh = document.getElementById("topbar-fresh");
  document.getElementById("topbar-title").textContent = tab.label;
  document.title = `${tab.label} | inquirED Reporting Dash`;
  renderTabSourcesFooter(tab);
  if (!tab.meta) { el.hidden = true; fresh.innerHTML = ""; return; }
  const { desc, cadence, next } = tab.meta;
  const computedNext = nextOverride || nextRunLabel(cadence, lastRun) || next;
  const lastRunFormatted = formatRunDate(lastRun);
  fresh.innerHTML = `<span>Cadence <b>${cadence}</b></span><span>Last run <b>${lastRunFormatted}</b></span><span>Next <b>${computedNext}</b></span>`;
  el.hidden = !!tab.static;
  el.innerHTML = `<div class="page-head-in"><p class="eyebrow">Reporting Dash</p><h1>${tab.label}</h1><p class="page-desc">${desc}</p></div>`;
}

// Bottom-of-tab "Data methodology and sources" section (assets/methodology.js + data/methodology.json).
// Iframed tabs (static) render their own copy inside the page, so the shell hides its footer for them.
function renderTabSourcesFooter(tab) {
  const el = document.getElementById("tab-sources-footer");
  el.className = "";
  if (tab.static || !window.renderMethodology) { el.hidden = true; el.innerHTML = ""; return; }
  window.renderMethodology(el, tab.id);
}

// ---- shell ----
async function loadTab(tab) {
  charts.forEach((c) => c.destroy()); charts.length = 0; PRODUCT = "all"; closeDrawer();
  document.getElementById("view").style.cssText = "";
  clearJumpRail();
  document.body.classList.toggle("tab-static", !!tab.static);
  if (tab.static) {
    // Static tabs render their own HTML, but their freshness stamp still comes
    // from a data file so this banner can never drift from the page it frames.
    if (tab.metaFile) {
      try {
        const res = await fetch(tab.metaFile, { cache: "no-store" });
        const meta = await res.json();
        renderTabMeta(tab, meta.updated || meta.asOf || "—", meta.next_full_run);
      } catch (e) { renderTabMeta(tab, "—"); }
    } else {
      renderTabMeta(tab, "—");
    }
    tab.render();
    return;
  }
  document.getElementById("view").innerHTML = '<div class="loading">Loading…</div>';
  try {
    const res = await fetch(tab.data, { cache: "no-store" });
    DATA = await res.json();
    const lastRun = DATA.updated || "—";
    const upEl = document.getElementById("updated"); if (upEl) upEl.textContent = DATA.updated ? "Updated " + DATA.updated : "";
    renderTabMeta(tab, lastRun);
    tab.render(DATA);
  } catch (e) { document.getElementById("view").innerHTML = `<div class="loading">Could not load ${tab.data} — ${e}</div>`; }
}
function switchToTab(id) {
  const btn = document.querySelector(`.tabs-btns button[data-tabid="${id}"]`);
  if (btn) btn.click();
}
// The rail on phones (a drawer behind the menu button) and on wide screens (folds away), as on the GTM hub.
function setMenu(open) {
  const bar = document.getElementById("sidebar"), scrim = document.getElementById("scrim"), btn = document.getElementById("menu-btn");
  bar.classList.toggle("open", open);
  scrim.hidden = !open;
  btn.setAttribute("aria-expanded", String(open));
}
function initRail() {
  const bar = document.getElementById("sidebar");
  document.getElementById("menu-btn").onclick = () => setMenu(!bar.classList.contains("open"));
  document.getElementById("scrim").onclick = () => setMenu(false);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") setMenu(false); });
  const rail = document.getElementById("rail-btn");
  const show = () => {
    const off = document.documentElement.classList.contains("rail-off");
    rail.setAttribute("aria-expanded", String(!off));
    rail.title = off ? "Show the menu" : "Hide the menu";
    document.getElementById("rail-btn-label").textContent = rail.title;
  };
  rail.onclick = () => {
    const off = document.documentElement.classList.toggle("rail-off");
    try { localStorage.setItem("dash-rail", off ? "off" : "on"); } catch (e) {}
    show();
  };
  show();
}
function init() {
  initRail();
  const nav = document.getElementById("tabs-btns");
  TABS.forEach((tab, i) => {
    const b = document.createElement("button"); b.textContent = tab.label;
    b.type = "button";
    b.setAttribute("data-tabid", tab.id);
    if (i === 0) { b.classList.add("active"); b.setAttribute("aria-current", "page"); }
    b.onclick = () => {
      document.querySelectorAll("#tabs-btns > button").forEach((x) => { x.classList.remove("active"); x.removeAttribute("aria-current"); });
      b.classList.add("active"); b.setAttribute("aria-current", "page");
      setMenu(false); window.scrollTo(0, 0);
      loadTab(tab);
    };
    nav.appendChild(b);
  });
  if (TABS.length) loadTab(TABS[0]);
}
init();
