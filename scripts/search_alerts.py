#!/usr/bin/env python3
"""Work out what Kelsey needs to know this week on the Search tab: due, alarms, wins.

Reads data/search.json (paid, organic, crm, plan), data/search-changes.json (change log and review dates,
kept by the google-ads-advisor skill) and the previous run's baseline. Writes data/search.json -> "alerts"
and prints a JSON summary the Monday routine turns into a DM (SEARCH_ROUTINE.md, STEP 4).

  due     things to do this week (follow-ups, negatives review, monthly proposal, quarterly check)
  alarms  numbers that usually mean something broke (tracking, billing, a big drop)
  wins    numbers worth celebrating (new opportunities, customers or won deals; targets reached; best week)

Run after build_search.py and search_crm.py. Never calls any API. Exit 0 always (alerts are advisory).
"""
import datetime as dt, json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "search.json")
CHANGES = os.path.join(ROOT, "data", "search-changes.json")
WEEKLY_PLAN = 9000 / 90 * 7          # replaced by plan.targets.spend_90d when present


def day(s):
    return dt.date.fromisoformat(s) if s else None


def holiday_week(week_start):
    """Thanksgiving week and Dec 20 to Jan 3: school breaks, so traffic drops are expected."""
    w = day(week_start); end = w + dt.timedelta(days=6)
    nov1 = dt.date(w.year, 11, 1)
    thanks = nov1 + dt.timedelta(days=(3 - nov1.weekday()) % 7 + 21)
    if w <= thanks <= end:
        return True
    return any(dt.date(y, 12, 20) <= d <= dt.date(y + 1, 1, 3) for d in (w, end) for y in (d.year - 1, d.year))


def usd(x):
    return f"${x:,.0f}"


def main():
    d = json.load(open(OUT))
    log = json.load(open(CHANGES)) if os.path.exists(CHANGES) else {"reviews": {}, "changes": []}
    today = dt.date.today()
    plan = d.get("plan") or {}; T = plan.get("targets") or {}
    paid, org, crm = d.get("paid") or {}, d.get("organic") or {}, d.get("crm") or {}
    base = (d.get("alerts") or {}).get("baseline") or {}
    due, alarms, wins = [], [], []

    # ---- due
    for c in log.get("changes", []):
        for k in ("7", "14"):
            f = day(c.get(f"follow_up_{k}"))
            if f and not c.get(f"result_{k}") and f <= today + dt.timedelta(days=6):
                due.append(f"{k}-day follow-up on {c.get('item') or c.get('campaign')} ({c.get('campaign')}), due {f:%b %-d}. "
                           "Say \"follow up on google ads changes\".")
    rv = log.get("reviews", {})
    neg = day(rv.get("negatives"))
    if not neg or (today - neg).days >= 13:
        due.append("Search-term and negatives review (every 2 weeks). Say \"audit google ads\".")
    prop = day(rv.get("proposal"))
    if not prop or (prop.year, prop.month) != (today.year, today.month):
        due.append(f"Monthly proposal for {today:%B}: at most one yellow change per campaign, one red in the account. Say \"google ads proposal\".")
    nq = day(rv.get("next_quarterly"))
    if nq and today >= nq - dt.timedelta(days=6):
        due.append(f"Quarterly check, due {nq:%b %-d}: Google changes and the API deadline (\"google ads research\"), "
                   "a 180-day audit, targets, budget split, conversion values, the agency question.")

    # ---- paid: last complete week
    weeks = [w for w in paid.get("weeks", []) if w.get("complete")]
    plan_wk = (T.get("spend_90d", {}).get("value") or 9000) / 90 * 7 if T else WEEKLY_PLAN
    if weeks:
        w = weeks[-1]; label = f"week of {day(w['week']):%b %-d}"
        conv = w["brand_conv"] + w["nonbrand_conv"]
        if w["spend"] > 100 and conv == 0:
            alarms.append(f"Google Ads: {usd(w['spend'])} spent and zero conversions in the {label}. Check conversion tracking first.")
        if w["spend"] > plan_wk * 1.3:
            alarms.append(f"Google Ads spend {usd(w['spend'])} in the {label}, over 130% of plan ({usd(plan_wk)} a week).")
        if w["spend"] < plan_wk * 0.5 and not holiday_week(w["week"]):
            alarms.append(f"Google Ads spend only {usd(w['spend'])} in the {label} (plan {usd(plan_wk)}). Ads may be paused, "
                          "limited or a card declined: check Billing in Google Ads.")
        nb = [x["nonbrand_conv"] for x in weeks]
        if len(nb) >= 6 and nb[-1] > 0 and nb[-1] >= max(nb[:-1]):
            wins.append(f"Best week for non-brand Google Ads conversions in {len(nb)} weeks: {nb[-1]:.0f} in the {label}.")
    if paid and sum((paid.get("hubspot_imports") or {}).values()) == 0:
        alarms.append("No HubSpot lifecycle imports (Lead, MQL, SQL) reached Google Ads in 90 days. The offline import may be broken.")
    seen = set(base.get("high_findings", []))
    highs = [f["check"] for f in paid.get("findings", []) if f.get("severity") == "high"]
    if base:
        for f in paid.get("findings", []):
            if f.get("severity") == "high" and f["check"] not in seen:
                alarms.append(f"New high finding: {f['finding']}")
    cpa = (paid.get("nonbrand") or {}).get("cpa"); tgt = (T.get("nonbrand_cpa") or {}).get("value")
    if cpa and tgt and cpa <= tgt and (base.get("nonbrand_cpa") is None or base["nonbrand_cpa"] > tgt):
        wins.append(f"Non-brand cost per conversion is {usd(cpa)}, at or under the {usd(tgt)} target.")

    # ---- organic
    ow = [w for w in org.get("weeks", []) if w.get("complete")]
    if len(ow) >= 5:
        last, prior = ow[-1], ow[-5:-1]
        avg = sum(x["nonbrand_clicks"] for x in prior) / 4
        if avg and last["nonbrand_clicks"] < avg * 0.6 and not holiday_week(last["week"]):
            alarms.append(f"Organic non-brand clicks fell to {last['nonbrand_clicks']} in the week of {day(last['week']):%b %-d}, "
                          f"down {1 - last['nonbrand_clicks'] / avg:.0%} on the 4-week average. Check Search Console for an indexing or site problem.")
    ly, nb_now = org.get("nonbrand_clicks_last_year"), org.get("nonbrand_clicks")
    yoy = (nb_now / ly - 1) if ly else None
    ytgt = (T.get("organic_nonbrand_yoy") or {}).get("value")
    if yoy is not None and ytgt is not None and yoy >= ytgt + 0.10 and (base.get("organic_yoy") is None or base["organic_yoy"] < ytgt + 0.10):
        wins.append(f"Organic non-brand clicks are up {yoy:.0%} on last year, well past the {ytgt:.0%} target.")
    top10 = (org.get("semrush") or {}).get("top10")
    if top10 and base.get("top10") and top10 > base["top10"]:
        wins.append(f"Tracked keywords in the top 10 rose to {top10} (from {base['top10']}).")

    # ---- CRM
    r = crm.get("reached") or {}; won = ((crm.get("deals") or {}).get("won") or {})
    for k, name in (("opportunity", "opportunity"), ("customer", "customer")):
        if base.get(k) is not None and r.get(k, 0) > base[k]:
            n = r[k] - base[k]; wins.append(f"{n} more Google Ads contact{'s' if n > 1 else ''} reached {name} this week ({r[k]} in the last 12 months).")
    if base.get("won") is not None and won.get("count", 0) > base["won"]:
        n = won["count"] - base["won"]; wins.append(f"{n} new won deal{'s' if n > 1 else ''} on Google Ads contacts ({usd(won.get('amount', 0))} won in the last 12 months).")

    baseline = {"high_findings": highs or base.get("high_findings", []), "nonbrand_cpa": cpa,
                "organic_yoy": yoy, "top10": top10 or base.get("top10"),
                "opportunity": r.get("opportunity"), "customer": r.get("customer"), "won": won.get("count")}
    d["alerts"] = {"computed": str(today), "due": due, "alarms": alarms, "wins": wins, "baseline": baseline}
    json.dump(d, open(OUT, "w"), indent=1, ensure_ascii=False)
    print(json.dumps({"status": "written", "due": due, "alarms": alarms, "wins": wins,
                      "notify": bool(due or alarms or wins)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
