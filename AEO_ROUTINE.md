# Site AEO audit: how `data/aeo-audit.json` is made

**This standalone routine is retired (2026-12-03).** The cloud routine `monthly-aeo-audit-cloud-routine` (8th of the month, MKT1 `mkt1_aeo_audit`) is disabled. The MKT1 tool kept timing out or failing on auth, and its output could not be reproduced. Do not re-enable it.

## What writes the audit now

The audit is a direct site check with no model in the loop. It runs as step 4b of the **AEO monthly measure** routine (5th of the month, 9:00am ET). Instructions live in `kschoppen/growth-marketing`:

- Routine: `routines/AEO_MEASURE_ROUTINE.md`
- Script: `growth-marketing/skills/aeo-coach/scripts/aeo_site_check.py`
- Fixed page sample: `Reporting/aeo-coach/site-pages.json` (9 pages: homepage, 4 product pages, 4 posts). Change it only with Kelsey; changing it breaks month-to-month comparison.

The script fetches the pages and `robots.txt`, runs 16 checks in three pillars (Crawlable, Understandable, Citable), and rewrites `data/aeo-audit.json`. It touches nothing else. `assets/app.js` (`aeoAuditSection`) renders the panel from that file, so never edit the HTML or JS for an audit change.

To run it by hand from a growth-marketing checkout:

```
python3 -I growth-marketing/skills/aeo-coach/scripts/aeo_site_check.py \
  --pages Reporting/aeo-coach/site-pages.json \
  --out <dash checkout>/data/aeo-audit.json --updated YYYY-MM-DD
```

It prints `SITE_CHECK_OK pages=.. pass=.. partial=.. fail=.. unchecked=.. p0=.. p1=.. p2=..` or `SITE_CHECK_FAIL ...`. If the homepage or `robots.txt` cannot be fetched it writes nothing. A page that cannot be fetched marks its checks as failed or partial and adds a P1 fix.

## File shape

```
{
  "updated": "YYYY-MM-DD",
  "source": "aeo_site_check.py ...",
  "site": "https://inquired.com",
  "pillars": [{"name": "Crawlable|Understandable|Citable", "checks": [{"check": "...", "status": "pass|partial|fail", "note": "..."}]}],
  "fixes": {"p0": ["..."], "p1": ["..."], "p2": ["..."]},
  "pages_checked": N,
  "pages_failed": N
}
```

The AEO tab badge reads "Direct site check" when `source` matches `aeo_site_check`, and "MKT1 AEO audit" for the old September file. The tab shows an "updated N days ago" pill that turns amber after 40 days and red after 60. A missed run shows up there, not in Healthchecks (plan is full). Each monthly run ends with a Slack DM from the Eddie bot that names the pass, partial and fail counts and any P0 fix.

## History

- 2026-09-29: last MKT1 audit.
- 2026-12-03: first direct check (11 pass, 3 partial, 2 fail, no P0).
