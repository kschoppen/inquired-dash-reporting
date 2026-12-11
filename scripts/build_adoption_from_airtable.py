"""
Build state-signal.json's `adoption_by_state` from the state adoption Airtable
base (appvZRVK3h5lGxQV7, table "Adoption opportunities"), the team source of
truth for state adoption (Kelsey, 2026-12-09).

Input: data/adoption-airtable-snapshot.json, a list of rows exported with the
Airtable connector (list_records_for_table on tbllSqK5p07le6Y5S). Each row:
  {opportunity, decision, stage, route, selling_year, confidence,
   submission_due, approval_expected, marketing_focus, product}
The routine refreshes the snapshot first (see SIGNALS_ROUTINE.md), then runs this
and score_watch_states.py.

One entry per state + product. A state with several grade bands for a product
keeps the strongest decision and lists the grade bands.
"""
from __future__ import annotations
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SNAP = ROOT / "data" / "adoption-airtable-snapshot.json"
DATA = ROOT / "data" / "state-signal.json"
BASE_URL = "https://airtable.com/appvZRVK3h5lGxQV7/tblnpIZD9wJehR5J9/viwSJE7V1FQWxmd1R"
PRODUCT_KEY = {"Inquiry Journeys": "ij", "Inkwell": "inkwell", "Great First Eight": "gf8"}
RANK = {"GO": 6, "Conditional GO": 5, "On list": 4, "Open market": 3, "WATCH": 2, "PASS": 1, "Not eligible": 0}


def main():
    rows = json.loads(SNAP.read_text())
    best: dict = {}
    for r in rows:
        parts = [p.strip() for p in r["opportunity"].split("·")]
        state, prod = parts[0], PRODUCT_KEY.get(r.get("product"))
        if not prod:
            continue
        band = parts[2] if len(parts) > 2 else ""
        cur = best.setdefault(state, {}).setdefault(prod, {"rows": []})
        cur["rows"].append((r, band))
    out = {}
    for state, prods in best.items():
        for prod, v in prods.items():
            rows_ = sorted(v["rows"], key=lambda x: -RANK.get(x[0].get("decision"), -1))
            top = rows_[0][0]
            dec = top.get("decision") or "Unknown"
            sy = top.get("selling_year") or ""
            timing = " / ".join(x for x in [top.get("submission_due") and f"submit {top['submission_due']}",
                                            top.get("approval_expected") and f"approval {top['approval_expected']}"] if x)
            label = dec + (f" · {sy}" if sy and sy != "Not in forecast" else "")
            if dec == "Open market":
                status = "open"
            elif top.get("route") == "Rolling / any time":
                status = "rolling"
            else:
                status = dec.lower().replace(" ", "_")
            note = ""
            if dec in ("PASS", "Not eligible"):
                note = "Strategy decision is " + dec + ": open signals here may conflict with it."
            out.setdefault(state, {})[prod] = {
                "status": status,
                "decision": dec,
                "stage": top.get("stage"),
                "route": top.get("route"),
                "selling_year": sy or None,
                "confidence": top.get("confidence"),
                "marketing_focus": bool(top.get("marketing_focus")),
                "last_verified": top.get("last_verified"),  # Airtable "Last verified" date on the row used; None = unverified
                "grade_bands": [b for _, b in rows_],
                "ela_list": top.get("route"),
                "next_adoption": label,
                "window": timing or None,
                "next_step": note or None,
                "tam_k12": None,
                "partners": None,
                "source": "State adoption Airtable base (source of truth, " + BASE_URL + ")",
            }
    flags_path = ROOT / "data" / "adoption-flags.json"
    flags = json.loads(flags_path.read_text()) if flags_path.exists() else {}
    for k, msg in flags.items():
        st, pr = k.split(":")
        if st in out and pr in out[st]:
            out[st][pr]["flag"] = msg
            out[st][pr]["next_step"] = msg
    d = json.loads(DATA.read_text())
    d["adoption_by_state"] = out
    # Second way onto the Marketing table (Kelsey, 2026-12-09): a GO, Conditional GO,
    # On list or Open market decision, or a Marketing focus state, earns a row even with
    # no cited policy signal. Entries added here carry source "adoption_base"; they are
    # dropped and rebuilt every run, so a changed decision removes the row.
    d["watch_states"] = [w for w in d["watch_states"] if w.get("source") != "adoption_base"]
    have = {(w["state"], w["product"]) for w in d["watch_states"]}
    latest = {x["state"]: x for x in (d.get("history") or [{}])[-1].get("states", [])}
    added = 0
    for state, prods in sorted(out.items()):
        for prod, a in sorted(prods.items()):
            if (state, prod) in have:
                continue
            if a["decision"] not in ("GO", "Conditional GO", "On list", "Open market") and not a["marketing_focus"]:
                continue
            h = latest.get(state, {})
            d["watch_states"].append({
                "state": state,
                "product": prod,
                "since": "unknown",
                "headline": "No cited policy signal. On the list because the adoption base marks it " + a["decision"] + (" (Marketing focus state)" if a["marketing_focus"] else "") + ".",
                "sources": [],
                "qualified": h.get("qualified", 0),
                "actionable": h.get("actionable", 0),
                "starbridge_open_rfps": d.get("starbridge_by_state", {}).get(state, {}).get("open_rfps_total", 0),
                "source": "adoption_base",
            })
            added += 1
    print(f"watch_states: added {added} adoption-base rows")
    DATA.write_text(json.dumps(d, indent=2, ensure_ascii=False) + "\n")
    print(f"adoption_by_state: {len(out)} states, {sum(len(v) for v in out.values())} state-product entries")


if __name__ == "__main__":
    main()
