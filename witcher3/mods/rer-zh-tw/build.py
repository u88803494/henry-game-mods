"""Build a Traditional Chinese zh.w3strings for Random Encounters Reworked (RER).

RER ships zh.w3strings with English text. This replaces the text with:
  1. the game's own official zh strings, for strings identical to a vanilla en string
  2. zh-tw.json, hand translations keyed by the last 3 digits of the string id

    python3 build.py <RER content dir> <game content0 dir> <output zh.w3strings>
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', 'save-parser'))
from w3strings import W3Strings  # noqa: E402

ID_PREFIX = 2115018000
PLACEHOLDER = re.compile(r'\{\{\w+\}\}')


def official_map(content0):
    en = W3Strings.load(os.path.join(content0, 'en.w3strings')).texts
    zh = W3Strings.load(os.path.join(content0, 'zh.w3strings')).texts
    out = {}
    for i, t in en.items():
        if zh.get(i, '').strip():
            out.setdefault(t, zh[i])
    return out


def main(rer_content, content0, output):
    en = W3Strings.load(os.path.join(rer_content, 'en.w3strings'))
    zh = W3Strings.load(os.path.join(rer_content, 'zh.w3strings'))
    manual = json.load(open(os.path.join(os.path.dirname(__file__), 'zh-tw.json'), encoding='utf-8'))
    official = official_map(content0)
    missing = []
    for i in zh.texts:
        src = en.texts[i]
        key = f'{i - ID_PREFIX:03d}'
        if key in manual:
            text = manual[key]
        elif src in official:
            text = official[src]
        else:
            missing.append((i, src))
            continue
        if sorted(PLACEHOLDER.findall(text)) != sorted(PLACEHOLDER.findall(src)):
            raise ValueError(f'placeholder mismatch in {i}: {src!r} -> {text!r}')
        zh.texts[i] = text
    for i, src in missing:
        print(f'untranslated {i}: {src!r}')
    open(output, 'wb').write(zh.save_bytes())
    print(f'wrote {output}: {len(zh.texts) - len(missing)} translated, {len(missing)} left in English')


if __name__ == '__main__':
    main(*sys.argv[1:4])
