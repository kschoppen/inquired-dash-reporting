// "Data methodology and sources" section, shared by every dash tab.
// Content lives in data/methodology.json (one entry per tab id); each tab's owning skill keeps
// its entry current. Used by the shell (assets/app.js) and by the iframed pages
// (account-pulse.html, nurture-programs.html, teacher-nurture.html, competitive-intel.html).
(function () {
  const CSS = `
  .mth { margin: 28px 0 8px; font-family: inherit; }
  .mth-hdr { font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: #66736f; font-weight: 700; margin: 0 0 10px; }
  .mth-panel { background: #fff; border: 1px solid #e3e8e6; border-radius: 14px; padding: 20px; }
  .mth-owner { display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: 14px; color: #3a4745; margin-bottom: 10px; }
  .mth-owner b { color: #144745; }
  .mth-owner code, .mth code { font-size: 12px; background: #eceff0; padding: 0 4px; border-radius: 4px; }
  .mth-intro { font-size: 14px; line-height: 1.55; color: #17201f; margin: 0 0 14px; max-width: 95ch; }
  .mth-sub { font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: #66736f; font-weight: 700; margin: 16px 0 6px; }
  .mth-scroll { overflow-x: auto; }
  table.mth-t { width: 100%; border-collapse: collapse; font-size: 14px; }
  .mth table.mth-t th { text-align: left; color: #66736f; font-weight: 700; font-size: 12px; text-transform: uppercase; letter-spacing: .3px; padding: 7px 9px; border-bottom: 1px solid #e3e8e6; }
  .mth table.mth-t td { padding: 8px 9px; border-bottom: 1px solid #e3e8e6; vertical-align: top; line-height: 1.45; text-align: left; font-weight: 400; color: #17201f; }
  .mth table.mth-t td:first-child { font-weight: 700; color: #144745; min-width: 9rem; }
  .mth table.mth-t td.num { text-align: right; white-space: nowrap; }
  .mth-limits { margin: 0; padding-left: 18px; font-size: 14px; line-height: 1.5; color: #3a4745; }
  .mth-limits li { margin: 3px 0; }
  .mth-bar { display: flex; height: 30px; border-radius: 8px; overflow: hidden; margin: 6px 0 8px; border: 1px solid #e3e8e6; }
  .mth-seg { display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 700; color: #fff; white-space: nowrap; overflow: hidden; }
  .mth-legend { display: flex; flex-wrap: wrap; gap: 4px 16px; font-size: 13px; color: #3a4745; margin: 0 0 6px; }
  .mth-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 5px; vertical-align: -1px; }
  .mth-tiers { font-size: 14px; color: #17201f; background: #f4f7f6; border-radius: 8px; padding: 8px 12px; margin: 8px 0; }
  .mth-ex { font-size: 14px; }
  .mth a { color: #144745; text-decoration: underline; }
  .mth-err { font-size: 12px; color: #66736f; }`;

  let cache = null;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = (s) => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  const COLORS = ["#144745", "#2f7d6f", "#5b9aa0", "#8a6bb8", "#c07a2f", "#9a9f9d"];

  function ensureCss() {
    if (document.getElementById("mth-css")) return;
    const st = document.createElement("style");
    st.id = "mth-css"; st.textContent = CSS;
    document.head.appendChild(st);
  }

  function table(head, rows) {
    return `<div class="mth-scroll"><table class="mth-t"><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
  }

  function weightsBlock(m) {
    const rows = m.score_table || [];
    if (!rows.length || !rows.every((r) => typeof r.max === "number")) return "";
    const total = rows.reduce((a, r) => a + r.max, 0);
    const bar = rows.map((r, i) => `<div class="mth-seg" style="width:${(r.max / total) * 100}%;background:${COLORS[i % COLORS.length]}" title="${esc(r.ingredient)} ${r.max} points">${r.max}%</div>`).join("");
    const legend = rows.map((r, i) => `<span><i style="background:${COLORS[i % COLORS.length]}"></i>${esc(r.ingredient)} ${Math.round((r.max / total) * 100)}%</span>`).join("");
    return `<div class="mth-sub">How the priority score is built (${total} points = 100%)</div><div class="mth-bar">${bar}</div><div class="mth-legend">${legend}</div>${m.tiers ? `<div class="mth-tiers"><b>Tiers.</b> ${fmt(m.tiers)}</div>` : ""}`;
  }

  function exampleBlock(m, ex) {
    if (!ex || !m.example_keys) return "";
    const rows = Object.keys(m.example_keys).map((k) => `<tr><td>${esc(m.example_keys[k])}</td><td class="num">${esc(ex.priority_breakdown[k] == null ? 0 : ex.priority_breakdown[k])}</td></tr>`);
    return `<div class="mth-sub">Worked example: the top-scoring state right now</div><p class="mth-ex">${esc(ex.state)} · ${esc(ex.product)} scores <b>${esc(ex.priority_score)}</b> (${esc(ex.priority_tier)}). Each ingredient's points add up to the score.</p>` + table(["Ingredient", "Points"], rows);
  }

  function notScoredBlock(m) {
    return (m.not_scored || []).length ? `<div class="mth-sub">Shown but not scored</div>` + table(["Item", "What it is and why it isn't in the score"], m.not_scored.map((r) => `<tr><td>${fmt(r.item)}</td><td>${fmt(r.how)}</td></tr>`)) : "";
  }

  function html(m, updated, ex) {
    const b = m.built_by || {};
    const owner = `<div class="mth-owner"><span><b>Built by</b> ${b.skill && !/^none/i.test(b.skill) ? b.skill.split(/,\s*/).map((s) => `<code>${esc(s)}</code>`).join(" + ") : esc(b.skill || "")}</span>`
      + (b.routine ? `<span><b>Refreshed</b> ${fmt(b.routine)}</span>` : "")
      + (b.instructions ? `<span><b>Steps</b> ${fmt(b.instructions)}</span>` : "") + `</div>`;
    const tot = (m.score_table || []).reduce((a, r) => a + (typeof r.max === "number" ? r.max : 0), 0);
    const pct = (r) => (tot && typeof r.max === "number" ? ` <span class="mth-pct">(${Math.round((r.max / tot) * 100)}%)</span>` : "");
    const score = (m.score_table || []).length ? weightsBlock(m) + `<div class="mth-sub">Each ingredient: points, tiers and source</div>` + table(["Ingredient", "Max", "Points ladder", "Source and how it's pulled"],
      m.score_table.map((r) => `<tr><td>${fmt(r.ingredient)}</td><td class="num">${esc(r.max)}${pct(r)}</td><td>${fmt(r.tiers)}</td><td>${fmt(r.source)}</td></tr>`)) : "";
    const sources = (m.sources || []).length ? `<div class="mth-sub">Where the data comes from</div>` + table(["Source", "What", "How it's pulled"],
      m.sources.map((r) => `<tr><td>${fmt(r.source)}</td><td>${fmt(r.what)}</td><td>${fmt(r.how)}</td></tr>`)) : "";
    const choices = (m.choices || []).length ? `<div class="mth-sub">Choices the skill makes</div>` + table(["Rule", "Current value", "Why"],
      m.choices.map((r) => `<tr><td>${fmt(r.rule)}</td><td>${fmt(r.value)}</td><td>${fmt(r.why)}</td></tr>`)) : "";
    const limits = (m.limits || []).length ? `<div class="mth-sub">What it can't see</div><ul class="mth-limits">${m.limits.map((l) => `<li>${fmt(l)}</li>`).join("")}</ul>` : "";
    return `<section class="mth" aria-label="Data methodology and sources"><div class="mth-hdr">Data methodology and sources</div><div class="mth-panel">${owner}${m.intro ? `<p class="mth-intro">${fmt(m.intro)}</p>` : ""}${score}${exampleBlock(m, ex)}${notScoredBlock(m)}${sources}${choices}${limits}</div></section>`;
  }

  // Renders the section for `tabId` into `el` (replacing its contents).
  window.renderMethodology = async function (el, tabId) {
    if (!el) return;
    ensureCss();
    try {
      if (!cache) cache = await fetch("data/methodology.json", { cache: "no-store" }).then((r) => r.json());
      const m = (cache.tabs || {})[tabId];
      if (!m) { el.innerHTML = ""; el.hidden = true; return; }
      el.hidden = false;
      let ex = null;
      if (m.example_from) {
        try { const sd = await fetch(m.example_from, { cache: "no-store" }).then((r) => r.json()); ex = (sd.watch_states || [])[0] || null; } catch (e) { ex = null; }
      }
      el.innerHTML = html(m, cache.updated, ex);
    } catch (e) {
      el.hidden = false;
      el.innerHTML = `<p class="mth-err">Couldn't load data/methodology.json.</p>`;
    }
  };
})();
