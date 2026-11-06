#!/usr/bin/env python3
"""Build zh.w3strings for the Flying Mounts settings menu (設定 → 模組 → 飛行坐騎).

The menu itself is defined in bin/config/r4game/user_config_matrix/pc/flyingMountsSettings.xml;
its displayName values are localisation keys (same approach as RER / AutoLoot), resolved by
igmOptions.ws as  panel_<group part>,  option_<var displayName>,  preset_value_<option displayName>.

    python3 build_strings.py <output zh.w3strings>
    (normally: <game>/mods/modFlyingMountsCore/content/zh.w3strings)

IDs: 2110000000 + Nexus id 14470 * 1000.
"""
import os, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'save-parser'))
from w3strings import W3Strings, LANG_KEYS, key_hash  # noqa: E402

BASE_ID = 2124470000
STRINGS = [  # (key, text) -- id = BASE_ID + index
    ('panel_mods', '模組'),
    ('panel_fmc_flying_mounts', '飛行坐騎'),
    ('option_fmc_current_mount', '目前坐騎'),
    ('preset_value_fmc_mount_forktail', '叉尾龍'),
    ('preset_value_fmc_mount_griffin', '獅鷲獸'),
    ('preset_value_fmc_mount_royalwyvern', '皇家翼手龍'),
    ('preset_value_fmc_mount_archgriffin', '大獅鷲獸'),
    ('preset_value_fmc_mount_cockatrice', '石化雞蛇'),
]


def build():
    w = W3Strings()
    w.version = 162
    w.file_key = LANG_KEYS['zh'][0]
    w.entries, w.hashes, w.texts = [], [], {}
    for n, (key, text) in enumerate(STRINGS):
        i = BASE_ID + n
        w.entries.append([i, n, 0])  # offset only orders the text block
        w.hashes.append([key_hash(key), i])
        w.texts[i] = text
    w.hashes.sort()  # every game/mod file keeps the hash table sorted (lookup by hash)
    return w.save_bytes()


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    data = build()
    with open(sys.argv[1], 'wb') as f:
        f.write(data)
    check = W3Strings.load(sys.argv[1])
    for i, _o, _l in sorted(check.entries):
        print(i, check.texts[i])
