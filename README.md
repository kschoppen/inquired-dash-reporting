# inquirED Reporting Dashboard

A single Netlify site that hosts month-over-month reporting for every marketing reporting skill, each on its own tab. Slack stays a lightweight "here's the headline → go look" nudge; the dense charts/tables live here.

**Live:** Netlify, behind Google sign-in (inquired.com accounts only; gate in `netlify/edge-functions/auth-gate.ts`, flow in `netlify/functions/auth.mts`; needs GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, SESSION_SECRET in Netlify). Deploys on push to `main`.

## How it works (data-driven)
- **Each reporting skill emits a JSON history file** into `/data/` (e.g. `data/monthly-digest.json`). This is the month-over-month store — append a new entry each run.
- **The shell renders it.** `index.html` + `assets/app.js` fetch each tab's JSON and draw charts (Chart.js) + tables, with MoM / YoY deltas and seasonality framing. No chart logic lives in the skills.
- **Add a skill = drop a JSON + add one entry** to the `TABS` array in `assets/app.js`.

## Data contract (per `/data/<skill>.json`)
```jsonc
{
  "skill": "...", "title": "Tab label", "updated": "YYYY-MM-DD",
  "fiscal_year_start_month": 7,            // for YoY / FY framing
  "seasonality": { "note": "..." },         // optional, shown as a banner
  "months": [                               // append-only, oldest → newest
    { "period": "YYYY-MM", "label": "Mon YYYY",
      "funnel":  { "hih":n, "mql":n, "sql":n, "opp":n },
      "revenue": { "district_won":$, "school_won":$, "total_won":$, "nb_won":$, "wins":n,
                   "win_rate_count_pct":n, "win_rate_dollar_pct":n,
                   "by_segment": { "single_small": {"won":$,"lost":$}, ... } },
      "web":     { "sessions":n, "users":n, "views":n, "yoy": {"sessions":n,...} },
      "seo":     { "tracked":n, "top10":n, "avg_position":n } }
  ]
}
```
Use `null` for metrics not available in a given month — the dashboard renders gaps gracefully and fills them as history accrues. The shared contract is mirrored in `inquired-marketing/skills/_reporting-pattern/REFERENCE.md`.

## Tabs
- **Monthly Funnel & Revenue** — `monthly-marketing-digest` (live)
- **Content Performance**: the week-by-week trend of inquired.com content by product and type, copied every Monday from marketing-ops `performance-history.json` (the GTM hub's Performance page has every page, from the same numbers); `scripts/content_from_ops.py`
- **Search**: Google Ads and organic search together: the change plan and targets (`data/search-plan.json`, kept by the google-ads-advisor skill), weekly paid and organic results, the read-only Google Ads audit, paid/organic overlap, where Google Ads contacts end up in HubSpot (`scripts/search_crm.py`), a Google Ads cheat sheet (`data/search-guide.json`), and a "This week" panel of due items, alarms and wins (`scripts/search_alerts.py`, reading the change log `data/search-changes.json`; Kelsey gets a DM when it has anything). Built every Monday by `scripts/build_search.py` (`SEARCH_ROUTINE.md`); it never writes to Google Ads
- **State Signal (MQA)** — MQA/Engaged accounts ranked by state, surfacing which states have the most actionable warm accounts (no sales contact in 60+ days); refreshed Mondays via `SIGNALS_ROUTINE.md` PHASE A, owned by the `state-signal-refresh` skill (live). Policy context + tailored outreach templates not yet built — see the tab's own caveats.
- **Account Pulse (MQA)** — `account-pulse.html`, rendered from `data/account-pulse.json`: Pass to Sales ranking, marketing's down-funnel impact, moves this week, stale MQAs with Demote / Recycle / Escalate decisions (Airtable "Account Decisions" log via `netlify/functions/*-account-decision*.js`), 12-week trend. Refreshed Mondays 7:30am ET via `PULSE_ROUTINE.md` + `scripts/build_account_pulse.py` (live)
- _planned:_ Weekly Funnel · Competitor · SEO

## Local preview
Open `index.html` in a browser, or `python3 -m http.server` from the repo root (needed so `fetch()` can read `/data`). The site is behind Google sign-in, so deploys can't be curl-verified — verify locally before pushing (`netlify dev` needs a `.env` with the three sign-in variables).
