"""
Score and tier data/state-signal.json's `watch_states` list into a workable
shortlist for Marketing/Sales, instead of a flat 41-state list.

Combines four signals already present on each watch_states entry (or
computed from warm_signals_by_state):
  - Open RFPs for this state AND this watch entry's product, read from
    starbridge_by_state[state].by_product[product] (the entry's own
    starbridge_open_rfps is the all-products state total and is no longer
    scored): a district actively shopping right now (RFP live)
  - warm_signals_by_state[state].by_product[product]: a live Starbridge
    Warm Signals board-meeting hit for this state+product (Meeting_Score>=10,
    Status New/Saved) -- a district planning an upcoming adoption, distinct
    from an already-open RFP
  - since: how recent the state policy/legislative signal is
  - actionable: existing HubSpot footprint (MQA/Engaged accounts ready for outreach)

Adds `priority_score` (0-100) and `priority_tier` (act_now / watch / low_priority)
to each watch_states entry, then sorts the list by score descending.

Rebalanced 2026-09-22 (Kelsey-confirmed) to make room for the new Warm
Signals ingredient: Open RFP right now max dropped 50 to 30, Policy news
recency max dropped 30 to 20, both proportionally rescaled from their prior
tiers (not re-derived from scratch) so the relative shape is unchanged --
just compressed to fit the new 30-point ceiling. Existing HubSpot footprint
is untouched at max 20. Total ceiling stays 100, so the act_now/watch tier
cutoffs below did not need to move.

Rebalanced 2026-12-09 (Kelsey) to add the Adoption window ingredient (max 25,
from the state adoption Airtable base via build_adoption_from_airtable.py):
Open RFP 25, Warm Signals 25, Policy recency 10, HubSpot footprint 15,
Adoption window 25 = 100. Tier cutoffs unchanged.

Rebalanced again 2026-12-09 after the States Sales call (Kelsey, Jeanette, Elise):
Starbridge RFPs leave the score (2 of 10 are relevant); Open opportunity (25) now
counts #rfps scan items confirmed as pursued; Warm Signals split into HubSpot
Account warmth (15) and Starbridge Board meetings (10); Adoption window (25) is scaled
by Confidence and counts at 60% until the base row is verified. Open opportunity 25,
Account warmth 15, Board meetings 10, Policy recency 10, HubSpot footprint 15,
Adoption window 25 = 100. Penetration is shown, not scored.

Changed 2026-12-11 (Kelsey, on Elise's review): tiers High 45 / Medium 30; 3+ pursued
RFPs score 25; a selling year past SY 2028-29 scores no adoption points; a row whose
adoption data carries a flag (Arizona Inkwell until Jeanette confirms) is held out of High.

Rerun this after any refresh that changes watch_states' `actionable`,
`since`, `starbridge_open_rfps`, or `warm_signals_by_state` values (see
DASH_ROUTINE.md Phase 1.5).
"""
from __future__ import annotations

import json
import re
import sys
from datetime import date
from pathlib import Path

DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "state-signal.json"

ACT_NOW_MIN = 45  # 2026-12-11 (Kelsey, on Elise's advice): was 40. Re-set when the 60% unverified discount lifts
WATCH_MIN = 30  # 2026-12-11: was 25


def open_rfps_for_product(d: dict, state: str, product: str) -> int:
    """Open RFPs for one state AND one product. Uses starbridge_by_state's
    by_product split, not the watch entry's all-products
    starbridge_open_rfps total (a Texas Inquiry Journeys entry would
    otherwise earn full RFP points for Inkwell and Great First Eight RFPs).
    A state with no starbridge_by_state entry has no open RFPs."""
    return d.get("starbridge_by_state", {}).get(state, {}).get("by_product", {}).get(product, 0)


def months_ago(since: str, today: date) -> int | None:
    if since == "unknown":
        return None
    parts = since.split("-")
    year = int(parts[0])
    month = int(parts[1]) if len(parts) > 1 else 6
    return (today.year - year) * 12 + (today.month - month)


ADOPT_DECISION_PTS = {"GO": 15, "Conditional GO": 12, "On list": 10, "Open market": 8, "WATCH": 6, "PASS": 0, "Not eligible": 0}
ADOPT_YEAR_PTS = {"SY 2026-27": 7, "SY 2027-28": 5, "SY 2028-29": 2}
LAST_SCORED_SELLING_YEAR = 2028  # start year of SY 2028-29; later selling years score 0 (Kelsey 2026-12-11)


def selling_year_too_late(selling_year: str | None) -> bool:
    """True for a selling year past SY 2028-29 (e.g. SY 2029-30). 'Later' counts as late. 'Not in forecast'
    and blank are not 'late', they keep their decision points as before."""
    if selling_year == "Later":  # the base's option for anything beyond SY 2029-30
        return True
    m = re.match(r"SY (\d{4})-\d{2}$", selling_year or "")
    return bool(m) and int(m.group(1)) > LAST_SCORED_SELLING_YEAR


ADOPT_CONFIDENCE = {"Decided": 1.0, "Tentative": 0.7, "Strategy open": 0.4}
UNVERIFIED_FACTOR = 0.6  # Kelsey/Claude 2026-12-09: until Jeanette verifies a row, Adoption window counts at 60%
VERIFIED_WITHIN_DAYS = 90


def adoption_verified_factor(a: dict) -> float:
    """Full weight only when the base row's Last verified date is within 90 days."""
    lv = a.get("last_verified")
    if not lv:
        return UNVERIFIED_FACTOR
    try:
        y, m, dd = (int(x) for x in lv.split("-"))
        return 1.0 if (date.today() - date(y, m, dd)).days <= VERIFIED_WITHIN_DAYS else UNVERIFIED_FACTOR
    except ValueError:
        return UNVERIFIED_FACTOR


def adoption_score(d: dict, state: str, product: str) -> int:
    """Max 25 (new 2026-12-09, Kelsey: the state adoption Airtable base is the
    source of truth, so it is weighted heavily). Decision up to 15, selling year
    up to 7, Marketing focus state +3. PASS / Not eligible score 0. A state with
    no row in the base scores 0 but is never removed. A selling year past
    SY 2028-29 scores 0 for the whole ingredient (2026-12-11, Kelsey)."""
    a = d.get("adoption_by_state", {}).get(state, {}).get(product)
    if not a or selling_year_too_late(a.get("selling_year")):
        return 0
    pts = ADOPT_DECISION_PTS.get(a.get("decision"), 0)
    if pts:
        pts += ADOPT_YEAR_PTS.get(a.get("selling_year"), 0) + (3 if a.get("marketing_focus") else 0)
        pts = min(pts, 25) * ADOPT_CONFIDENCE.get(a.get("confidence"), 0.7) * adoption_verified_factor(a)
    return round(pts)


def pursued_rfps(d: dict, state: str, product: str) -> int:
    """#rfps scan items someone confirmed we are going after (rfp_pursuit_by_state,
    built by build_rfp_pursuit.py). Pending and unconfirmed items score 0."""
    return d.get("rfp_pursuit_by_state", {}).get(state, {}).get(product, {}).get("pursued", 0)


def warmth_score(d: dict, state: str) -> int:
    """Max 15. HubSpot account heat: Hot or Warm accounts in the state (warmth_by_state,
    from build_state_warmth.py). 0 -> 0, 1 -> 3, 2-3 -> 6, 4-6 -> 9, 7-12 -> 12, 13+ -> 15."""
    w = d.get("warmth_by_state", {}).get(state, {})
    n = w.get("hot", 0) + w.get("warm", 0)
    return 15 if n >= 13 else 12 if n >= 7 else 9 if n >= 4 else 6 if n >= 2 else 3 if n == 1 else 0


def rfp_score(n: int) -> int:
    """Max 30 (was 50) -- proportionally rescaled by 0.6 from the prior
    0/30/40/50 tiers to free 20 points for the new warm-signal ingredient."""
    if n >= 3:
        return 25
    if n == 2:
        return 20
    if n == 1:
        return 15
    return 0


def board_meeting_score(n: int) -> int:
    """Max 10 (was the 25-point Warm Signals ingredient). Starbridge board-meeting
    Warm Signals for this state and product: 1 -> 5, 2+ -> 10."""
    return 10 if n >= 2 else 5 if n == 1 else 0


def warm_signal_score_old(n: int) -> int:
    """Max 30 (new). Same shape as rfp_score on purpose -- both are
    'how many live Starbridge signals exist for this state+product' counts,
    just from different bridges (RFP vs. Warm Signals/board-meeting)."""
    if n >= 4:
        return 25
    if n >= 2:
        return 20
    if n == 1:
        return 15
    return 0


def recency_score(months: int | None) -> int:
    """Max 20 (was 30) -- proportionally rescaled by 2/3 from the prior
    30/24/18/12/6/2 tiers."""
    if months is None:
        return 0
    if months <= 6:
        return 10
    if months <= 12:
        return 8
    if months <= 24:
        return 6
    if months <= 36:
        return 4
    if months <= 60:
        return 2
    return 1


def footprint_score(actionable: int) -> int:
    if actionable >= 20:
        return 15
    if actionable >= 12:
        return 11
    if actionable >= 6:
        return 7
    if actionable >= 3:
        return 4
    return 2


def tier_for(score: int, held: bool = False) -> str:
    """`held`: the row's adoption data carries a flag someone must confirm (Arizona Inkwell,
    2026-12-11). A held row can score High but is capped at Medium until the flag is cleared."""
    if score >= ACT_NOW_MIN and not held:
        return "act_now"
    if score >= WATCH_MIN:
        return "watch"
    return "low_priority"


PRODUCT_LABELS = {"ij": "Inquiry Journeys", "inkwell": "Inkwell", "gf8": "Great First 8"}


def build_ai_summary(top: dict, warm_n: int) -> dict:
    """`ai_summary` must render as a live-computed object (see app.js's
    renderStateSignal, which reads ai.state/ai.product/ai.headline/
    ai.starbridge_open_rfps/ai.note) -- a bare string here silently renders
    as "undefined" everywhere, which is the exact bug this function exists
    to stop from recurring. Always the current #1 by priority_score, never
    a hand-picked or hardcoded state."""
    rfps = top.get("starbridge_open_rfps_product", 0)
    prod_label = PRODUCT_LABELS.get(top["product"], top["product"])
    signal_bits = []
    if rfps > 0:
        signal_bits.append(f"{rfps} open Starbridge RFP{'s' if rfps != 1 else ''}")
    if warm_n > 0:
        signal_bits.append(f"{warm_n} live Warm Signal{'s' if warm_n != 1 else ''}")
    signal_clause = " and ".join(signal_bits) if signal_bits else "the strongest policy/footprint combination"
    headline = (
        f"{top['state']} has {signal_clause} for {prod_label}, giving it the strongest "
        f"combined priority score ({top['priority_score']}/100) of any watch-list state right now."
    )
    note = (
        f"Picked automatically: highest priority_score ({top['priority_score']}/100, "
        f"{top['priority_tier']} tier) among all watch states as of this refresh. See "
        f"Methodology below for the full formula. Recomputed by scripts/score_watch_states.py "
        f"-- this pick moves on its own as scores change, never a fixed choice."
    )
    return {
        "state": top["state"],
        "product": top["product"],
        "headline": headline,
        "starbridge_open_rfps": rfps,
        "note": note,
    }


def main():
    today = date.today()
    d = json.loads(DATA_PATH.read_text())
    warm_by_state = d.get("warm_signals_by_state", {})

    for w in d["watch_states"]:
        w["starbridge_open_rfps_product"] = open_rfps_for_product(d, w["state"], w["product"])  # display only, not scored
        ma = months_ago(w["since"], today)
        warm_n = warm_by_state.get(w["state"], {}).get("by_product", {}).get(w["product"], 0)
        rfp_pts = rfp_score(pursued_rfps(d, w["state"], w["product"]))
        heat_pts = warmth_score(d, w["state"])
        board_pts = board_meeting_score(warm_n)
        recency_pts = recency_score(ma)
        footprint_pts = footprint_score(w["actionable"])
        adopt_pts = adoption_score(d, w["state"], w["product"])
        score = rfp_pts + heat_pts + board_pts + recency_pts + footprint_pts + adopt_pts
        w["priority_score"] = score
        held = bool(d.get("adoption_by_state", {}).get(w["state"], {}).get(w["product"], {}).get("flag"))
        w["priority_tier"] = tier_for(score, held)
        w["held_for_confirmation"] = held
        w["priority_breakdown"] = {
            "open_opportunity": rfp_pts,
            "account_warmth": heat_pts,
            "board_meetings": board_pts,
            "policy_recency": recency_pts,
            "hubspot_footprint": footprint_pts,
            "adoption_window": adopt_pts,
        }

    d["watch_states"].sort(key=lambda w: -w["priority_score"])

    if d["watch_states"]:
        top = d["watch_states"][0]
        top_warm_n = warm_by_state.get(top["state"], {}).get("by_product", {}).get(top["product"], 0)
        d["ai_summary"] = build_ai_summary(top, top_warm_n)

    DATA_PATH.write_text(json.dumps(d, indent=2, ensure_ascii=False) + "\n")

    counts = {"act_now": 0, "watch": 0, "low_priority": 0}
    for w in d["watch_states"]:
        counts[w["priority_tier"]] += 1
    print(f"Scored {len(d['watch_states'])} watch states -> "
          f"{counts['act_now']} act_now / {counts['watch']} watch / {counts['low_priority']} low_priority",
          file=sys.stderr)


if __name__ == "__main__":
    main()
