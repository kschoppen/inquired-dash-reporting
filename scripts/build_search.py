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
    brand_rows = []
    try:
        brand_rows = g.search("SELECT campaign.name, segments.week, metrics.cost_micros, metrics.clicks, metrics.impressions, "
                              "metrics.search_impression_share, metrics.search_rank_lost_impression_share, "
                              "metrics.search_budget_lost_impression_share FROM campaign "
                              f"WHERE segments.date BETWEEN '{wk_start}' AND '{end}' "
                              "AND campaign.advertising_channel_type = 'SEARCH' AND metrics.impressions > 0")
    except RuntimeError as e:
        flags.append(f"Google Ads brand watch: {str(e)[:160]}")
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
            "campaigns": camps, "weeks": weeks, "findings": findings,
            "brand_watch": build_brand_watch(brand_rows, end), "keywords": build_keywords(raw.get("keywords", []), g)}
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


def share(r, k):
    """Impression-share metrics come back as strings; tiny shares can arrive as text like '< 0.1'. Skip what can't be read."""
    try:
        return float(r.get("metrics", {}).get(k))
    except (TypeError, ValueError):
        return None


def build_brand_watch(rows, end):
    """Weekly brand search: cost per click and impression share (weighted by impressions across brand campaigns)."""
    keys = (("is", "searchImpressionShare"), ("rank", "searchRankLostImpressionShare"), ("bud", "searchBudgetLostImpressionShare"))
    wk = defaultdict(lambda: defaultdict(float))
    for r in rows:
        if product_of(r["campaign"]["name"]) != "Brand": continue
        w = wk[r["segments"]["week"]]; impr = m(r, "impressions", int)
        w["cost"] += m(r, "costMicros") / 1e6; w["clicks"] += m(r, "clicks", int); w["impr"] += impr
        for k, f in keys:
            v = share(r, f)
            if v is not None: w[k] += v * impr; w[k + "_w"] += impr
    out = []
    for k in sorted(wk):
        w = wk[k]; avg = lambda key: round(w[key] / w[key + "_w"], 3) if w[key + "_w"] else None
        out.append({"week": k, "spend": round(w["cost"], 2), "clicks": int(w["clicks"]), "impressions": int(w["impr"]),
                    "cpc": round(w["cost"] / w["clicks"], 2) if w["clicks"] else None,
                    "impression_share": avg("is"), "rank_lost_is": avg("rank"), "budget_lost_is": avg("bud"),
                    "complete": dt.date.fromisoformat(k) + dt.timedelta(days=6) <= end})
    return out


def build_keywords(rows, g, limit=25):
    """Non-brand Search keywords for the window, top by spend. Brand keywords and brand campaigns are left out."""
    kw = defaultdict(lambda: {"cost": 0.0, "clicks": 0, "conv": 0.0, "qs": [], "match": set(), "campaigns": set(), "product": ""})
    for r in rows:
        crit = r["adGroupCriterion"]; text = crit["keyword"]["text"].lower(); camp = r["campaign"]["name"]
        if product_of(camp) == "Brand" or BRAND_RE.search(text): continue
        k = kw[text]
        k["cost"] += m(r, "costMicros") / 1e6; k["clicks"] += m(r, "clicks", int); k["conv"] += m(r, "conversions")
        qs = crit.get("qualityInfo", {}).get("qualityScore")
        if qs: k["qs"].append(int(qs))
        k["match"].add(crit["keyword"]["matchType"].lower()); k["campaigns"].add(g.short(camp)); k["product"] = product_of(camp)
    ranked = sorted(kw.items(), key=lambda kv: -kv[1]["cost"])
    rows_out = [{"keyword": t, "match": ", ".join(sorted(v["match"])), "campaigns": sorted(v["campaigns"]), "product": v["product"],
                 "spend": round(v["cost"], 2), "clicks": v["clicks"], "conversions": round(v["conv"], 1),
                 "cpa": round(v["cost"] / v["conv"], 2) if v["conv"] else None,
                 "quality_score": round(sum(v["qs"]) / len(v["qs"])) if v["qs"] else None} for t, v in ranked[:limit]]
    return {"rows": rows_out, "total_keywords": len(ranked), "total_spend": round(sum(v["cost"] for _, v in ranked), 2),
            "shown_spend": round(sum(r["spend"] for r in rows_out), 2)}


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


# ---------------------------------------------------------------- GA4 (site sections and paid sessions)

GA4_PROPERTY = os.environ.get("GA4_PROPERTY_ID", "326695663")   # "InquirED GA4"; the property id is not a secret
# Landing-page groups by URL path. Edit here when the site gains a new section.
SECTIONS = [("ela", "Inkwell pages", r"^/integrated-ela-curriculum|^/learn/inkwell"),
            ("ss", "Inquiry Journeys and social studies pages", r"^/inquiry-based-social-studies|^/learn/inquiry-journeys|^/learn/in-practice-social-studies"),
            ("gf8", "Great First Eight pages", r"^/early-childhood-curriculum")]


def ga4_token():
    c = {k: os.environ.get(k) for k in ("GA4_CLIENT_ID", "GA4_CLIENT_SECRET", "GA4_REFRESH_TOKEN")}
    if not all(c.values()):
        raise RuntimeError("GA4 credentials not set (GA4_CLIENT_ID, GA4_CLIENT_SECRET, GA4_REFRESH_TOKEN)")
    body = urllib.parse.urlencode({"client_id": c["GA4_CLIENT_ID"], "client_secret": c["GA4_CLIENT_SECRET"],
                                   "refresh_token": c["GA4_REFRESH_TOKEN"], "grant_type": "refresh_token"}).encode()
    return json.load(urllib.request.urlopen("https://oauth2.googleapis.com/token", body, timeout=60))["access_token"]


def ga4_report(tok, payload):
    url = f"https://analyticsdata.googleapis.com/v1beta/properties/{GA4_PROPERTY}:runReport"
    req = urllib.request.Request(url, json.dumps(payload).encode(), {"Authorization": "Bearer " + tok, "Content-Type": "application/json"})
    for attempt in range(4):
        try:
            return json.load(urllib.request.urlopen(req, timeout=60)).get("rows", [])
        except urllib.error.HTTPError as e:
            if e.code < 500 or attempt == 3: raise
            time.sleep(5 * (attempt + 1))


def build_ga4():
    tok = ga4_token()
    end = dt.date.today() - dt.timedelta(days=1)
    wk_start = end - dt.timedelta(days=end.weekday()) - dt.timedelta(weeks=WEEKS)
    win_start = end - dt.timedelta(days=DAYS - 1)
    num = lambda r, i: float(r["metricValues"][i]["value"])
    weeks = defaultdict(lambda: {"days": set(), "sections": {k: {"sessions": 0, "engaged": 0} for k, _, _ in SECTIONS}})
    totals = {}
    for key, label, rx in SECTIONS:
        flt = {"filter": {"fieldName": "landingPage", "stringFilter": {"matchType": "PARTIAL_REGEXP", "value": rx}}}
        for r in ga4_report(tok, {"dateRanges": [{"startDate": str(wk_start), "endDate": str(end)}], "dimensions": [{"name": "date"}],
                                  "metrics": [{"name": "sessions"}, {"name": "engagedSessions"}], "dimensionFilter": flt, "limit": 1000}):
            d = dt.datetime.strptime(r["dimensionValues"][0]["value"], "%Y%m%d").date(); k = str(d - dt.timedelta(days=d.weekday()))
            w = weeks[k]; w["days"].add(d); w["sections"][key]["sessions"] += int(num(r, 0)); w["sections"][key]["engaged"] += int(num(r, 1))
            if d >= win_start:
                t = totals.setdefault(key, {"sessions": 0, "engaged": 0}); t["sessions"] += int(num(r, 0)); t["engaged"] += int(num(r, 1))
    sections = [{"key": k, "label": lab, "sessions": totals.get(k, {}).get("sessions", 0),
                 "engagement_rate": round(totals[k]["engaged"] / totals[k]["sessions"], 3) if totals.get(k, {}).get("sessions") else None}
                for k, lab, _ in SECTIONS]
    by_prod = defaultdict(lambda: {"sessions": 0, "engaged": 0, "key_events": 0.0})
    for r in ga4_report(tok, {"dateRanges": [{"startDate": str(win_start), "endDate": str(end)}],
                              "dimensions": [{"name": "sessionGoogleAdsCampaignName"}],
                              "metrics": [{"name": "sessions"}, {"name": "engagedSessions"}, {"name": "keyEvents"}], "limit": 200}):
        name = r["dimensionValues"][0]["value"]
        if name == "(not set)": continue
        b = by_prod[product_of(name)]; b["sessions"] += int(num(r, 0)); b["engaged"] += int(num(r, 1)); b["key_events"] += num(r, 2)
    paid = sorted([{"product": k, "sessions": v["sessions"], "engagement_rate": round(v["engaged"] / v["sessions"], 3) if v["sessions"] else None,
                    "key_events": round(v["key_events"])} for k, v in by_prod.items()], key=lambda x: -x["sessions"])
    kws = defaultdict(lambda: {"sessions": 0, "engaged": 0, "key_events": 0.0})
    for r in ga4_report(tok, {"dateRanges": [{"startDate": str(win_start), "endDate": str(end)}],
                              "dimensions": [{"name": "sessionGoogleAdsKeyword"}],
                              "metrics": [{"name": "sessions"}, {"name": "engagedSessions"}, {"name": "keyEvents"}], "limit": 1000}):
        text = r["dimensionValues"][0]["value"].strip().lower()
        if text in ("", "(not set)"): continue
        k = kws[text]; k["sessions"] += int(num(r, 0)); k["engaged"] += int(num(r, 1)); k["key_events"] += num(r, 2)
    keywords = {t: {"sessions": v["sessions"], "engagement_rate": round(v["engaged"] / v["sessions"], 3) if v["sessions"] else None,
                    "key_events": round(v["key_events"])} for t, v in kws.items()}
    return {"property": GA4_PROPERTY, "window": {"start": str(win_start), "end": str(end), "days": DAYS},
            "section_totals": sections, "paid_by_product": paid, "keywords": keywords,
            "weeks": [{"week": k, "complete": len(v["days"]) == 7, **{s: v["sections"][s]["sessions"] for s, _, _ in SECTIONS}}
                      for k, v in sorted(weeks.items())]}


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
    try:
        ga4 = build_ga4(); status["ga4"] = "ok"
    except Exception as e:
        ga4 = prev.get("ga4"); status["ga4"] = "kept previous"; flags.append(f"GA4 not refreshed: {str(e)[:200]}")
    if paid is None and organic is None:
        print(json.dumps({"status": "error", "flags": flags})); sys.exit(1)
    skip = paid.pop("_skip", []) if status.get("paid") == "ok" else []
    overlap = build_overlap(terms, queries, skip) if terms and queries else prev.get("overlap")
    plan = json.load(open(PLAN)) if os.path.exists(PLAN) else {"items": []}
    guide_path = os.path.join(ROOT, "data", "search-guide.json")
    guide = json.load(open(guide_path)) if os.path.exists(guide_path) else None
    today = str(dt.date.today())
    out = {"updated": today if "ok" in (status["paid"], status["organic"]) else prev.get("updated"),
           "paid_updated": today if status["paid"] == "ok" else (prev.get("paid_updated")),
           "organic_updated": today if status["organic"] == "ok" else (prev.get("organic_updated")),
           "ga4_updated": today if status["ga4"] == "ok" else prev.get("ga4_updated"),
           "paid": paid, "organic": organic, "ga4": ga4, "overlap": overlap, "crm": prev.get("crm"), "plan": plan, "guide": guide,
           "alerts": prev.get("alerts"), "crm_keywords": prev.get("crm_keywords")}  # recomputed by search_alerts.py; keeps last week's baseline
    with open(OUT, "w") as f:
        json.dump(out, f, indent=1, ensure_ascii=False)
    print(json.dumps({"status": "written", **status, "flags": flags,
                      "spend": paid and paid["spend"], "organic_clicks": organic and organic["clicks"]}))


if __name__ == "__main__":
    main()
