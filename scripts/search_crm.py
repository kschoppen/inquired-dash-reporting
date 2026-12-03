#!/usr/bin/env python3
"""Write the Search tab's CRM funnel block (data/search.json -> "crm") from HubSpot counts.

HubSpot is queried by the routine through the HubSpot connector (SEARCH_ROUTINE.md, STEP 2b); this
script only validates the numbers and writes them, so the tab never shows a half-filled funnel.

Usage: python3 scripts/search_crm.py crm.json
crm.json shape:
{
  "window": {"start": "YYYY-MM-DD", "end": "YYYY-MM-DD"},
  "contacts": 300,
  "reached": {"mql": 211, "sql": 41, "opportunity": 41, "customer": 26},
  "with_deals": 32,
  "deals": {"won": {"count": 16, "amount": 51457}, "open": {...}, "lost": {...}},
  "by_campaign": [{"source": "sonar | ela pmax | pmax", "lead": 4, "mql": 50, "opportunity": 0, "customer": 1}]
}
Exit 0 written; 2 invalid input (search.json untouched).
"""
import datetime as dt, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "search.json")

def main():
    try:
        crm = json.load(open(sys.argv[1]))
        r = crm["reached"]; n = int(crm["contacts"])
        assert n > 0 and all(int(r[k]) <= n for k in ("mql", "sql", "opportunity", "customer"))
        for k in ("won", "open", "lost"):
            int(crm["deals"][k]["count"]); float(crm["deals"][k]["amount"])
    except Exception as e:
        print(json.dumps({"status": "invalid", "error": str(e)[:200]})); sys.exit(2)
    crm["pulled"] = str(dt.date.today())
    crm["definition"] = ("Contacts created in the window whose original source is paid search from a Google Ads "
                         "campaign (HubSpot original source drill-down starts with 'sonar |', or the older "
                         "'ss_elem_social_studies_generic' campaign). 'Reached' counts anyone who ever entered the "
                         "stage. Deals are deals created in the window that are associated with those contacts.")
    d = json.load(open(OUT)); d["crm"] = crm
    json.dump(d, open(OUT, "w"), indent=1, ensure_ascii=False)
    print(json.dumps({"status": "written", "contacts": n, "customers": r["customer"]}))

if __name__ == "__main__":
    main()
