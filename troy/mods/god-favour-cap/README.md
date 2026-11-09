# god_favour_cap

Raises the god-favour ceiling from 650 to 750. One table, one field, nothing else touched.

## Why this and not the decay rate

Henry actually asked two questions: raise the cap, or slow the drop. Both were
investigated; only one had a confirmed, editable mechanism.

**The cap is real and confirmed.** `campaign_gods_attitude_tiers_tables` defines
four tiers by their upper bound:

| tier | max_attitude |
|---|---|
| 0 | 49 |
| 1 | 299 |
| 2 | 599 |
| **3** | **650** |

A live save backed this up before any edit was made: Ares was sitting at
exactly 650, with Hephaestus at 640 and Aphrodite/Artemis at 610 — independent
gods converging on the same ceiling is what a hard cap looks like, not
coincidence.

**The decay rate has no confirmed location.** This was searched twice, in two
separate sessions: `entropy`, `decay`, `degeneration` appear nowhere in the db
or in any of the 247 shipped Lua files; `troy_favour.lua` is purely
event-driven; `_kv_rules` and `campaign_variables` have no per-turn drain
entry for god attitude. The one candidate that turned up —
`pooled_resources_tables.persistent_factors`, currently `False` on all nine
`troy_god_attitude_*` pools — is implemented as an opt-in flag in
`../less-bookkeeping/build.py --persistent-favour`, but its runtime behaviour
was never confirmed. It is not part of this mod. If Henry wants to try it,
that should be its own install, tested alone, per
`../less-bookkeeping/README.md`'s own "one mod at a time" rule — stacking an
unconfirmed mechanism on top of a confirmed one makes it impossible to tell
which one did what if something looks off.

## Build

```bash
python3 build.py                # cap at 750
python3 build.py --cap 999      # or higher
```

Re-reads its own output and diffs every row against the game's table, so a bad
write fails at build time. The encoder is covered by
`../../db-parser/roundtrip_test.py` (all 802 vanilla tables, byte-exact).

## Install

```bash
mkdir -p ~/Library/Application\ Support/Feral\ Interactive/Troy/VFS/Local/local_mods/god_favour_cap
cp god_favour_cap.pack \
  ~/Library/Application\ Support/Feral\ Interactive/Troy/VFS/Local/local_mods/god_favour_cap/
```

Launch the game once so the launcher links it into `mods/`, then enable it in
the Mod Manager.

## Verify in game

1. Check a god that was already near 650 before installing — the number
   should now be able to climb past it, up to 750.
2. Play a few turns, confirm no crash, confirm the other three tiers'
   thresholds (49 / 299 / 599) still behave the same.

## Revert

Untick it in the Mod Manager, or remove the pack from `local_mods/`. This only
rewrites one integer in one row — no lingering state, nothing to clean up.

## What this deliberately does not do

- Does not touch favour decay/drain — see above
- Does not touch the tier-0/1/2 thresholds
- Does not add a player-only bonus — the tier table is global, every faction's
  gods share the same ceiling
