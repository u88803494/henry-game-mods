#!/usr/bin/env python3
"""Gwent collection and decks from a save, with official zh card names.

  python3 gwent.py                 latest save: collection (by faction) + decks
  python3 gwent.py --new [N]       cards gained in the latest save vs the save N steps older (default 1)
  python3 gwent.py --saves         list recent saves (newest first)
  python3 gwent.py <save> [...]    use a specific save instead of the latest

Card definitions come from gameplay\\items\\def_gwint_cards_final.xml in xml.bundle; names from zh.w3strings.
Save layout (CR4GwintManager): SBCollectionCardSize/SBCollectionCard{cardIndex,numCopies},
SBLeaderCollectionCardSize, GwintDecks/GwintDeck{DeckUnlocked,LeaderIndex,CardCount,GwintDeckCard{cardIndex}}.
"""
import collections, glob, os, re, sys

import itemdb
from w3save import Save
from w3strings import W3Strings, key_hash

SAVE_DIR = os.path.expanduser(
    '~/Library/Application Support/Cyder/bottles/shared/drive_c/users/crossover/Documents/The Witcher 3/gamesaves')
FACTIONS = {'F_NORTHERN_KINGDOM': '北方領域', 'F_NEUTRAL': '中立', 'F_NILFGAARD': '尼弗迦德',
            'F_SCOIATAEL': '松鼠黨', 'F_NO_MANS_LAND': '怪物', 'F_SKELLIGE': '史凱利傑'}
ROWS = {'T:MELEE': '近戰', 'T:RANGED': '遠程', 'T:SIEGE': '攻城'}


def load_cards(game_dir=itemdb.DEFAULT_GAME_DIR):
    d = os.path.join(game_dir, 'content', 'content0')
    zh = W3Strings.load(os.path.join(d, 'zh.w3strings'))
    by_hash = {h: i for h, i in zh.hashes}
    text = lambda k: zh.texts.get(by_hash.get(key_hash(k))) if k else None
    want = lambda n: n in ('gameplay\\items\\def_gwint_cards_final.xml',
                           'gameplay\\items\\def_gwint_battle_king_cards.xml')
    cards = {}
    for _, data in itemdb.bundle_files(os.path.join(d, 'bundles', 'xml.bundle'), want):
        xml = re.sub(r'<!--.*?-->', '', data.decode('utf-8-sig'), flags=re.S)
        for m in re.finditer(r'<card\s+(.*?)>(.*?)</card>', xml, re.S):
            a = dict(re.findall(r'(\w+)="([^"]*)"', m.group(1)))
            flags = [f.replace('TYPE_', 'T:').replace('EFFECT_', 'E:') for f in re.findall(r'name="(\w+)"', m.group(2))]
            name = (text(a.get('title')) or a.get('name') or '').replace('<br>', '：')
            cards[int(a['index'])] = {'name': name, 'power': int(a.get('power', 0)),
                                      'faction': a.get('faction_index'), 'flags': flags}
    return cards


def find(node, name):
    for c in node.children:
        if c.name == name:
            return c
        r = find(c, name)
        if r:
            return r


def read_gwent(path):
    s = Save(path)
    gm = find(s.root, 'CR4GwintManager')
    coll, decks = collections.Counter(), []
    for ch in gm.children:
        if ch.name in ('SBCollectionCardSize', 'SBLeaderCollectionCardSize'):
            for x in ch.children:
                if x.name in ('SBCollectionCard', 'SBLeaderCollectionCard'):
                    v = {y.name: s.value(y) for y in x.children}
                    coll[v['cardIndex']] += v['numCopies']
        elif ch.name == 'GwintDecks':
            for dk in (x for x in ch.children if x.name == 'GwintDeck'):
                vals = {x.name: s.value(x) for x in dk.children if x.kind == 'VL'}
                cards = collections.Counter(s.value(x.children[0]) for x in dk.children if x.name == 'GwintDeckCard')
                decks.append((vals.get('LeaderIndex'), cards))
    return coll, decks


def describe(cards, i):
    c = cards.get(i)
    if not c:
        return f'[{i}] ?'
    row = '/'.join(ROWS[f] for f in c['flags'] if f in ROWS)
    tags = [t for t, f in (('英雄', 'T:HERO'), ('間諜', 'T:SPY'), ('同袍', 'E:SAME_T:MORALE'),
                           ('召集', 'E:SUMMON_CLONES'), ('醫生', 'E:NURSE'), ('天氣', 'T:WEATHER')) if f in c['flags']]
    if i >= 1000:
        tags.append('領袖')
    power = f"{c['power']}點" if any(f in ROWS for f in c['flags']) else ''
    return ' '.join(x for x in (c['name'], power, row, '・'.join(tags), FACTIONS.get(c['faction'], c['faction'])) if x)


def saves():
    return sorted(glob.glob(os.path.join(SAVE_DIR, '*.sav')), key=os.path.getmtime, reverse=True)


def main(argv):
    paths = [a for a in argv if a.endswith('.sav')]
    args = [a for a in argv if not a.endswith('.sav')]
    recent = saves()
    if '--saves' in args:
        for p in recent[:15]:
            print(os.path.basename(p))
        return
    cards = load_cards()
    latest = paths[0] if paths else recent[0]
    print('#', os.path.basename(latest))
    if '--new' in args:
        k = args.index('--new')
        n = int(args[k + 1]) if k + 1 < len(args) and args[k + 1].isdigit() else 1
        older = recent[recent.index(latest) + n] if latest in recent else recent[n]
        print('# 對照', os.path.basename(older))
        diff = read_gwent(latest)[0] - read_gwent(older)[0]
        for i, cnt in sorted(diff.items()):
            print(f'  +{cnt}  {describe(cards, i)}')
        if not diff:
            print('  （沒有新牌）')
        return
    coll, decks = read_gwent(latest)
    by_fac = collections.defaultdict(list)
    for i, cnt in sorted(coll.items()):
        by_fac[cards.get(i, {}).get('faction')].append((i, cnt))
    for fac in FACTIONS:
        if by_fac.get(fac):
            print(f'\n## 收藏：{FACTIONS[fac]}')
            for i, cnt in by_fac[fac]:
                print(f'  {cnt}x  {describe(cards, i)}')
    for leader, dc in decks:
        if sum(dc.values()) >= 10:
            # Commander's Horn carries row flags too; only creatures count as units.
            units = sum(n for i, n in dc.items() if 'T:CREATURE' in cards.get(i, {}).get('flags', []))
            print(f'\n## 牌組（領袖 {describe(cards, leader)}，{sum(dc.values())} 張，單位 {units} 張）')
            for i, cnt in sorted(dc.items()):
                print(f'  {cnt}x  {describe(cards, i)}')


if __name__ == '__main__':
    main(sys.argv[1:])
