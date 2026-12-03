#!/usr/bin/env python3
"""Search tab (Google Ads + organic search) -> data/search.json. READ-ONLY on every source.

Paid: the google-ads-advisor audit script (growth-marketing plugin), imported, never copied, so the
checks live in one place. It can only call googleAds:searchStream; nothing here writes to Google Ads.
Organic: Google Search Console Search Analytics (read-only scope), plus the Semrush keyword ranks the
monthly digest already writes to data/monthly-digest.json.
Plan and targets: data/search-plan.json, kept by the google-ads-advisor skill.
CRM funnel: the `crm` block is written by scripts/search_crm.py from HubSpot (the routine queries it); kept here.
Alerts: the `alerts` block (due, alarms, wins) is written by scripts/search_alerts.py; kept here so its baseline survives.

Credentials: env vars first (cloud routine), else 1Password "Marketing automation" via `op` (local).
  Google Ads: GOOGLE_ADS_CLIENT_ID / _CLIENT_SECRET / _REFRESH_TOKEN / _CUSTOMER_ID (/ _LOGIN_CUSTOMER_ID)
  Search Console: GSC_CLIENT_ID / GSC_CLIENT_SECRET / GSC_REFRESH_TOKEN
Values are never printed.

Usage: python3 scripts/build_search.py [--gads PATH/TO/gads.py]
  gads.py default: $GADS_PY, then the local workspace clone, then /tmp/gm (cloud clone).

Exit: 0 written (stdout JSON summary); 1 hard error, data/search.json untouched.
A failing half (paid or organic) keeps that half's previous block and is flagged.
"""
import datetime as dt, importlib.util, json, os, re, subprocess, sys, time, urllib.error, urllib.parse, urllib.request
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "search.json")
PLAN = os.path.join(ROOT, "data", "search-plan.json")
DIGEST = os.path.join(ROOT, "data", "monthly-digest.json")
GADS_REL = "growth-marketing/skills/google-ads-advisor/scripts/gads.py"
GADS_CANDIDATES = [os.environ.get("GADS_PY", ""),
                   os.path.join(os.path.dirname(ROOT), "growth-marketing", GADS_REL),
                   os.path.join("/tmp/gm", GADS_REL)]
# Brand: inquirED and its misspellings (inquire ed, inquied, inqured), product names, and the founder's name.
BRAND_RE = re.compile(r"\binq\w*\s?ed\b|inquiry journeys?|inkwell|great first eight|gf8|shanti elangovan", re.I)
# Organic queries a buyer would type (curriculum shopping), for the near-page-one list.
BUYER_RE = re.compile(r"curriculum|program|social studies|\bela\b|literacy|reading|language arts|knowledge|inquiry|pre-?k|\btk\b|k-?2|kindergarten|elementary|hqim|c3", re.I)
DAYS, WEEKS = 90, 13
flags = []


def load_gads(path):
    spec = importlib.util.spec_from_file_location("gads", path)
    mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
    return mod


def m(r, k, cast=float):
    return cast(r.get("metrics", {}).get(k, 0) or 0)


def product_of(name):
    n = name.lower()
    if "brand" in n: return "Brand"
    if "social studies" in n: return "Inquiry Journeys"
    if "ela" in n: return "Inkwell"
    if "pre-k" in n or "first eight" in n or "gf8" in n: return "Great First Eight"
    return "Other"


# ---------------------------------------------------------------- paid

def build_paid(g, start, end):
    start30 = dt.date.today() - dt.timedelta(days=29)
    raw = {}
    for name, q in g.queries(start, end, start30).items():
        try:
            raw[name] = g.search(q)
        except RuntimeError as e:
            flags.append(f"Google Ads {name}: {str(e)[:160]}"); raw[name] = []
    wk_start = end - dt.timedelta(days=end.weekday()) - dt.timedelta(weeks=WEEKS)
    weekly = g.search("SELECT campaign.name, segments.week, metrics.cost_micros, metrics.conversions FROM campaign "
                      f"WHERE segments.date BETWEEN '{wk_start}' AND '{end}' AND metrics.impressions > 0")
    cfg = json.load(open(g.CONFIG)); cfg["_days"] = DAYS
    res = g.checks(raw, cfg)

    budgets = {r["campaign"]["name"]: int(r.get("campaignBudget", {}).get("amountMicros", 0)) / 1e6 for r in raw["campaigns"]}
    camps = []
    for r in raw["campaign_perf"]:
        n = r["campaign"]["name"]; sp, cv = m(r, "costMicros") / 1e6, m(r, "conversions")
        lost = r["metrics"].get("searchBudgetLostImpressionShare")
        camps.append({"name": g.short(n), "product": product_of(n), "type": r["campaign"]["advertisingChannelType"],
                      "status": r["campaign"]["status"], "daily_budget": round(budgets.get(n, 0), 2),
                      "spend": round(sp, 2), "clicks": m(r, "clicks", int), "conversions": round(cv, 1),
                      "cpa": round(sp / cv, 2) if cv else None,
                      "budget_lost_is": round(float(lost), 3) if lost is not None else None})
    camps.sort(key=lambda c: -c["spend"])
    tot = lambda rows, k: round(sum(c[k] for c in rows), 2)
    brand = [c for c in camps if c["product"] == "Brand"]; nb = [c for c in camps if c["product"] != "Brand"]
    nb_sp, nb_cv = tot(nb, "spend"), tot(nb, "conversions")

    wk = defaultdict(lambda: {"spend": 0.0, "brand_conv": 0.0, "nonbrand_conv": 0.0})
    for r in weekly:
        w = wk[r["segments"]["week"]]; w["spend"] += m(r, "costMicros") / 1e6
        w["brand_conv" if product_of(r["campaign"]["name"]) == "Brand" else "nonbrand_conv"] += m(r, "conversions")
    weeks = [{"week": k, **{kk: round(v, 1) for kk, v in wk[k].items()},
              "complete": dt.date.fromisoformat(k) + dt.timedelta(days=6) <= end} for k in sorted(wk)]

    terms = defaultdict(lambda: {"cost": 0.0, "clicks": 0, "conv": 0.0, "campaigns": set()})
    for r in raw["search_terms"]:
        t = terms[r["searchTermView"]["searchTerm"].lower()]
        t["cost"] += m(r, "costMicros") / 1e6; t["clicks"] += m(r, "clicks", int); t["conv"] += m(r, "conversions")
        t["campaigns"].add(g.short(r["campaign"]["name"]))

    imports = defaultdict(float)
    for r in raw["conv_by_action"]:
        a = r["segments"]["conversionActionName"]
        if a.lower().startswith("hubspot"): imports[a] += m(r, "allConversions")

    findings = tidy_findings(res["findings"])
    paid = {"window": {"start": str(start), "end": str(end), "days": DAYS},
            "spend": tot(camps, "spend"), "conversions": tot(camps, "conversions"),
            "brand": {"spend": tot(brand, "spend"), "conversions": tot(brand, "conversions")},
            "nonbrand": {"spend": nb_sp, "conversions": nb_cv, "cpa": round(nb_sp / nb_cv, 2) if nb_cv else None},
            "zero_conv_term_share": next((round(float(re.search(r"(\d+)%", f["finding"]).group(1)) / 100, 2)
                                          for f in findings if f["check"] == "search_term_waste"), None),
            "hubspot_imports": {k.replace("HubSpot - ", ""): round(v) for k, v in sorted(imports.items())},
            "changes_30d": len(raw["changes"]),
            "campaigns": camps, "weeks": weeks, "findings": findings}
    paid["_skip"] = [p for v in cfg.get("negative_candidate_patterns", {}).values() for p in v]
    return paid, terms


LABELS = {"competitors": "competitor names", "non_buyer_intent": "non-buyer intent (free, worksheets, games)",
          "ela_grades_6_plus": "grades 6+ ELA", "foundational_skills": "phonics and foundational skills"}


def tidy_findings(raw):
    """Reader-facing wording: theme labels, campaign names inline, budget findings merged into one."""
    out, budget = [], []
    for f in raw:
        ev = list(f.get("evidence") or [])
        text = re.sub(r" See references/\S+ before promoting any\.", "", f["finding"])
        text = re.sub(r"match '(\w+)'", lambda mm: "are " + LABELS.get(mm.group(1), mm.group(1)), text)
        if f["check"] == "budget_limited":
            pct = re.search(r"(\d+)%", text)
            budget.append(f"{ev[0] if ev else '?'}: {pct.group(1) if pct else '?'}% lost"); continue
        if f["check"] == "ad_strength" and len(ev) == 1:
            text = f"{ev[0].split(':')[0]}: live ad rated Poor."; ev = [f"Spend in the window:{ev[0].split(':', 1)[1]}"]
        out.append({"severity": f["severity"], "check": f["check"], "finding": text,
                    "dollars": round(f["dollars"]) if f.get("dollars") else None, "evidence": ev[:6]})
    if budget:
        out.append({"severity": "medium", "check": "budget_limited", "dollars": None, "evidence": budget,
                    "finding": f"{len(budget)} campaigns lose 20% or more of their impressions to budget. Cut waste before adding money."})
    return out


# ---------------------------------------------------------------- organic

def op_field(item, field):
    try:
        return subprocess.check_output(["op", "item", "get", item, "--vault", "Marketing automation", "--fields",
                                        f"label={field}", "--reveal"], text=True, stderr=subprocess.DEVNULL).strip()
    except Exception:
        return ""


def gsc_token():
    c = {k: os.environ.get(k) or op_field("Google: Search Console OAuth (client ID, secret, refresh token)", k)
         for k in ("GSC_CLIENT_ID", "GSC_CLIENT_SECRET", "GSC_REFRESH_TOKEN")}
    if not all(c.values()):
        raise RuntimeError("Search Console credentials not set")
    body = urllib.parse.urlencode({"client_id": c["GSC_CLIENT_ID"], "client_secret": c["GSC_CLIENT_SECRET"],
                                   "refresh_token": c["GSC_REFRESH_TOKEN"], "grant_type": "refresh_token"}).encode()
    return json.load(urllib.request.urlopen("https://oauth2.googleapis.com/token", body, timeout=60))["access_token"]


def gsc(tok, site, payload):
    url = f"https://www.googleapis.com/webmasters/v3/sites/{urllib.parse.quote(site, safe='')}/searchAnalytics/query"
    req = urllib.request.Request(url, json.dumps(payload).encode(),
                                 {"Authorization": "Bearer " + tok, "Content-Type": "application/json"})
    for attempt in range(4):                          # GSC returns brief 5xx now and then
        try:
            return json.load(urllib.request.urlopen(req, timeout=60)).get("rows", [])
        except urllib.error.HTTPError as e:
            if e.code < 500 or attempt == 3: raise
            time.sleep(5 * (attempt + 1))


def build_organic():
    tok = gsc_token()
    sites = json.load(urllib.request.urlopen(urllib.request.Request(
        "https://www.googleapis.com/webmasters/v3/sites", headers={"Authorization": "Bearer " + tok}), timeout=60))
    names = [s["siteUrl"] for s in sites.get("siteEntry", [])]
    site = next((s for s in names if s == "sc-domain:inquired.com"), None) or next(s for s in names if "inquired.com" in s)
    end = dt.date.today() - dt.timedelta(days=3)          # GSC finalizes 2-3 days late
    start = end - dt.timedelta(days=DAYS - 1)
    win = {"startDate": str(start), "endDate": str(end)}
    brand_f = [{"filters": [{"dimension": "query", "operator": "includingRegex",
                             "expression": "(?i)" + BRAND_RE.pattern.replace("(?:", "(")}]}]
    wk_start = end - dt.timedelta(days=end.weekday()) - dt.timedelta(weeks=WEEKS)
    daily = gsc(tok, site, {"startDate": str(wk_start), "endDate": str(end), "dimensions": ["date"], "rowLimit": 500})
    daily_b = gsc(tok, site, {"startDate": str(wk_start), "endDate": str(end), "dimensions": ["date"],
                              "dimensionFilterGroups": brand_f, "rowLimit": 500})
    bmap = {r["keys"][0]: r["clicks"] for r in daily_b}
    wk = defaultdict(lambda: {"clicks": 0, "brand_clicks": 0, "days": 0})
    for r in daily:
        d = dt.date.fromisoformat(r["keys"][0]); k = str(d - dt.timedelta(days=d.weekday()))
        wk[k]["clicks"] += r["clicks"]; wk[k]["brand_clicks"] += bmap.get(r["keys"][0], 0); wk[k]["days"] += 1
    weeks = [{"week": k, "clicks": int(v["clicks"]), "nonbrand_clicks": int(v["clicks"] - v["brand_clicks"]),
              "complete": v["days"] == 7} for k, v in sorted(wk.items())]

    qrows = gsc(tok, site, {**win, "dimensions": ["query"], "rowLimit": 5000})
    queries = {r["keys"][0].lower(): r for r in qrows}
    tot = gsc(tok, site, {**win, "rowLimit": 1})
    totb = gsc(tok, site, {**win, "dimensionFilterGroups": brand_f, "rowLimit": 1})
    clicks = int(tot[0]["clicks"]) if tot else 0; bclicks = int(totb[0]["clicks"]) if totb else 0
    ly = {"startDate": str(start - dt.timedelta(days=364)), "endDate": str(end - dt.timedelta(days=364))}
    ly_tot = gsc(tok, site, {**ly, "rowLimit": 1}); ly_b = gsc(tok, site, {**ly, "dimensionFilterGroups": brand_f, "rowLimit": 1})
    ly_nonbrand = (int(ly_tot[0]["clicks"]) - (int(ly_b[0]["clicks"]) if ly_b else 0)) if ly_tot else None
    nonbrand = [r for r in qrows if not BRAND_RE.search(r["keys"][0])]
    top_q = [{"query": r["keys"][0], "clicks": int(r["clicks"]), "impressions": int(r["impressions"]),
              "position": round(r["position"], 1)} for r in sorted(nonbrand, key=lambda r: -r["clicks"])[:15]]
    near = [{"query": r["keys"][0], "clicks": int(r["clicks"]), "impressions": int(r["impressions"]),
             "position": round(r["position"], 1)}
            for r in sorted([r for r in nonbrand if 4 <= r["position"] <= 15 and BUYER_RE.search(r["keys"][0])], key=lambda r: -r["impressions"])[:10]]
    prows = gsc(tok, site, {**win, "dimensions": ["page"], "rowLimit": 15})
    pages = [{"page": r["keys"][0].replace("https://www.inquired.com", "").replace("https://inquired.com", "") or "/",
              "clicks": int(r["clicks"]), "impressions": int(r["impressions"]), "position": round(r["position"], 1)} for r in prows]

    sem = None
    try:
        dg = json.load(open(DIGEST)); last = dg["months"][-1]
        sem = {"period": last.get("period"), "tracked": last.get("seo", {}).get("tracked"),
               "top10": last.get("seo", {}).get("top10"),
               "topics": [{"topic": t["topic"], "tracked": t.get("tracked"), "top10": t.get("top10")}
                          for t in dg.get("seo_topics", [])]}
    except Exception as e:
        flags.append(f"Semrush block skipped: {e}")
    organic = {"window": {"start": str(start), "end": str(end), "days": DAYS}, "site": site,
               "clicks": clicks, "brand_clicks": bclicks, "nonbrand_clicks": clicks - bclicks,
               "nonbrand_clicks_last_year": ly_nonbrand, "last_year_window": {"start": ly["startDate"], "end": ly["endDate"]},
               "weeks": weeks, "top_queries": top_q, "near_page_one": near, "top_pages": pages, "semrush": sem}
    return organic, queries


def build_overlap(terms, queries, skip):
    """Paid terms we also rank top 3 for, and converting paid terms with no organic rank.
    Gaps leave out terms the advisor already treats as negatives (competitors, grades 6+, non-buyer)."""
    skip_re = re.compile("|".join(skip), re.I) if skip else None
    both, gaps = [], []
    for t, p in terms.items():
        if BRAND_RE.search(t): continue
        q = queries.get(t)
        if q and q["position"] <= 3 and p["cost"] >= 5:
            both.append({"term": t, "paid_cost": round(p["cost"], 2), "paid_conv": round(p["conv"], 1),
                         "organic_position": round(q["position"], 1), "organic_clicks": int(q["clicks"])})
        elif p["conv"] >= 1 and (not q or q["position"] > 10) and not (skip_re and skip_re.search(t)):
            gaps.append({"term": t, "paid_cost": round(p["cost"], 2), "paid_conv": round(p["conv"], 1),
                         "organic_position": round(q["position"], 1) if q else None})
    return {"paid_and_top3": sorted(both, key=lambda x: -x["paid_cost"])[:15],
            "converting_without_rank": sorted(gaps, key=lambda x: -x["paid_conv"])[:15]}


# ---------------------------------------------------------------- main

def main():
    a = sys.argv[1:]
    cands = ([a[a.index("--gads") + 1]] if "--gads" in a else []) + GADS_CANDIDATES
    gpath = next((p for p in cands if p and os.path.exists(p)), None)
    prev = json.load(open(OUT)) if os.path.exists(OUT) else {}
    end = dt.date.today() - dt.timedelta(days=1); start = end - dt.timedelta(days=DAYS - 1)
    status = {}
    terms, queries = {}, {}
    try:
        if not gpath: raise RuntimeError("gads.py not found (clone growth-marketing to /tmp/gm)")
        paid, terms = build_paid(load_gads(gpath), start, end); status["paid"] = "ok"
    except (Exception, SystemExit) as e:
        paid = prev.get("paid"); status["paid"] = "kept previous"; flags.append(f"Paid not refreshed: {str(e)[:200]}")
    try:
        organic, queries = build_organic(); status["organic"] = "ok"
    except Exception as e:
        organic = prev.get("organic"); status["organic"] = "kept previous"; flags.append(f"Organic not refreshed: {str(e)[:200]}")
    if paid is None and organic is None:
        print(json.dumps({"status": "error", "flags": flags})); sys.exit(1)
    skip = paid.pop("_skip", []) if status.get("paid") == "ok" else []
    overlap = build_overlap(terms, queries, skip) if terms and queries else prev.get("overlap")
    plan = json.load(open(PLAN)) if os.path.exists(PLAN) else {"items": []}
    guide_path = os.path.join(ROOT, "data", "search-guide.json")
    guide = json.load(open(guide_path)) if os.path.exists(guide_path) else None
    today = str(dt.date.today())
    out = {"updated": today if "ok" in status.values() else prev.get("updated"),
           "paid_updated": today if status["paid"] == "ok" else (prev.get("paid_updated")),
           "organic_updated": today if status["organic"] == "ok" else (prev.get("organic_updated")),
           "paid": paid, "organic": organic, "overlap": overlap, "crm": prev.get("crm"), "plan": plan, "guide": guide,
           "alerts": prev.get("alerts")}  # recomputed by search_alerts.py; keeps last week's baseline
    with open(OUT, "w") as f:
        json.dump(out, f, indent=1, ensure_ascii=False)
    print(json.dumps({"status": "written", **status, "flags": flags,
                      "spend": paid and paid["spend"], "organic_clicks": organic and organic["clicks"]}))


if __name__ == "__main__":
    main()
