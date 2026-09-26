#!/usr/bin/env python3
"""Tell you whether TROY actually loaded your mods, without needing the game open.

Run it after quitting the game:

    python3 verify_mods.py

It reads what the game left behind — the mod folder, the Lua mod log, and the
VFS log — and reports whether each pack was found, loaded, and executed.

Why this exists
---------------
Verifying a mod normally means watching the game: did the Mod Manager list it,
did the script run, did anything break. But TROY writes all of that to disk, so
the answer is recoverable afterwards. That matters when the person who can
launch the game and the person reading the logs aren't in the same place.

For the Lua log to say anything useful the mod must call ModLog(); for the VFS
log to exist at all, `vfs_log_level` in preferences.script.txt must be 1 or
higher (0 = off, which is the default).
"""

import os
import re
import sys

FERAL_ROOT = os.path.expanduser(
    "~/Library/Application Support/Feral Interactive/Troy/VFS"
)
# Feral's Mac build uses two directories, and only one of them is yours.
#
#   local_mods/<name>/<name>.pack   <- put mods HERE
#   mods/<name>                     -> symlink, created by the launcher
#
# The launcher scans local_mods on startup and links each mod into mods/,
# which is what the game actually loads. mods/ is therefore managed: a pack
# dropped straight into it is deleted on the next launch. Verified by finding
# mods/hecatomb_reminder as a symlink back into local_mods, timestamped to the
# moment the launcher ran.
SOURCE_DIR = os.path.join(FERAL_ROOT, "Local", "local_mods")
LINK_DIR = os.path.join(FERAL_ROOT, "Local", "mods")
GAME_DATA = os.path.join(
    FERAL_ROOT, "User", "AppData", "Roaming", "The Creative Assembly", "Troy"
)
LOGS_DIR = os.path.join(GAME_DATA, "logs")
PREFS = os.path.join(GAME_DATA, "scripts", "preferences.script.txt")

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "db-parser"))


def rel_age(path):
    """'3 minutes ago' style, so you can tell logs from this run apart from old ones."""
    import time

    try:
        delta = time.time() - os.path.getmtime(path)
    except OSError:
        return "missing"
    for limit, unit, name in ((60, 1, "s"), (3600, 60, "m"), (86400, 3600, "h")):
        if delta < limit:
            return f"{int(delta / unit)}{name} ago"
    return f"{int(delta / 86400)}d ago"


def check_packs():
    """Packs in local_mods, plus whether the launcher linked them into mods."""
    from packfile import read_pack

    names = []
    print("== local_mods (where mods go) ==")
    print(f"   {SOURCE_DIR}")
    if not os.path.isdir(SOURCE_DIR):
        print("   MISSING")
        return names

    found = []
    for dirpath, _dirnames, filenames in os.walk(SOURCE_DIR):
        for filename in sorted(filenames):
            if filename.endswith(".pack"):
                found.append(os.path.join(dirpath, filename))

    if not found:
        print("   no .pack files")
        print("   (expected layout: local_mods/my_mod/my_mod.pack)")
    for path in found:
        size = os.path.getsize(path)
        shown = os.path.relpath(path, SOURCE_DIR)
        note = "" if os.sep in shown else "  <- loose at top level, needs its own subfolder"
        try:
            data, index, meta = read_pack(path)
            ok = meta["bytes_accounted"] == meta["total_size"]
            entries = sorted(index)
            print(f"\n   {shown}  ({size:,} bytes, {rel_age(path)}){note}")
            print(f"      structure: {'valid' if ok else 'CORRUPT'}, {len(entries)} entries")
            for entry in entries[:6]:
                print(f"        {entry}")
            if len(entries) > 6:
                print(f"        ... and {len(entries) - 6} more")
            for entry in entries:
                if entry.endswith(".lua"):
                    names.append(entry.replace("\\", "/").rsplit("/", 1)[-1][:-4])
        except Exception as exc:
            print(f"\n   {shown}  ({size:,} bytes)")
            print(f"      UNREADABLE: {type(exc).__name__}: {exc}")

    print("\n== mods (launcher-managed links) ==")
    print(f"   {LINK_DIR}")
    if not os.path.isdir(LINK_DIR):
        print("   MISSING")
        return names
    for name in sorted(os.listdir(LINK_DIR)):
        path = os.path.join(LINK_DIR, name)
        if os.path.islink(path):
            target = os.readlink(path)
            state = "ok" if os.path.exists(path) else "BROKEN -- target is gone"
            print(f"   {name:24s} -> link, {state}")
        elif os.path.isdir(path):
            packs = [f for f in os.listdir(path) if f.endswith(".pack")]
            print(f"   {name:24s}    real directory, {len(packs)} pack(s)")
        else:
            print(f"   {name:24s}    file  <- will be deleted on next launch")
    if not any(os.path.islink(os.path.join(LINK_DIR, n)) for n in os.listdir(LINK_DIR)):
        print("   (no links yet -- launch the game once so the launcher creates them)")
    return names


def check_vfs_setting():
    print("\n== vfs_log_level ==")
    try:
        text = open(PREFS, encoding="utf-8", errors="replace").read()
    except OSError:
        print("   preferences.script.txt not found")
        return
    match = re.search(r"^vfs_log_level (\d+);", text, re.M)
    if not match:
        print("   setting not present")
        return
    level = int(match.group(1))
    note = "off — VFS log will not be written" if level == 0 else "on"
    print(f"   {level}  ({note})")


def check_lua_log(expected):
    """The mod loader prints a Loading/Executing banner even with zero mods."""
    path = os.path.join(LOGS_DIR, "lua_mod_log.txt")
    print("\n== lua_mod_log.txt ==")
    if not os.path.exists(path):
        print("   missing — the game has not run the mod loader yet")
        return
    print(f"   {rel_age(path)}, {os.path.getsize(path):,} bytes")
    text = open(path, encoding="utf-8", errors="replace").read()

    for section in ("Loading Mods", "Executing Mods"):
        # Each block is: a row of stars, the section name on its own line, the
        # content, then another row of stars. The stars come *before* the name,
        # so a pattern expecting them after it never matches and every section
        # silently reads as empty -- which is how this looked broken while the
        # mod output right below it was fine.
        pattern = re.compile(
            re.escape(section) + r"[^\n]*\n(.*?)(?=\*{10,}|\Z)", re.S
        )
        match = pattern.search(text)
        body = (match.group(1).strip() if match else "")
        print(f"\n   [{section}]")
        if body:
            for line in body.splitlines():
                if line.strip():
                    print(f"      {line.strip()}")
        else:
            print("      (empty)")

    if expected:
        print("\n   expected from the packs above:")
        for name in expected:
            hit = name in text
            print(f"      {'FOUND   ' if hit else 'NOT SEEN'} {name}")

    # Anything our own mods logged via ModLog().
    tagged = [l for l in text.splitlines() if l.strip().startswith("[")]
    if tagged:
        print("\n   mod output:")
        for line in tagged[-25:]:
            print(f"      {line.strip()}")


def check_other_logs():
    print("\n== other logs ==")
    if not os.path.isdir(LOGS_DIR):
        print("   logs directory missing")
        return
    for name in sorted(os.listdir(LOGS_DIR)):
        path = os.path.join(LOGS_DIR, name)
        if not os.path.isfile(path):
            continue
        size = os.path.getsize(path)
        flag = ""
        if name == "no_clean_exit":
            flag = "  <- game did not exit cleanly (crash or force quit)"
        if re.search(r"vfs", name, re.I):
            flag = "  <- VFS log, lists which packs were mounted"
        print(f"   {name:24s} {size:>9,} bytes  {rel_age(path):>10s}{flag}")

    # Surface errors from the general log, which is where script failures land.
    info = os.path.join(LOGS_DIR, "log_info.log.txt")
    if os.path.exists(info):
        text = open(info, encoding="utf-8", errors="replace").read()
        bad = [l for l in text.splitlines()
               if re.search(r"error|fail|exception|script_error", l, re.I)]
        if bad:
            print(f"\n   errors in log_info.log.txt ({len(bad)} lines, last 10):")
            for line in bad[-10:]:
                print(f"      {line.strip()[:160]}")


def main():
    print("TROY mod verification\n")
    expected = check_packs()
    check_vfs_setting()
    check_lua_log(expected)
    check_other_logs()
    print(
        "\nWhat to look for:\n"
        "  - each pack reports 'structure: valid'\n"
        "  - [Loading Mods] and [Executing Mods] name your Lua file\n"
        "  - 'mod output' shows the lines your mod logged\n"
        "  - no_clean_exit present means the game crashed or was force quit"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
