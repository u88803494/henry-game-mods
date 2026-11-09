#!/usr/bin/env python3
"""Build god_favour_cap.pack — raise the god-favour ceiling above 650.

    python3 build.py                  # cap at 750
    python3 build.py --cap 999        # go higher

One table, one field. `campaign_gods_attitude_tiers_tables` defines four tiers
by their upper bound (`max_attitude`): 49 / 299 / 599 / 650. Tier 3's 650 is a
hard ceiling — confirmed against a live save where three different gods (Ares,
Hephaestus, Aphrodite/Artemis) were all sitting at or within 10 of exactly 650,
which is what independent pools converging on the same number looks like.

This does NOT touch favour decay. That mechanism has no confirmed location in
the data (see ../less-bookkeeping/README.md for the search that came up empty
twice); raising the ceiling is the one change here with a fully verified
mechanism and a single, obviously-correct field to edit.
"""

import argparse
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "db-parser"))

from db import encode, read_table_full  # noqa: E402
from packfile import PFH_TYPE_MOD, read_pack, write_pack  # noqa: E402

GAME_DB = "/Users/Shared/Epic Games/TotalWarSagaTROY/TroyData/data/data_db.pack"
SCHEMA = os.path.join(HERE, "..", "..", "db-parser", "schema_troy.ron")

TABLE = "campaign_gods_attitude_tiers"
TOP_TIER_KEY = "tier_3"


def pack_path(table):
    return f"db\\{table}_tables\\data__"


def raise_cap(rows, new_cap):
    """Bump tier_3's max_attitude. Returns (new_rows, old_value)."""
    out, old = [], None
    for row in rows:
        row = dict(row)
        if row["key"] == TOP_TIER_KEY:
            old = row["max_attitude"]
            row["max_attitude"] = new_cap
        out.append(row)
    if old is None:
        raise ValueError(f"{TOP_TIER_KEY} not found in {TABLE}")
    return out, old


def build(new_cap, out_path):
    header, fields, rows = read_table_full(GAME_DB, TABLE, SCHEMA)
    new_rows, old_cap = raise_cap(rows, new_cap)
    files = {pack_path(TABLE): encode(new_rows, fields, header)}
    write_pack(out_path, files, pack_type=PFH_TYPE_MOD)
    return old_cap


def verify(out_path, new_cap):
    """Re-read the pack we just wrote; confirm only tier_3 changed, and by how much."""
    data, index, meta = read_pack(out_path)
    assert meta["bytes_accounted"] == meta["total_size"], "pack index/body mismatch"
    assert pack_path(TABLE) in index, f"{TABLE} missing from pack"

    _h, _f, vanilla = read_table_full(GAME_DB, TABLE, SCHEMA)
    _h, _f, modded = read_table_full(out_path, TABLE, SCHEMA)
    assert len(modded) == len(vanilla) == 4, "row count changed"

    ok = True
    for before, after in zip(vanilla, modded):
        if before["key"] == TOP_TIER_KEY:
            if after["max_attitude"] != new_cap or after["tier"] != before["tier"]:
                print(f"  BAD {before['key']}: {after} != expected cap {new_cap}")
                ok = False
            else:
                print(f"  {before['key']}: {before['max_attitude']} -> {after['max_attitude']}")
        elif after != before:
            print(f"  BAD untouched row changed: {before['key']}")
            ok = False
        else:
            print(f"  {before['key']}: {before['max_attitude']} (unchanged)")
    return ok


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--cap", type=int, default=750,
                        help="new ceiling for god favour (default 750)")
    parser.add_argument("--out", default=os.path.join(HERE, "god_favour_cap.pack"))
    args = parser.parse_args()

    if args.cap <= 599:
        parser.error("--cap must be above 599 (tier_2's ceiling) or tier_3 becomes unreachable")

    old_cap = build(args.cap, args.out)
    print(args.out)
    print(f"  tier_3 max_attitude: {old_cap} -> {args.cap}")
    print("verifying:")
    ok = verify(args.out, args.cap)
    print("verified:", "yes" if ok else "NO")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
