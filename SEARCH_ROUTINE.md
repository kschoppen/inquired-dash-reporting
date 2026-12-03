# Monday Search Update: Routine Instructions

Run UNATTENDED every Monday at 10am ET, after the Dash (6am), Signals (8am) and CI weekly (9am) routines. Complete ALL steps in order. NEVER ask questions. NEVER fabricate data. America/Detroit for all dates.

This routine owns the **Search** tab (Google Ads + organic search). It writes `data/search.json` and nothing else. `data/search-plan.json` belongs to the google-ads-advisor skill and is read here, never edited. `assets/app.js` (`renderSearch`) renders the tab, so never edit the HTML or JS.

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

Credentials come from the environment (never print them): `GOOGLE_ADS_CLIENT_ID`, `GOOGLE_ADS_CLIENT_SECRET`, `GOOGLE_ADS_REFRESH_TOKEN`, `GOOGLE_ADS_CUSTOMER_ID` (and `GOOGLE_ADS_LOGIN_CUSTOMER_ID` if set), plus `GSC_CLIENT_ID`, `GSC_CLIENT_SECRET`, `GSC_REFRESH_TOKEN`. See `PAID_ADS_SETUP.md` for Google Ads errors.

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

## STEP 3: Push

Only if STEP 2 wrote the file:

```bash
git pull --rebase origin main
git add data/search.json
git commit -m "Weekly search update — $(date +%Y-%m-%d)"
git push origin HEAD:main
git fetch origin && git log --oneline -2 origin/main
```

On a rebase conflict, keep the remote version of every file except `data/search.json`.

## STEP 4: DM Kelsey only when needed

Kelsey gets a DM only when something failed or she must act (an expired token, `invalid_grant`, a half kept from last week). A clean run posts nothing; the Healthchecks success ping is the all-clear.

When needed: one DM to Kelsey (user ID `U06QR3G0CCA`) as the Eddie bot using `$CLAWRENCE_BOT_TOKEN` (`conversations.open`, then `chat.postMessage`; never echo tokens):

```
*🔎 Search update — [Mon D]*
• [✓/✗] Google Ads (read-only audit) → data/search.json [spend $N, N findings | why it was kept]
• [✓/✗] Search Console → data/search.json [N non-brand clicks | why it was kept]
• [✓/✗] Deployed → inquired-marketing-dash.netlify.app [SHA]
```

For `invalid_grant` on Google Ads, say the refresh token needs re-minting (see `PAID_ADS_SETUP.md`); for Search Console, see `scripts/gsc_brand_lift.py`'s header.

## STEP 5: Healthchecks final ping

- **Success** (both halves `ok` and pushed): `[ -n "$HC_SEARCH_URL" ] && curl -fsS -m 10 --retry 3 ${HC_SEARCH_URL}`
- **Anything else:** `[ -n "$HC_SEARCH_URL" ] && curl -fsS -m 10 --retry 3 ${HC_SEARCH_URL}/fail`

Never ping success on a partial run.
