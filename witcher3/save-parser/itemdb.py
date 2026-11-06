#!/usr/bin/env python3
"""Item database built from the installed game: internal item name -> category, tags, official zh name.

Reads (never writes) the game folder:
  content/content0/bundles/{xml,dlc0,ep1,bob}.bundle   POTATO70 bundles, item definitions
      gameplay/items/*.xml          normal game        gameplay/items_plus/*.xml   NG+ variants
      dlc/<dlc>/data/gameplay/items{,_plus}/*.xml     Hearts of Stone (ep1), Blood and Wine (bob), free DLC
  content/content0/zh.w3strings                        Traditional Chinese text (see w3strings.py)

Bundle (verified on v5.01): "POTATO70", u32 bundle_size, u32 0, u32 toc_size, ... ; TOC at 0x20,
304-byte entries: name[256], hash[16], u32 offset, u32 0, u32 size, u32 zsize, u32 crc?, u32 compression
(0 = stored, 1 = zlib; nothing else occurs in these four bundles).

The result is cached as JSON in .cache/ next to this file (gitignored); delete it to rebuild.
"""
import json, os, re, struct, zlib

from w3strings import W3Strings, key_hash

DEFAULT_GAME_DIR = os.path.expanduser(
    '~/Library/Application Support/Cyder/bottles/shared/drive_c/Program Files (x86)/Steam/'
    'steamapps/common/The Witcher 3')
CACHE_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.cache')
ITEM_BUNDLES = ('xml', 'dlc0', 'ep1', 'bob')
CACHE_VERSION = 1

# Chinese labels for categories that have no item_category_<name> string in the game.
# These are NOT game text; README says so.
FALLBACK_LABELS = {
    'misc': '其他', 'herb': '藥草', 'horse_saddle': '馬鞍', 'horse_blinder': '馬眼罩', 'horse_bag': '馬鞍袋',
    'steel_scabbards': '鋼劍劍鞘', 'silver_scabbards': '銀劍劍鞘', 'head': '頭部（外觀）', 'hair': '髮型（外觀）',
    'fist': '拳頭', 'work': '工作道具', 'work_secondary': '工作道具', 'secondary': '副武器',
    'monster_weapon': '怪物武器', 'decorations': '裝飾品', 'other': '其他', 'usable': '可使用道具',
    'cooking_recipe': '食譜', 'shield': '盾牌', 'bow': '弓', 'lute': '魯特琴',
}

# --category aliases
CATEGORY_ALIASES = {
    'crafting': ['crafting_ingredient'], 'alchemy': ['alchemy_ingredient'], 'junk': ['junk'],
    'food': ['edibles'], 'potion': ['potion'], 'oil': ['oil'], 'bomb': ['petard'],
    'mutagen': ['mutagen'], 'upgrade': ['upgrade'], 'trophy': ['trophy'],
    'diagram': ['crafting_schematic'], 'formula': ['alchemy_recipe'], 'book': ['book'],
    'quest': ['quest', 'key'], 'dye': ['dye'],
    'weapon': ['steelsword', 'silversword', 'crossbow', 'bolt', 'secondary'],
    'armor': ['armor', 'gloves', 'boots', 'pants'],
    'horse': ['horse_saddle', 'horse_blinder', 'horse_bag'],
}


def bundle_toc(path):
    with open(path, 'rb') as f:
        h = f.read(32)
        if h[:8] != b'POTATO70':
            raise ValueError(f'{path}: not a POTATO70 bundle')
        toc_size = struct.unpack_from('<I', h, 16)[0]
        t = f.read(toc_size)
    for k in range(toc_size // 304):
        e = t[304 * k:304 * (k + 1)]
        name = e[:256].split(b'\0')[0].decode('utf-8', 'replace')
        off, _z, size, zsize, _crc, comp = struct.unpack_from('<IIIIII', e, 272)
        yield name, off, size, zsize, comp


def bundle_files(path, want):
    with open(path, 'rb') as f:
        for name, off, size, zsize, comp in bundle_toc(path):
            if not want(name):
                continue
            f.seek(off)
            b = f.read(zsize)
            if comp == 1:
                b = zlib.decompress(b)
            elif comp != 0:
                raise ValueError(f'{name}: unsupported compression {comp}')
            if len(b) != size:
                raise ValueError(f'{name}: size mismatch')
            yield name, b


ITEM_RE = re.compile(r'<item\b([^>]*?)(/>|>(.*?)</item>)', re.S)
ATTR_RE = re.compile(r'(\w+)\s*=\s*"([^"]*)"')
TAGS_RE = re.compile(r'<tags>(.*?)</tags>', re.S)


def parse_item_xml(text):
    for m in ITEM_RE.finditer(text):
        attrs = dict(ATTR_RE.findall(m.group(1)))
        if 'name' not in attrs:
            continue
        body = m.group(3) or ''
        tm = TAGS_RE.search(body)
        tags = [t.strip() for t in tm.group(1).split(',') if t.strip()] if tm else []
        yield attrs, tags


def _build(game_dir):
    bdir = os.path.join(game_dir, 'content', 'content0', 'bundles')
    want = lambda n: re.search(r'gameplay\\items(_plus)?\\[^\\]+\.xml$', n) is not None
    base, plus = {}, {}
    for b in ITEM_BUNDLES:
        p = os.path.join(bdir, b + '.bundle')
        if not os.path.exists(p):
            continue
        for name, data in bundle_files(p, want):
            target = plus if '\\items_plus\\' in name else base
            text = data.decode('utf-8-sig', 'replace')
            for attrs, tags in parse_item_xml(text):
                rec = {'category': attrs.get('category', ''), 'key': attrs.get('localisation_key_name', '').strip(),
                       'tags': tags, 'src': name}
                old = target.get(attrs['name'])
                # first definition with a localisation key wins (extension files often redefine without one)
                if old is None or (not old['key'] and rec['key']):
                    target[attrs['name']] = rec
    zh = W3Strings.load(os.path.join(game_dir, 'content', 'content0', 'zh.w3strings'))
    by_hash = {h: i for h, i in zh.hashes}

    def text_for(key):
        i = by_hash.get(key_hash(key)) if key else None
        return zh.texts.get(i) if i is not None else None

    for table in (base, plus):
        for rec in table.values():
            rec['zh'] = text_for(rec['key'])
    cats = {r['category'] for t in (base, plus) for r in t.values()}
    labels = {}
    for c in cats:
        t = text_for('item_category_' + c)
        if t and len(t) <= 12:  # some keys hold a sentence instead of a label (horse_bag)
            labels[c] = (t, True)
        elif c in FALLBACK_LABELS:
            labels[c] = (FALLBACK_LABELS[c], False)
    return {'version': CACHE_VERSION, 'base': base, 'plus': plus, 'labels': labels,
            'zh_mtime': os.path.getmtime(os.path.join(game_dir, 'content', 'content0', 'zh.w3strings'))}


class ItemDB:
    def __init__(self, game_dir=None):
        game_dir = game_dir or os.environ.get('W3_GAME_DIR') or DEFAULT_GAME_DIR
        os.makedirs(CACHE_DIR, exist_ok=True)
        cache = os.path.join(CACHE_DIR, 'itemdb_zh.json')
        zh_path = os.path.join(game_dir, 'content', 'content0', 'zh.w3strings')
        db = None
        if os.path.exists(cache):
            try:
                db = json.load(open(cache, encoding='utf-8'))
                if db.get('version') != CACHE_VERSION or db.get('zh_mtime') != os.path.getmtime(zh_path):
                    db = None
            except (ValueError, OSError):
                db = None
        if db is None:
            db = _build(game_dir)
            with open(cache, 'w', encoding='utf-8') as f:
                json.dump(db, f, ensure_ascii=False)
        self.base, self.plus, self.labels = db['base'], db['plus'], db['labels']

    def lookup(self, name, ngplus=False):
        order = (self.plus, self.base) if ngplus else (self.base, self.plus)
        for t in order:
            r = t.get(name)
            if r and r.get('zh'):
                return r
        for t in order:
            if name in t:
                return t[name]
        return None

    def label(self, category):
        lab = self.labels.get(category)
        return lab[0] if lab else (category or '未分類')
