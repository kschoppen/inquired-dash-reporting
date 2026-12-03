#!/usr/bin/env python3
"""Build data/warming-watch.json for the Warming Watch tab.

Read-only against HubSpot (HUBSPOT_PRIVATE_APP_TOKEN in the environment). Writes only:
  data/warming-watch.json        the page's data, including a weekly history[]
  data/warming-watch-state.json  account id -> stage at the last run, for entered/cooling

Score: points per mqa_signal on the company, plus a bonus for several signals and for 10+
contacts, over accounts with at least one signal. Weights were set from a back-test of
388 closed-deal accounts (see "validation" in the output, which is in-sample).
Run: python3 scripts/build_warming_watch.py
"""
import json, os, sys, time, datetime, collections, urllib.request, urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
BASE = "https://api.hubapi.com"
PORTAL = "4451852"

POINTS = {
    'Marked "Yes, Reviewing"': 30,
    "2+ DL's w Form Submissions": 25,
    "Clicked Email or 5+ Clicks": 10,
    "DL attended TL Webinar": 10,
    "2+ DL/Coach w Product Webinar Registration": 10,
    "Upcoming Adoption": 5,
    "High Intent DL": 5,
    "2+ Leads Created Last 90 days": 5,
    "2+ DL/Coach w TL Webinar Registration": 5,
    "5+ New Teacher Contacts": 5,
}
TEACHER_ONLY = {"5+ New Teacher Contacts", "Clicked Email or 5+ Clicks"}
CUTOFFS = [("Hot", 40), ("Warm", 25), ("Curious", 12)]
PRODUCTS = {"Inquiry Journeys": "IJ", "Inkwell": "Ink", "Great First 8": "GF8"}
CPROPS = ["name", "domain", "segment", "state_st", "mqa_lifecycle_stage", "mqa_signal",
          "active_products", "products_considered", "interested_in_inkwell",
          "num_associated_contacts", "notes_last_contacted", "hubspot_owner_id"]


def call(method, path, body=None):
    tok = os.environ["HUBSPOT_PRIVATE_APP_TOKEN"]
    for attempt in range(6):
        req = urllib.request.Request(
            BASE + path, method=method,
            data=json.dumps(body).encode() if body is not None else None,
            headers={"Authorization": "Bearer " + tok, "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code in (429, 502, 503):
                time.sleep(2 + attempt * 2)
                continue
            sys.exit(f"HubSpot {e.code} on {path}: {e.read()[:200].decode()}")
    sys.exit("HubSpot retries exhausted on " + path)


def search(obj, filters, props):
    out, after = [], None
    while True:
        body = {"filterGroups": [{"filters": filters}], "properties": props, "limit": 100}
        if after:
            body["after"] = after
        d = call("POST", f"/crm/v3/objects/{obj}/search", body)
        out += d["results"]
        after = d.get("paging", {}).get("next", {}).get("after")
        time.sleep(0.3)
        if not after:
            return out


def split(v):
    return [x for x in (v or "").split(";") if x]


def score(signals, contacts):
    pts = sum(POINTS.get(s, 0) for s in signals)
    pts += 10 if len(signals) >= 3 else 5 if len(signals) == 2 else 0
    pts += 10 if contacts >= 10 else 0
    if signals and all(s in TEACHER_ONLY for s in signals):
        pts = min(pts, 24)  # teachers add to the score but can't take an account past Curious alone
    return min(100, pts)


def stage_of(pts):
    for name, floor in CUTOFFS:
        if pts >= floor:
            return name
    return "Cold"


def load_json(name, default):
    try:
        with open(os.path.join(DATA, name)) as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def main():
    today = datetime.date.today().isoformat()
    tier1 = load_json("warming-watch-tier1.json", {"accounts": []})
    t1 = {str(a["id"]): a for a in tier1.get("accounts", []) if a.get("id")}
    hidden = {str(x["id"]) for x in tier1.get("exclude", []) if x.get("id")}
    owners = load_json("hubspot-owners.json", {})
    state_prev = load_json("warming-watch-state.json", {"date": None, "stages": {}})

    companies = search("companies", [
        {"propertyName": "mqa_signal", "operator": "HAS_PROPERTY"},
        {"propertyName": "segment", "operator": "NEQ", "value": "Single Site"},
    ], CPROPS)

    accounts, excluded = [], collections.Counter()
    for c in companies:
        p, cid = c["properties"], c["id"]
        ov = t1.get(cid, {})
        if cid in hidden:
            excluded["hidden by your exclude list"] += 1
            continue
        if p.get("mqa_lifecycle_stage") == "Opportunity":
            excluded["with sales (Opportunity)"] += 1
            continue
        if not p.get("segment"):
            excluded["no segment"] += 1
            continue
        signals = split(p.get("mqa_signal"))
        contacts = int(p.get("num_associated_contacts") or 0)
        pts = score(signals, contacts)
        owns_raw = split(p.get("active_products"))
        owns = [PRODUCTS[x] for x in owns_raw if x in PRODUCTS]
        treat_new = ov.get("treat_as") == "new"
        is_customer = p.get("mqa_lifecycle_stage") == "Customer"
        # Inkwell wins over Inquiry Journeys: IJ only if neither is owned; Inkwell if not owned; GF8 if not owned
        elig = []
        if "Ink" not in owns and "IJ" not in owns:
            elig.append("IJ")
        if "Ink" not in owns:
            elig.append("Ink")
        if "GF8" not in owns:
            elig.append("GF8")
        if treat_new:
            lane, owns, elig = "new", [], ["IJ", "Ink", "GF8"]
        elif owns:
            lane = "cross"
        elif is_customer:
            lane = "check"  # Customer with no product recorded: don't guess
        else:
            lane = "new"
        if lane == "cross" and not elig:
            excluded["owns everything eligible"] += 1
            continue
        nc = p.get("notes_last_contacted")
        last = datetime.datetime.fromtimestamp(int(nc) / 1000, datetime.timezone.utc).date().isoformat() \
            if nc and str(nc).isdigit() else (nc[:10] if nc else None)
        accounts.append(dict(
            id=cid, name=p.get("name") or p.get("domain") or cid, segment=p["segment"].replace(" District", ""),
            state=p.get("state_st"), lifecycle=p.get("mqa_lifecycle_stage"), score=pts, stage=stage_of(pts),
            signals=signals, contacts=contacts, owns=owns, eligible=elig, lane=lane,
            interested_in_inkwell=p.get("interested_in_inkwell") == "true",
            last_contacted=last, owner=owners.get(p.get("hubspot_owner_id") or "", None),
            tier1=cid in t1, parent=bool(ov.get("parent")),
            note=ov.get("note"), angle=ov.get("angle"), next_move=ov.get("next_move"),
            url=f"https://app.hubspot.com/contacts/{PORTAL}/company/{cid}"))

    # entered / cooling vs the last run
    prev = state_prev.get("stages", {})
    same_day = state_prev.get("date") == today  # a rerun on the same day is not a new snapshot
    have_prev = bool(prev) and not same_day
    rank = {"Cold": 0, "Curious": 1, "Warm": 2, "Hot": 3}
    entered_hot = cooling = 0
    for a in accounts:
        before = prev.get(a["id"])
        a["moved"] = None
        if before:
            if a["stage"] == "Hot" and before != "Hot":
                a["moved"] = "entered Hot"
                entered_hot += a["lane"] == "new"
            elif rank[before] >= 2 and rank[a["stage"]] < 2:
                a["moved"] = "cooling"
                cooling += a["lane"] == "new"
    cutoff = (datetime.date.today() - datetime.timedelta(days=30)).isoformat()
    for a in accounts:
        a["no_touch_30d"] = a["stage"] == "Hot" and (not a["last_contacted"] or a["last_contacted"] < cutoff)

    def count(lane, stg):
        return sum(1 for a in accounts if a["lane"] == lane and a["stage"] == stg)

    summary = {
        "new": {s: count("new", s) for s in ("Hot", "Warm", "Curious", "Cold")},
        "cross": {s: count("cross", s) for s in ("Hot", "Warm", "Curious", "Cold")},
        "check": sum(1 for a in accounts if a["lane"] == "check"),
        "entered_hot": entered_hot if have_prev else None,
        "cooling": cooling if have_prev else None,
        "hot_no_touch": sum(1 for a in accounts if a["lane"] == "new" and a["no_touch_30d"]),
        "cross_warm_plus": sum(1 for a in accounts if a["lane"] == "cross" and a["stage"] in ("Hot", "Warm")),
        "tier1": len(t1),
    }

    # validation: closed-deal accounts since 2023-09 by stage (in-sample, today's signals vs past outcomes)
    deals = search("deals", [
        {"propertyName": "hs_is_closed", "operator": "EQ", "value": "true"},
        {"propertyName": "createdate", "operator": "GTE", "value": "2023-09-01T00:00:00Z"},
    ], ["hs_is_closed_won"])
    ids = [d["id"] for d in deals]
    assoc = {}
    for i in range(0, len(ids), 100):
        d = call("POST", "/crm/v4/associations/deals/companies/batch/read",
                 {"inputs": [{"id": x} for x in ids[i:i + 100]]})
        for r in d.get("results", []):
            assoc[r["from"]["id"]] = [str(t["toObjectId"]) for t in r["to"]]
        time.sleep(0.3)
    stage_by_id = {c["id"]: stage_of(score(split(c["properties"].get("mqa_signal")),
                                           int(c["properties"].get("num_associated_contacts") or 0)))
                   for c in companies}
    outcome = {}
    for d in deals:
        won = d["properties"].get("hs_is_closed_won") == "true"
        for cid in assoc.get(d["id"], []):
            outcome[cid] = outcome.get(cid, False) or won
    val = {s: [0, 0] for s in ("Hot", "Warm", "Curious", "Cold")}
    for cid, won in outcome.items():
        if cid in stage_by_id:
            val[stage_by_id[cid]][0 if won else 1] += 1
    validation = [{"stage": s, "won": v[0], "lost": v[1],
                   "win_rate": round(v[0] / (v[0] + v[1]), 3) if v[0] + v[1] else None} for s, v in val.items()]

    out = load_json("warming-watch.json", {})
    history = [h for h in out.get("history", []) if h.get("date") != today]
    history.append({"date": today, "new": summary["new"], "cross": summary["cross"], "check": summary["check"],
                    "entered_hot": summary["entered_hot"], "cooling": summary["cooling"]})
    keep = [a for a in accounts if a["stage"] in ("Hot", "Warm") or a["moved"] or a["tier1"] or a["lane"] == "check"]
    keep.sort(key=lambda a: (-a["score"], a["name"]))
    result = {
        "updated": today,
        "universe": "Medium, Large and Enterprise districts plus Other, with at least one MQA signal; accounts with sales (Opportunity) are left out",
        "points": POINTS, "cutoffs": dict(CUTOFFS), "summary": summary,
        "excluded": dict(excluded), "validation": validation,
        "accounts": keep, "history": history[-26:],
        "tier1_missing": [i for i in t1 if i not in {a["id"] for a in accounts}],
    }
    with open(os.path.join(DATA, "warming-watch.json"), "w") as f:
        json.dump(result, f, indent=1)
    if not same_day:  # keep the day's first snapshot as the baseline for the next run
        with open(os.path.join(DATA, "warming-watch-state.json"), "w") as f:
            json.dump({"date": today, "stages": {a["id"]: a["stage"] for a in accounts}}, f)
    print(f"{len(accounts)} accounts scored, {len(keep)} kept; new {summary['new']}; cross {summary['cross']}; "
          f"check {summary['check']}; excluded {dict(excluded)}")


if __name__ == "__main__":
    main()
