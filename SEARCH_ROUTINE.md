# Monday Search Update: Routine Instructions

Run UNATTENDED every Monday at 10am ET, after the Dash (6am), Signals (8am) and CI weekly (9am) routines. Complete ALL steps in order. NEVER ask questions. NEVER fabricate data. America/Detroit for all dates.

This routine owns the **Search** tab (Google Ads + organic search). It writes `data/search.json` and nothing else. `data/search-plan.json` (plan and targets) and `data/search-changes.json` (change log and review dates) belong to the google-ads-advisor skill, and `data/search-guide.json` (the cheat sheet) is edited by hand; all three are read here, never edited. `assets/app.js` (`renderSearch`) renders the tab, so never edit the HTML or JS.

**Read-only rule (Kelsey, 2026-12-03):** never change anything in Google Ads. The audit script can only call `googleAds:searchStream` (reporting). Do not call any other Google Ads endpoint, not even a validate-only mutate.

Repo in workspace: `kschoppen/inquired-dash-reporting` → inquired-marketing-dash.netlify.app

Healthchecks: the ping URL is `${HC_SEARCH_URL}`, a cloud environment variable. Use it only inside the curl pings below and never print it. If it is empty, skip the pings and say so in the run's report.

---

## STEP 0: Setup

```bash
git config --global user.email k.schoppen@inquired.com
git config --global user.name 'Search Update (cloud routine)'
[ -n "$HC_SEARCH_URL" ] && curl -fsS -m 10 --retry 3 ${HC_SEARCH_URL}/start || true
```

Credentials come from the environment (never print them): `GOOGLE_ADS_CLIENT_ID`, `GOOGLE_ADS_CLIENT_SECRET`, `GOOGLE_ADS_REFRESH_TOKEN`, `GOOGLE_ADS_CUSTOMER_ID` (and `GOOGLE_ADS_LOGIN_CUSTOMER_ID` if set), plus `GSC_CLIENT_ID`, `GSC_CLIENT_SECRET`, `GSC_REFRESH_TOKEN`. For the Google Analytics 4 panels (site sessions by section, paid sessions by product) it also reads `GA4_CLIENT_ID`, `GA4_CLIENT_SECRET`, `GA4_REFRESH_TOKEN` (read-only, same as `scripts/ga4_monthly_backfill.py`). If they are missing, the GA4 block keeps last week's data and the build reports `GA4 not refreshed` in its flags; mention that in the run's report and carry on. See `PAID_ADS_SETUP.md` for Google Ads errors.

## STEP 1: Get the audit script

The paid half runs the google-ads-advisor audit from the growth-marketing plugin, so the checks live in one place.

```bash
rm -rf /tmp/gm && git clone --quiet --depth 1 https://github.com/kschoppen/growth-marketing.git /tmp/gm
```

If the clone is refused, call the `add_repo` tool (owner `kschoppen`, repo `growth-marketing`, access `read`) and run the clone again. If it is still refused, run STEP 2 anyway: the script keeps last week's paid block and refreshes organic.

## STEP 2: Build the data

```bash
cd inquired-dash-reporting
python3 -I scripts/build_search.py --gads /tmp/gm/growth-marketing/skills/google-ads-advisor/scripts/gads.py
```

The last line is a JSON summary: `paid` and `organic` are each `ok` or `kept previous`, and `flags` say why a half was kept. Exit 1 means both halves failed and nothing was written; go to STEP 4 and ping `/fail`.

## STEP 2b: CRM funnel (HubSpot connector, read-only)

Powers the "Where Google Ads contacts end up in HubSpot" panel. Window: the last 365 days (`<start>` = today minus 365 days). Google Ads contacts are those with `hs_analytics_source = 'PAID_SEARCH'` and `createdate >= '<start>'` and (`hs_analytics_source_data_1 LIKE 'sonar |%'` OR `hs_analytics_source_data_1 = 'ss_elem_social_studies_generic'`). Call it the FILTER below. Use `query_crm_data` (verbosity LOW):

1. `SELECT COUNT(*) FROM CONTACT WHERE <FILTER>` → `contacts`.
2. The same with `AND hs_v2_date_entered_marketingqualifiedlead IS NOT NULL`, then `..._salesqualifiedlead`, `..._opportunity`, `..._customer` → `reached.mql`, `.sql`, `.opportunity`, `.customer`.
3. The same with `AND num_associated_deals > 0` → `with_deals`.
4. `SELECT hs_is_closed_won, hs_is_closed, COUNT(*), SUM(amount_in_home_currency) FROM DEAL WHERE` the FILTER with every contact property prefixed `CONTACT.`, `AND createdate >= '<start>' GROUP BY hs_is_closed_won, hs_is_closed` → `deals.won` (closed, won), `deals.lost` (closed, not won), `deals.open` (not closed), each `{count, amount}`.
5. `SELECT hs_analytics_source_data_1, lifecyclestage, COUNT(*) FROM CONTACT WHERE <FILTER> GROUP BY hs_analytics_source_data_1, lifecyclestage` → `by_campaign`: one row per campaign with `lead`, `mql`, `opportunity`, `customer` (current stage counts; label `ss_elem_social_studies_generic` as "ss_elem_social_studies_generic (before Sonar)"), sorted by total descending.

Write them to `/tmp/crm.json` in the shape `scripts/search_crm.py` documents (with `window.start` / `window.end`), then:

```bash
python3 -I scripts/search_crm.py /tmp/crm.json
```

Exit 2 means a number failed validation: the panel keeps last week's funnel; mark ✗ in the DM. If the HubSpot connector is unavailable, skip this step, keep last week's funnel and mark ✗.

## STEP 2b2: Keyword funnel (HubSpot connector, read-only)

Powers the "Search keywords in HubSpot" panel and the contact columns of the keyword table. Same window and FILTER as STEP 2b. Three `query_crm_data` calls (verbosity LOW), each `SELECT hs_analytics_source_data_2, COUNT(*) FROM CONTACT WHERE <FILTER> [extra] GROUP BY hs_analytics_source_data_2 ORDER BY COUNT(*) DESC LIMIT 60`:

1. no extra condition → `contacts`.
2. `AND hs_v2_date_entered_marketingqualifiedlead IS NOT NULL` → `mql`.
3. `AND hs_v2_date_entered_salesqualifiedlead IS NOT NULL` → `sql`.

Write one row per keyword to `/tmp/kw.json` as `{"window": {"start": "<start>", "end": "<today>"}, "rows": [{"keyword", "contacts", "mql", "sql"}]}` (a keyword missing from query 2 or 3 has 0), then:

```bash
python3 -I scripts/search_keywords_crm.py /tmp/kw.json
```

The script relabels the ID-style and "unknown keywords" values as "(no keyword recorded)". Exit 2 means a number failed validation: the panel keeps last week's table; mark ✗ in the DM. If the HubSpot connector is unavailable, skip this step and mark ✗.

## STEP 2c: This week's alerts

```bash
python3 -I scripts/search_alerts.py
```

Run it even if STEP 2b was skipped. It prints JSON with `due`, `alarms`, `wins` and `notify`, and writes them to the tab's "This week" panel. Keep the printed JSON for STEP 4. It never calls an API.

## STEP 3: Push

Only if STEP 2 wrote the file:

```bash
git add data/search.json
git commit -m "Weekly search update — $(date +%Y-%m-%d)"
git pull --rebase origin main
git push origin HEAD:main
git fetch origin && git log --oneline -2 origin/main
```

On a rebase conflict, keep the remote version of every file except `data/search.json`.

## STEP 4: DM Kelsey when there is something to know

Send one DM when `notify` from STEP 2c is true (something due, an alarm or a win) OR anything failed (an expired token, `invalid_grant`, a half kept from last week, the funnel kept). A clean run with nothing due, no alarms and no wins posts nothing; the Healthchecks success ping is the all-clear.

Send it to Kelsey (user ID `U06QR3G0CCA`) as the Eddie bot using `$CLAWRENCE_BOT_TOKEN` (`conversations.open`, then `chat.postMessage`; never echo tokens). Use the alert text exactly as printed; leave out any empty section and the run line when all four are ✓:

```
*🔎 Search update — [Mon D]*
*Needs a look*
• [each alarm]
*Good news*
• [each win]
*Due this week*
• [each due item]
Run: [✓/✗] Google Ads · [✓/✗] Search Console · [✓/✗] HubSpot funnel · [✓/✗] Deployed [SHA] [· why anything was kept]
<https://inquired-marketing-dash.netlify.app/#search|Open the Search tab>
```

For `invalid_grant` on Google Ads, say the refresh token needs re-minting (see `PAID_ADS_SETUP.md`); for Search Console, see `scripts/gsc_brand_lift.py`'s header.

## STEP 5: Healthchecks final ping

- **Success** (both halves `ok`, the funnel written, alerts computed, and pushed; due items, alarms and wins don't make a run a failure): `[ -n "$HC_SEARCH_URL" ] && curl -fsS -m 10 --retry 3 ${HC_SEARCH_URL}`
- **Anything else:** `[ -n "$HC_SEARCH_URL" ] && curl -fsS -m 10 --retry 3 ${HC_SEARCH_URL}/fail`

Never ping success on a partial run.
