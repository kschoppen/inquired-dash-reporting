#!/usr/bin/env python3
"""Open-opportunity signal from the Slack #rfps scan -> state-signal.json `rfp_pursuit_by_state`.

Input: data/rfps-scan-snapshot.json, the last 14 days of Jeanette's daily "RFP scan" posts,
their "Worth a look" items and their thread replies (exported with the Slack connector by
the Monday routine; see SIGNALS_ROUTINE.md).

Rule (Kelsey, States Sales call 2026-12-09):
  - Only "Worth a look" items can count.
  - An item counts as PURSUED when the named confirmer (CONFIRMER_IDS, Jeanette; Kelsey and Elise,
    2026-12-11) explicitly says in the thread that we are going after it. A reply with no `user_id`
    field, or from anyone else, does not confirm.
    Explicit = a reply naming the item (buyer, state or a title fragment) with a phrase like
    "going after", "we're pursuing", "we will bid", "submitting", "go on this", or a single-item
    scan whose reply says so. Anything vaguer is listed under `needs_human_read` and scores 0.
  - No confirmation within 2 days of the scan = NOT pursuing (scores 0).
  - Under 2 days old and unconfirmed = PENDING (shown, scores 0).
Points are scored by score_watch_states.py from `pursued` counts per state and product.
"""
import json, re, sys
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SNAP = ROOT / "data" / "rfps-scan-snapshot.json"
DATA = ROOT / "data" / "state-signal.json"
EXPLICIT = re.compile(r"going after|we'?re pursuing|we are pursuing|we will bid|we'?re bidding|going to bid|"
                      r"submitting|submit (a|our) (bid|response|proposal)|go on this|we'?re a go|yes,? (we|let'?s) (go|pursue|bid)", re.I)
WINDOW_DAYS = 2
CONFIRMER_IDS = {"UL1QAM58E"}  # Jeanette's Slack user ID; each reply carries the author's ID in `user_id`


def names_item(text, it):
    t = text.lower()
    keys = [it["state"].lower() + " ", it["buyer"].lower()[:12]] + [w for w in it["title"].lower().split() if len(w) > 6][:2]
    return any(k and k in t for k in keys) or it["state"].lower() in re.findall(r"\b[a-z]{2}\b", t)


def main():
    snap = json.loads(SNAP.read_text())
    today = date.today()
    out, human = {}, []
    for scan in snap["scans"]:
        age = (today - datetime.strptime(scan["date"], "%Y-%m-%d").date()).days
        for it in scan["items"]:
            hits = [r for r in scan.get("replies", []) if EXPLICIT.search(r["text"]) and r.get("user_id") in CONFIRMER_IDS
                    and (len(scan["items"]) == 1 or names_item(r["text"], it))]
            vague = [r for r in scan.get("replies", []) if r.get("user_id") in CONFIRMER_IDS
                     and not EXPLICIT.search(r["text"]) and names_item(r["text"], it)]
            status = "pursued" if hits else ("pending" if age < WINDOW_DAYS else "not_pursuing")
            if vague and not hits:
                human.append({"scan": scan["date"], "item": it["title"], "replies": [r["text"][:160] for r in vague]})
            for p in it["products"]:
                e = out.setdefault(it["state"], {}).setdefault(p, {"pursued": 0, "pending": 0, "not_pursuing": 0, "items": []})
                e[status] += 1
                e["items"].append({"title": it["title"], "buyer": it["buyer"], "due": it["due"], "status": status,
                                   "scan_date": scan["date"], "slack": scan["link"], "url": it["url"]})
    d = json.loads(DATA.read_text())
    d["rfp_pursuit_by_state"] = out
    d["rfp_pursuit_meta"] = {"pulled": snap["pulled"], "channel": snap["channel"], "window_days": WINDOW_DAYS,
                             "needs_human_read": human}
    DATA.write_text(json.dumps(d, indent=2, ensure_ascii=False) + "\n")
    n = sum(e["pursued"] for s in out.values() for e in s.values())
    print(f"rfp_pursuit: {len(out)} states, {n} pursued, {len(human)} replies need a human read")


if __name__ == "__main__":
    main()
