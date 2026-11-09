#!/usr/bin/env python3
"""Watch the TROY save folder and print a per-turn intel report for the player faction.

Each new save is parsed once and reduced to the things worth looking at before
taking a turn: resource deltas, the state of every army, which settlements are
off raid cooldown, and which enemy armies are close enough to matter.

    python3 turn_report.py                 # watch forever
    python3 turn_report.py --once          # report the newest save and exit
    python3 turn_report.py --faction hippolyta

Reports go to stdout and are appended to turn_report.log.
"""

import argparse
import json
import math
import os
import re
import sys
import threading
import time
import traceback

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "..", "db-parser"))
from esf_parser import parse_esf_bytes
from loc import display_name as loc_display_name, load_cached

SAVE_DIR = os.path.expanduser(
    "~/Library/Application Support/Feral Interactive/Troy/VFS/User/AppData/"
    "Roaming/The Creative Assembly/Troy/save_games"
)
LOG = os.path.join(HERE, "turn_report.log")
STATE = os.path.join(HERE, "turn_report_state.json")
LOC_PATH = os.path.join(HERE, "loc_zh.json")

RESOURCES = ["troy_food", "troy_bronze", "troy_gold", "troy_wood", "troy_stones"]
RESOURCE_LABEL = {
    "troy_food": "食物", "troy_bronze": "青銅", "troy_gold": "黃金",
    "troy_wood": "木材", "troy_stones": "石材",
}
# Enemy armies further away than this can't reach us next turn, so they are noise.
THREAT_RADIUS = 40
# How far to scan for settlements worth detouring to raid.
RAID_SCAN_RADIUS = 60


def load_loc():
    try:
        return load_cached(LOC_PATH)
    except (OSError, ValueError):
        return {"full": {}, "short": {}}


LOC = load_loc()


def name(key):
    return loc_display_name(LOC, key, key) if key else key


def children(node):
    if isinstance(node, dict) and "_g" in node:
        for group in node["_g"]:
            for child in group:
                yield child


def find_all(node, record, out=None):
    if out is None:
        out = []
    if isinstance(node, dict) and node.get("_r") == record:
        out.append(node)
    for child in children(node):
        find_all(child, record, out)
    return out


def prims(node):
    return [c for c in children(node) if not isinstance(c, dict)]


def first_str(node, depth=0, limit=6):
    if isinstance(node, str) and node:
        return node
    if depth < limit and isinstance(node, dict):
        for child in children(node):
            found = first_str(child, depth + 1, limit)
            if found:
                return found
    return None


def first_int(node, depth=0, limit=6):
    """Faction id is the first integer in the node — not its position in the tree."""
    if isinstance(node, int) and not isinstance(node, bool):
        return node
    if depth < limit and isinstance(node, dict):
        for child in children(node):
            found = first_int(child, depth + 1, limit)
            if found is not None:
                return found
    return None


def positions(node, depth=0, limit=8, out=None):
    if out is None:
        out = []
    if isinstance(node, tuple) and len(node) == 2 and all(isinstance(v, float) for v in node):
        out.append(node)
    if depth < limit and isinstance(node, dict):
        for child in children(node):
            positions(child, depth + 1, limit, out)
    return out


def read_resources(faction):
    """Each pool is the triple (key, amount, POOLED_RESOURCE_FACTOR).

    Matching on the trailing factor node is what makes this safe: plain
    "string followed by int" also matches breakdown entries such as
    ('looting', 27) and unrelated nodes elsewhere under the faction.
    """
    out = {}
    for pool in find_all(faction, "POOLED_RESOURCE"):
        seq = list(children(pool))
        for i in range(len(seq) - 2):
            key, value, factor = seq[i], seq[i + 1], seq[i + 2]
            if not isinstance(key, str) or not isinstance(value, int):
                continue
            if not (isinstance(factor, dict) and factor.get("_r") == "POOLED_RESOURCE_FACTOR"):
                continue
            if key in RESOURCES and key not in out:
                out[key] = value
    return out


def turn_of(root):
    for calendar in find_all(root, "CAMPAIGN_CALENDAR"):
        for date in find_all(calendar, "DATE"):
            values = [c for c in children(date) if isinstance(c, int)]
            if values:
                return values[0]
    return None


def faction_strength(faction):
    units = 0
    men = 0
    levels = []
    forces = find_all(faction, "MILITARY_FORCE")
    for force in forces:
        for unit in find_all(force, "UNIT"):
            p = prims(unit)
            if len(p) > 6:
                units += 1
                men += p[1]
                levels.append(p[6])
    avg = sum(levels) / len(levels) if levels else 0.0
    return len(forces), units, men, avg


def raid_cooldowns(root, faction_key):
    """The capture-bonus cooldown table is a Lua state blob, one counter per settlement."""
    for node in find_all(root, "CAMPAIGN_SAVE_GAME"):
        pass  # walking the whole tree below is cheaper than a targeted search
    found = {}

    def walk(n):
        if isinstance(n, str) and n.startswith("return {") and faction_key in n:
            match = re.search(r'\["%s"\]=\{(.*?)\},\}?' % re.escape(faction_key), n, re.S)
            if match:
                for key, value in re.findall(r'\["(troy_main_[\w]+)"\]=(\d+)', match.group(1)):
                    found[key] = int(value)
        if isinstance(n, dict):
            for child in children(n):
                walk(child)

    walk(root)
    return found


def report(path, previous):
    root = parse_esf_bytes(open(path, "rb").read())
    turn = turn_of(root)

    factions = find_all(root, "FACTION")
    cqi_to_key = {}
    player = None
    player_key = None
    for faction in factions:
        # The faction key is a direct child; a deep search can surface a trait
        # string from some other faction and pick the wrong one.
        key = next((c for c in children(faction) if isinstance(c, str) and c.startswith("troy_")), None)
        cqi_to_key[first_int(faction)] = key
        if player is None and key and PLAYER_MATCH in key:
            player = faction
            player_key = key
    if player is None:
        raise ValueError("player faction not found")

    lines = [f"═══ 第 {turn} 回 ═══"]

    resources = read_resources(player)
    parts = []
    for key in RESOURCES:
        if key not in resources:
            continue
        value = resources[key]
        # troy_food decodes to nonsense in some saves (seen from turn 63 on):
        # the stored int comes back as a large negative. Every other pool is
        # fine, so this is an encoding case the ESF reader gets wrong rather
        # than a real value — don't print a number we know is wrong.
        if not -1_000_000 < value < 10_000_000:
            parts.append(f"{RESOURCE_LABEL[key]} ?(讀取失敗)")
            continue
        delta = ""
        if previous and key in previous.get("resources", {}):
            old = previous["resources"][key]
            if -1_000_000 < old < 10_000_000:
                delta = f"({value - old:+d})"
        parts.append(f"{RESOURCE_LABEL[key]} {value}{delta}")
    lines.append("資源: " + "  ".join(parts))

    # MILITARY_FORCE's second primitive is the commanding character's id, which
    # is how a force name gets attached to a position on the map.
    commander_of = {}
    lines.append("")
    for force in find_all(player, "MILITARY_FORCE"):
        label = first_str(force)
        p = prims(force)
        if len(p) > 1 and isinstance(p[1], int):
            commander_of[p[1]] = label
        # The general's own UNIT entry stores the horde's POPULATION in the slot
        # every other unit uses for its men count, so folding it into the total
        # made "12499人" mean 11191 tribespeople plus 1308 actual soldiers. Keep
        # them apart: the soldier count is what decides whether a fight is winnable.
        units = find_all(force, "UNIT")
        combat = 0
        men = 0
        population = 0
        levels = []
        for unit in units:
            key_nodes = find_all(unit, "UNIT_RECORD_KEY")
            key = first_str(key_nodes[0]) if key_nodes else ""
            p = prims(unit)
            if len(p) < 7:
                continue
            if "_hero_" in (key or ""):
                population = p[1]
                continue
            combat += 1
            men += p[1]
            levels.append(p[6])
        avg = sum(levels) / len(levels) if levels else 0.0
        buildings = [
            first_str(slot) for slot in find_all(force, "MILITARY_FORCE_SLOT")
            if (first_str(slot) or "").startswith("troy_amazons")
        ]
        lines.append(
            f"  {label}: {combat}/19單位 {men}兵 平均L{avg:.1f} "
            f"人口{population} 建築{len(buildings)}棟"
        )

    army_positions = []   # (label, (x, y))
    for character in find_all(root, "CHARACTER"):
        p = prims(character)
        if len(p) < 2 or p[1] != "general":
            continue
        if p[0] not in commander_of:
            continue
        coords = positions(character)
        if coords:
            army_positions.append((commander_of[p[0]], coords[0]))

    cooldowns = raid_cooldowns(root, player_key)
    ready = sorted(name(k) for k, v in cooldowns.items() if v == 0)
    soon = sorted(((v, name(k)) for k, v in cooldowns.items() if 0 < v <= 5))
    lines.append("")
    lines.append(f"可劫掠 ({len(ready)}): " + ("、".join(ready) if ready else "無"))
    if soon:
        lines.append("即將解鎖: " + "、".join(f"{n}({v}回合)" for v, n in soon))

    # Settlements absent from the cooldown table have never been raided, so they
    # are at full loot value — those are the ones worth walking to.
    nearby = []
    for region in find_all(root, "REGION"):
        p = prims(region)
        keys = [x for x in p if isinstance(x, str)]
        if not keys:
            continue
        key = keys[0]
        corners = []
        for los in find_all(region, "LINE_OF_SIGHT"):
            for c in prims(los):
                if isinstance(c, tuple) and len(c) == 2:
                    corners.append(c)
        if not corners or not army_positions:
            continue
        xs = [c[0] for c in corners]
        ys = [c[1] for c in corners]
        centre = ((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2)
        distance, who = min((math.dist(a[1], centre), a[0]) for a in army_positions)
        if distance > RAID_SCAN_RADIUS:
            continue
        cooldown = cooldowns.get(key)
        if cooldown is None:
            nearby.append((round(distance), who, name(key), "未洗過"))
        elif cooldown == 0:
            nearby.append((round(distance), who, name(key), "已回復"))
    if nearby:
        lines.append(f"附近可洗 (≤{RAID_SCAN_RADIUS}):")
        for distance, who, label, state in sorted(nearby)[:12]:
            lines.append(f"  {who} 距離{distance:3d}  {label}  {state}")

    at_war = set()
    allies = []
    arrays = find_all(player, "DIPLOMACY_RELATIONSHIPS_ARRAY")
    if arrays:
        for rel in find_all(arrays[0], "OLD_DIPLOMACY_RELATIONSHIP"):
            p = prims(rel)
            key = cqi_to_key.get(p[0])
            if not key:
                continue
            if p[3] == "war":
                at_war.add(key)
            elif p[3] == "military_allies":
                allies.append(name(key))

    previous_wars = set(previous.get("wars", [])) if previous else set()
    if previous_wars:
        started = at_war - previous_wars
        ended = previous_wars - at_war
        if started:
            lines.append("⚔ 新開戰: " + "、".join(name(k) for k in started))
        if ended:
            lines.append("✓ 戰爭結束: " + "、".join(name(k) for k in ended))

    threats = []
    for character in find_all(root, "CHARACTER"):
        p = prims(character)
        if len(p) < 2 or p[1] != "general":
            continue
        strings = []

        def collect(n, depth=0):
            if isinstance(n, str) and n:
                strings.append(n)
            if isinstance(n, dict) and depth < 5:
                for child in children(n):
                    collect(child, depth + 1)

        collect(character)
        enemy = next((s for s in strings if s in at_war), None)
        if not enemy or not army_positions:
            continue
        coords = positions(character)
        if not coords:
            continue
        distance, who = min((math.dist(a[1], coords[0]), a[0]) for a in army_positions)
        if distance <= THREAT_RADIUS:
            threats.append((round(distance), name(enemy), who))

    lines.append("")
    if threats:
        counted = {}
        for distance, enemy, who in sorted(set(threats)):
            counted.setdefault((who, enemy), []).append(distance)
        lines.append(f"附近敵軍 (≤{THREAT_RADIUS}):")
        for (who, enemy), distances in sorted(counted.items(), key=lambda kv: min(kv[1])):
            shown = "、".join(str(d) for d in sorted(distances))
            lines.append(f"  {who} ← {enemy}: {len(distances)}支 距離 {shown}")
    else:
        lines.append(f"附近敵軍 (≤{THREAT_RADIUS}): 無")

    lines.append(f"交戰 {len(at_war)} 家 | 同盟: {'、'.join(allies) if allies else '無'}")

    state = {
        "turn": turn,
        "resources": resources,
        "wars": sorted(at_war),
        "file": os.path.basename(path),
    }
    return "\n".join(lines), state


def newest_save(save_dir, campaign):
    entries = []
    for entry in os.listdir(save_dir):
        if not entry.endswith(".save"):
            continue
        full = os.path.join(save_dir, entry)
        try:
            entries.append((os.path.getmtime(full), full))
        except OSError:
            continue
    if campaign:
        entries = [e for e in entries if campaign in os.path.basename(e[1])]
    if not entries:
        return None
    return max(entries)[1]


def stable(path, settle=2.0, tries=8):
    """The game writes saves incrementally; reading one mid-write gives garbage."""
    last = -1
    for _ in range(tries):
        try:
            size = os.path.getsize(path)
        except OSError:
            return False
        if size == last and size > 0:
            return True
        last = size
        time.sleep(settle)
    return False


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--save-dir", default=SAVE_DIR)
    parser.add_argument("--campaign", default=None, help="substring of the save filename")
    parser.add_argument("--faction", default="penthesilea")
    parser.add_argument("--interval", type=float, default=20.0)
    parser.add_argument("--once", action="store_true")
    args = parser.parse_args()

    global PLAYER_MATCH
    PLAYER_MATCH = args.faction

    previous = None
    if os.path.exists(STATE):
        try:
            previous = json.load(open(STATE))
        except ValueError:
            previous = None

    seen = previous.get("file") if previous else None

    while True:
        path = newest_save(args.save_dir, args.campaign)
        if path and os.path.basename(path) != seen and stable(path):
            try:
                text, state = report(path, previous)
            except Exception:
                traceback.print_exc(file=sys.stderr)
                seen = os.path.basename(path)
            else:
                print(text, flush=True)
                print(flush=True)
                with open(LOG, "a", encoding="utf-8") as handle:
                    handle.write(text + "\n\n")
                json.dump(state, open(STATE, "w"), ensure_ascii=False)
                previous = state
                seen = state["file"]
        if args.once:
            return 0
        time.sleep(args.interval)


if __name__ == "__main__":
    code = [0]

    def target():
        try:
            code[0] = main() or 0
        except KeyboardInterrupt:
            code[0] = 0
        except Exception:
            traceback.print_exc()
            code[0] = 1

    threading.stack_size(1024 * 1024 * 1024)
    thread = threading.Thread(target=target)
    thread.start()
    thread.join()
    sys.exit(code[0])
