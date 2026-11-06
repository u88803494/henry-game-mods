#!/usr/bin/env python3
"""Known alchemy recipes of a save vs. Geralt's inventory: what can be brewed, what is already owned.

Save side (verified by bytes on v5.01 / saveVersion 67):
  W3PlayerWitcher's `private saved var alchemyRecipes : array<name>` (playerWitcher.ws) is stored as a
  scripted-property block
      "PORP" u16 name("alchemyRecipes") u16 type("array:2,0,CName") u32 size, u32 count, count * u16 CName
  (size == 4 + 2*count). The list is alphabetical, matching AddAlchemyRecipe() which inserts sorted.
  `itemSlots : array<SItemUniqueId>` (equipped items) is a PORP of type "array:2,0,SItemUniqueId";
  each filled slot holds the field  u16 name("value") u16 type("Uint32") u32 8, u32 uid  which is the
  same unique id the inventory parser reads. Only used to exclude equipped mutagens, as the game does.

Game side (read-only): <custom><alchemy_recipes><recipe name_name=.. cookedItem_name=.. cookedItemType=..
level=..><ingredients><ingredient item_name=.. quantity=../>  inside
  gameplay/items{,_plus}/def_item_alchemy_recipes_*.xml          (xml.bundle)
  dlc/{ep1,bob}/data/gameplay/items{,_plus}/def_item_alchemy_recipes_*.xml   (ep1/bob.bundle)
The items_plus (NG+) copies are identical to the normal ones in v5.01, NG+ saves still prefer them.

Rules mirrored from W3AlchemyManager.CanCookRecipe (alchemyManager.ws):
  - cooked item tagged SingletonItem (potions, decoctions, oils, bombs): refilled by meditation with
    alcohol; cannot be brewed again while you own it or the same item at an equal/higher tier.
  - ingredients tagged MutagenIngredient only count copies that are not equipped.
  - everything else: inventory quantity by name.
"""
import json, os, re, struct

from itemdb import ItemDB, bundle_files, CACHE_DIR, DEFAULT_GAME_DIR
from w3strings import W3Strings, key_hash

RECIPE_BUNDLES = ('xml', 'ep1', 'bob')
CACHE_VERSION = 1

# group title per cookedItemType = the game's own key (AlchemyCookedItemTypeToLocKey, alchemyTypes.ws)
TYPE_LOC_KEYS = {
    'potion': 'panel_alchemy_tab_potions', 'mutagen_potion': 'panel_inventory_filter_type_decoctions',
    'oil': 'panel_alchemy_tab_oils', 'petard': 'panel_alchemy_tab_bombs',
    'Substance': 'item_category_Substance', 'alcohol': 'panel_inventory_filter_type_alcohols',
    'dye': 'item_category_dye', 'quest': 'panel_button_worldmap_showquests', 'bolt': 'item_category_bolt',
}
TYPE_ORDER = ['potion', 'mutagen_potion', 'oil', 'petard', 'Substance', 'alcohol', 'dye', 'quest', 'bolt']

RECIPE_RE = re.compile(r'<recipe\b([^>]*)>(.*?)</recipe>', re.S)
ATTR_RE = re.compile(r'(\w+)\s*=\s*"([^"]*)"')
ING_RE = re.compile(r'<ingredient\b([^>]*?)/?>')


def _recipe_files(name):
    return re.search(r'gameplay\\items(_plus)?\\def_item_alchemy_recipes[^\\]*\.xml$', name) is not None


def _build(game_dir):
    bdir = os.path.join(game_dir, 'content', 'content0', 'bundles')
    base, plus, mtimes = {}, {}, {}
    for b in RECIPE_BUNDLES:
        p = os.path.join(bdir, b + '.bundle')
        if not os.path.exists(p):
            continue
        mtimes[b] = os.path.getmtime(p)
        for name, data in bundle_files(p, _recipe_files):
            text = data.decode('utf-8-sig', 'replace')
            k = text.find('<alchemy_recipes')
            if k < 0:
                continue
            target = plus if '\\items_plus\\' in name else base
            for m in RECIPE_RE.finditer(text, k):
                a = dict(ATTR_RE.findall(m.group(1)))
                if 'name_name' not in a:
                    continue
                ings = []
                for ia in ING_RE.findall(m.group(2)):
                    ia = dict(ATTR_RE.findall(ia))
                    if 'item_name' in ia:
                        ings.append([ia['item_name'], int(ia.get('quantity', '1'))])
                target.setdefault(a['name_name'], {
                    'cooked': a.get('cookedItem_name', ''), 'type': a.get('cookedItemType', ''),
                    'level': int(a.get('level', '-1') or -1), 'ingredients': ings, 'src': name})
    zh = W3Strings.load(os.path.join(game_dir, 'content', 'content0', 'zh.w3strings'))
    by_hash = {h: i for h, i in zh.hashes}
    labels = {}
    for t, key in TYPE_LOC_KEYS.items():
        i = by_hash.get(key_hash(key))
        if i is not None and zh.texts.get(i):
            labels[t] = zh.texts[i]
    return {'version': CACHE_VERSION, 'mtimes': mtimes, 'base': base, 'plus': plus, 'labels': labels}


class RecipeDB:
    def __init__(self, game_dir=None):
        game_dir = game_dir or os.environ.get('W3_GAME_DIR') or DEFAULT_GAME_DIR
        bdir = os.path.join(game_dir, 'content', 'content0', 'bundles')
        mtimes = {b: os.path.getmtime(os.path.join(bdir, b + '.bundle')) for b in RECIPE_BUNDLES
                  if os.path.exists(os.path.join(bdir, b + '.bundle'))}
        os.makedirs(CACHE_DIR, exist_ok=True)
        cache = os.path.join(CACHE_DIR, 'alchemy_recipes.json')
        db = None
        if os.path.exists(cache):
            try:
                db = json.load(open(cache, encoding='utf-8'))
                if db.get('version') != CACHE_VERSION or db.get('mtimes') != mtimes:
                    db = None
            except (ValueError, OSError):
                db = None
        if db is None:
            db = _build(game_dir)
            with open(cache, 'w', encoding='utf-8') as f:
                json.dump(db, f, ensure_ascii=False)
        self.base, self.plus, self.labels = db['base'], db['plus'], db['labels']

    def get(self, name, ngplus=False):
        order = (self.plus, self.base) if ngplus else (self.base, self.plus)
        for t in order:
            if name in t:
                return t[name]
        return None


# ---------------------------------------------------------------- save side
def _porps(sv, prop, type_name):
    """Bodies of all PORP blocks with this property name and type."""
    try:
        nm = sv.names.index(prop) + 1
        ty = sv.names.index(type_name) + 1
    except ValueError:
        return []
    d, out, pos = sv.d, [], 0
    pat = b'PORP' + struct.pack('<HH', nm, ty)
    while True:
        o = d.find(pat, pos)
        if o < 0:
            return out
        pos = o + 4
        size = struct.unpack_from('<I', d, o + 8)[0]
        out.append(d[o + 12:o + 12 + size])


def known_recipes(sv):
    """Geralt's known alchemy recipe names (W3PlayerWitcher.alchemyRecipes). None if not found."""
    for body in _porps(sv, 'alchemyRecipes', 'array:2,0,CName'):
        count = struct.unpack_from('<I', body, 0)[0]
        if len(body) != 4 + 2 * count:
            continue
        return [sv.name(x) for x in struct.unpack_from(f'<{count}H', body, 4)]
    return None


def equipped_uids(sv, inv_uids):
    """Unique ids in W3PlayerWitcher.itemSlots (the candidate that best matches Geralt's inventory)."""
    try:
        pat = struct.pack('<HHI', sv.names.index('value') + 1, sv.names.index('Uint32') + 1, 8)
    except ValueError:
        return set()
    best = set()
    for body in _porps(sv, 'itemSlots', 'array:2,0,SItemUniqueId'):
        uids, k = set(), 0
        while True:
            k = body.find(pat, k)
            if k < 0:
                break
            uids.add(struct.unpack_from('<I', body, k + 8)[0]); k += 1
        if len(uids & inv_uids) > len(best & inv_uids):
            best = uids
    return best & inv_uids


TIER_RE = re.compile(r'^(.*) ([123])$')


def analyze(sv, game_dir=None):
    from w3save import player_inventory
    names = known_recipes(sv)
    if names is None:
        raise ValueError('存檔裡找不到 alchemyRecipes（可能是 Ciri 段落或格式不同）')
    _o, inv = player_inventory(sv)
    if inv is None:
        raise ValueError('找不到 Geralt 的背包')
    ng = bool(sv.find('NewGamePlus', 'active') and sv.value(sv.find('NewGamePlus', 'active')))
    idb, rdb = ItemDB(game_dir), RecipeDB(game_dir)
    equipped = equipped_uids(sv, {i.uid for i in inv})
    qty, free_qty = {}, {}
    for it in inv:
        qty[it.name] = qty.get(it.name, 0) + it.qty
        if it.uid not in equipped:
            free_qty[it.name] = free_qty.get(it.name, 0) + it.qty

    def zh(name):
        r = idb.lookup(name, ngplus=ng)
        return r.get('zh') if r else None

    def tags(name):
        r = idb.lookup(name, ngplus=ng)
        return r.get('tags', []) if r else []

    rows = []
    for rn in names:
        rec = rdb.get(rn, ngplus=ng)
        row = {'recipe': rn, 'rec': rec}
        rows.append(row)
        if rec is None:
            row['status'] = 'unknown'
            continue
        cooked = rec['cooked']
        row['singleton'] = 'SingletonItem' in tags(cooked)
        row['owned'] = qty.get(cooked, 0)
        row['owned_higher'] = None
        if row['singleton'] and not row['owned']:
            m = TIER_RE.match(cooked)
            base = m.group(1) if m else cooked
            for n in qty:  # same item at an equal or higher tier also blocks brewing (CanCookRecipe)
                mm = TIER_RE.match(n)
                if mm and mm.group(1) == base and int(mm.group(2)) >= rec['level'] and n != cooked:
                    row['owned_higher'] = n
                    break
        missing = []
        for item, need in rec['ingredients']:
            have = free_qty.get(item, 0) if 'MutagenIngredient' in tags(item) else qty.get(item, 0)
            if have < need:
                missing.append((item, have, need))
        row['missing'] = missing
        if row['singleton'] and (row['owned'] or row['owned_higher']):
            row['status'] = 'owned'
        elif not missing:
            row['status'] = 'craftable'
        elif row['owned']:
            row['status'] = 'owned'
        else:
            row['status'] = 'missing'
    return rows, rdb, zh, len(equipped)


def print_alchemy(sv, game_dir=None, english=False):
    rows, rdb, zh, n_equipped = analyze(sv, game_dir)

    def nm(name):
        z = zh(name)
        if z is None:
            return f'【未解析】{name}'
        return f'{z} ({name})' if english else z

    def label(t):
        return rdb.labels.get(t) or f'【未解析】{t}'

    def kind(r):
        return '冥想自動補充' if r['singleton'] else '一次性'

    def by_type(rs):
        out = {}
        for r in rs:
            out.setdefault(r['rec']['type'], []).append(r)
        for t in sorted(out, key=lambda t: (TYPE_ORDER.index(t) if t in TYPE_ORDER else 99, t)):
            yield t, sorted(out[t], key=lambda r: (r['rec']['cooked']))

    known = [r for r in rows if r['status'] != 'unknown']
    cooked_count = {}
    for r in known:
        cooked_count[r['rec']['cooked']] = cooked_count.get(r['rec']['cooked'], 0) + 1

    def item(r):
        # several recipes can yield the same item (mutagen conversions): name the recipe too
        s = nm(r['rec']['cooked'])
        if cooked_count[r['rec']['cooked']] > 1:
            s += f'（{nm(r["recipe"])}）'
        return s
    print(f'# Geralt 已學會的鍊金術配方：{len(rows)} 個（存檔 alchemyRecipes）')
    print('  「冥想自動補充」= 遊戲資料標記為 SingletonItem，做過一次後冥想會用烈酒補滿；「一次性」= 做了就消耗掉。')
    if n_equipped:
        print(f'  已裝備中的 {n_equipped} 件物品不算進突變原材料數量（和遊戲相同）。')

    a = [r for r in known if r['status'] == 'craftable']
    a_refill = [r for r in a if r['singleton']]
    a_once = [r for r in a if not r['singleton']]
    print(f'\n## (a) 可以做但還沒做過（做一次之後冥想會自動補）：{len(a_refill)} 個')
    for t, rs in by_type(a_refill):
        print(f'  ### {label(t)}')
        for r in rs:
            print(f'    {item(r)}')
    print(f'\n## (a2) 材料夠、可以做的一次性物品（做了會消耗材料，不會自動補）：{len(a_once)} 個')
    for t, rs in by_type(a_once):
        print(f'  ### {label(t)}')
        for r in rs:
            own = f'  （身上已有 {r["owned"]}）' if r['owned'] else ''
            print(f'    {item(r)}{own}')

    b = [r for r in known if r['status'] == 'owned']
    print(f'\n## (b) 已經有的：{len(b)} 個')
    for t, rs in by_type(b):
        print(f'  ### {label(t)}')
        for r in rs:
            if r['owned']:
                extra = '' if r['singleton'] else f'  ×{r["owned"]}'
            else:
                extra = f'  （已有更高階：{nm(r["owned_higher"])}）'
            print(f'    {item(r)}  [{kind(r)}]{extra}')

    c = [r for r in known if r['status'] == 'missing']
    print(f'\n## (c) 材料不夠：{len(c)} 個')
    for t, rs in by_type(c):
        print(f'  ### {label(t)}')
        for r in rs:
            miss = '、'.join(f'{nm(i)} {h}/{n}' for i, h, n in r['missing'])
            print(f'    {item(r)}  [{kind(r)}]  缺：{miss}')

    u = [r for r in rows if r['status'] == 'unknown']
    if u:
        print(f'\n## 【未解析】遊戲資料裡找不到定義的配方：{len(u)} 個')
        for r in u:
            print(f'    【未解析】{r["recipe"]}')
