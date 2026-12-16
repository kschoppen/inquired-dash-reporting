#!/usr/bin/env python3
"""Write the Search tab's keyword funnel (data/search.json -> "crm_keywords") from HubSpot counts.

HubSpot is queried by the routine through the HubSpot connector (SEARCH_ROUTINE.md, STEP 2b2); this
script validates the numbers, cleans the keyword labels and writes them.

Usage: python3 scripts/search_keywords_crm.py kw.json
kw.json shape:
{
  "window": {"start": "YYYY-MM-DD", "end": "YYYY-MM-DD"},
  "rows": [{"keyword": "social studies curriculum", "contacts": 58, "mql": 34, "sql": 14}, ...]
}
Rows come from three GROUP BY hs_analytics_source_data_2 queries (all contacts, reached MQL, reached SQL).
A keyword missing from the MQL or SQL query has 0 there; the routine may leave it out of the rows.
Exit 0 written; 2 invalid input (search.json untouched).
"""
import datetime as dt, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "search.json")
GUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.I)
NO_KW = "(no keyword recorded)"


def label(k):
    k = (k or "").strip().lower()
    if not k or GUID.match(k) or k.startswith("unknown keywords"):
        return NO_KW
    return k


def main():
    try:
        kw = json.load(open(sys.argv[1]))
        merged = {}
        for r in kw["rows"]:
            m = merged.setdefault(label(r["keyword"]), {"contacts": 0, "mql": 0, "sql": 0})
            for f in ("contacts", "mql", "sql"):
                m[f] += int(r.get(f, 0))
        assert merged and all(v["contacts"] > 0 and v["mql"] <= v["contacts"] and v["sql"] <= v["contacts"] for v in merged.values())
    except Exception as e:
        print(json.dumps({"status": "invalid", "error": str(e)[:200]})); sys.exit(2)
    rows = sorted(({"keyword": k, **v} for k, v in merged.items()), key=lambda r: (r["keyword"] == NO_KW, -r["contacts"]))
    out = {"window": kw["window"], "pulled": str(dt.date.today()), "rows": rows,
           "contacts": sum(r["contacts"] for r in rows), "mql": sum(r["mql"] for r in rows), "sql": sum(r["sql"] for r in rows)}
    d = json.load(open(OUT)); d["crm_keywords"] = out
    json.dump(d, open(OUT, "w"), indent=1, ensure_ascii=False)
    print(json.dumps({"status": "written", "keywords": len(rows), "contacts": out["contacts"]}))


if __name__ == "__main__":
    main()
