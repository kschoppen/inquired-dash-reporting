#!/usr/bin/env python3
"""Monthly paid-video views for the Dash and the campaign portfolio (stdlib only).

Writes data/paid-video.json: one entry per finished or current month, newest last. LinkedIn comes from the Marketing API
(adAnalytics, account LINKEDIN_AD_ACCOUNT_ID, monthly, pivoted by campaign). YouTube needs Google Ads credentials and
stays null until they are set. Earlier months are kept; the last two months are re-pulled each run (LinkedIn revises).
Env: LINKEDIN_ACCESS_TOKEN, LINKEDIN_AD_ACCOUNT_ID (names only are checked, values never printed).
  python3 scripts/paid_video.py [--since YYYY-MM]
"""
import json, os, sys, datetime, urllib.request, urllib.error

OUT = os.path.join(os.path.dirname(__file__), "..", "data", "paid-video.json")
VERSION = "202602"
BASE = "https://api.linkedin.com/rest"

def call(path, token):
    req = urllib.request.Request(BASE + path, headers={"Authorization": "Bearer " + token, "LinkedIn-Version": VERSION, "X-Restli-Protocol-Version": "2.0.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)

def campaign_name(acct, cid, token, cache):
    if cid not in cache:
        try:
            cache[cid] = call(f"/adAccounts/{acct}/adCampaigns/{cid}", token).get("name", cid)
        except urllib.error.HTTPError:
            cache[cid] = cid
    return cache[cid]

def linkedin(since, today):
    token, acct = os.environ.get("LINKEDIN_ACCESS_TOKEN"), os.environ.get("LINKEDIN_AD_ACCOUNT_ID", "")
    if not token or not acct.isdigit():
        return None, "LINKEDIN_ACCESS_TOKEN or LINKEDIN_AD_ACCOUNT_ID is not set"
    y, m = map(int, since.split("-"))
    q = (f"/adAnalytics?q=analytics&pivot=CAMPAIGN&timeGranularity=MONTHLY"
         f"&dateRange=(start:(year:{y},month:{m},day:1),end:(year:{today.year},month:{today.month},day:{today.day}))"
         f"&accounts=List(urn%3Ali%3AsponsoredAccount%3A{acct})&fields=dateRange,pivotValues,impressions,clicks,costInLocalCurrency,videoViews")
    try:
        els = call(q, token).get("elements", [])
    except urllib.error.HTTPError as e:
        return None, f"LinkedIn HTTP {e.code}"
    names, months = {}, {}
    for e in els:
        s = e["dateRange"]["start"]
        p = f"{s['year']}-{s['month']:02d}"
        cid = e["pivotValues"][0].rsplit(":", 1)[-1]
        c = months.setdefault(p, {"views": 0, "impressions": 0, "clicks": 0, "spend": 0.0, "campaigns": []})
        v, i, k, sp = e.get("videoViews", 0) or 0, e.get("impressions", 0) or 0, e.get("clicks", 0) or 0, round(float(e.get("costInLocalCurrency", 0) or 0), 2)
        c["views"] += v; c["impressions"] += i; c["clicks"] += k; c["spend"] = round(c["spend"] + sp, 2)
        c["campaigns"].append({"id": cid, "name": campaign_name(acct, cid, token, names), "views": v, "impressions": i, "spend": sp})
    return months, ""

def main():
    today = datetime.date.today()
    prev = json.load(open(OUT)) if os.path.exists(OUT) else {"months": []}
    keep = {m["period"]: m for m in prev.get("months", [])}
    first = (today.replace(day=1) - datetime.timedelta(days=1)).replace(day=1)  # last month's first day: re-pull last month and this one
    since = sys.argv[sys.argv.index("--since") + 1] if "--since" in sys.argv else first.strftime("%Y-%m")
    li, err = linkedin(since, today)
    if li is None:
        print("LinkedIn skipped:", err); sys.exit(1)
    for p, c in li.items():
        e = keep.setdefault(p, {"period": p})
        e["linkedin"] = c
        e.setdefault("youtube", None)
    out = {
        "updated": today.isoformat(),
        "note": "LinkedIn: Marketing API adAnalytics (videoViews), ad account 508696656, monthly, by campaign. YouTube: not pulled yet (needs Google Ads credentials), so it stays null, never zero.",
        "months": [keep[k] for k in sorted(keep)],
    }
    json.dump(out, open(OUT, "w"), indent=2); open(OUT, "a").write("\n")
    print(json.dumps({p: {"views": c["views"], "campaigns": len(c["campaigns"])} for p, c in li.items()}))

if __name__ == "__main__":
    main()
