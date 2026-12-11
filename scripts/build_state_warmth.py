#!/usr/bin/env python3
"""Per-state account warmth and partner penetration from HubSpot, written into
data/state-signal.json as `warmth_by_state` and `penetration_by_state`.

Read-only against HubSpot (HUBSPOT_PRIVATE_APP_TOKEN in the environment).

Warmth: the Warming Watch heat score (build_warming_watch.py: points per mqa_signal,
bonus for several signals and for 10+ contacts; Hot 40+, Warm 25+, Curious 12+),
counted per state. Same account filters as Warming Watch (a segment is set, not Single
Site, not already an Opportunity, not on the exclude list). Not product-specific:
HubSpot has no company-level product rollup.

Penetration: partner districts (current_partner = true, company type contains
District, NCES type regular_local) divided by NCES regular local school districts in the
state. The denominator is the NCES 2024 count saved in data/state-districts-nces.json
(Urban Institute Education Data Portal, CCD directory, agency_type 1; refresh yearly).
The old HubSpot count is kept in data/state-districts-hubspot.json for reference only.
Run: python3 scripts/build_state_warmth.py
"""
import collections, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_warming_watch as ww

ROOT = ww.ROOT
DATA = os.path.join(ROOT, "data")
SIGNAL = os.path.join(DATA, "state-signal.json")


def main():
    tier1 = ww.load_json("warming-watch-tier1.json", {"accounts": []})
    hidden = {str(x["id"]) for x in tier1.get("exclude", []) if x.get("id")}
    comps = ww.search("companies", [
        {"propertyName": "mqa_signal", "operator": "HAS_PROPERTY"},
        {"propertyName": "segment", "operator": "NEQ", "value": "Single Site"},
    ], ww.CPROPS)
    warmth = collections.defaultdict(lambda: {"hot": 0, "warm": 0, "curious": 0})
    for c in comps:
        p = c["properties"]
        if c["id"] in hidden or p.get("mqa_lifecycle_stage") == "Opportunity" or not p.get("segment"):
            continue
        st = p.get("state_st") or "Unassigned"
        stage = ww.stage_of(ww.score(ww.split(p.get("mqa_signal")), int(p.get("num_associated_contacts") or 0)))
        if stage in ("Hot", "Warm", "Curious"):
            warmth[st][stage.lower()] += 1

    partners = ww.search("companies", [{"propertyName": "current_partner", "operator": "EQ", "value": "true"}],
                         ["state_st", "company_type", "nces_type"])
    pc = collections.Counter((c["properties"].get("state_st") or "Unassigned") for c in partners
                             if "District" in (c["properties"].get("company_type") or "")
                             and c["properties"].get("nces_type") == "regular_local")
    den = ww.load_json("state-districts-nces.json", {}).get("districts_by_state", {})
    pen = {}
    for st, n in den.items():
        pen[st] = {"partner_districts": pc.get(st, 0), "districts": n,
                   "rate": round(pc.get(st, 0) / n, 4) if n else None}

    d = json.load(open(SIGNAL))
    d["warmth_by_state"] = dict(warmth)
    d["penetration_by_state"] = pen
    with open(SIGNAL, "w") as f:
        f.write(json.dumps(d, indent=2, ensure_ascii=False) + "\n")
    print(f"warmth: {len(warmth)} states, {sum(v['hot'] for v in warmth.values())} Hot, "
          f"{sum(v['warm'] for v in warmth.values())} Warm; penetration: {len(pen)} states, {sum(pc.values())} partner districts")


if __name__ == "__main__":
    main()
