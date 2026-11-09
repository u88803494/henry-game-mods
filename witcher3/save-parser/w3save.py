#!/usr/bin/env python3
"""The Witcher 3 (.sav) read-only save parser -- step 1.

Only reads files. Never writes next to the save.

    python3 w3save.py <file.sav>            # summary of one save
    python3 w3save.py --all <gamesaves dir> # one line per save, sorted by save time
    python3 w3save.py --inventory <file.sav> [--category crafting] [--en] [--game-dir DIR]
                                                    # Geralt's inventory, official zh-TW names, by category
    python3 w3save.py --inventory-all <file.sav>    # same, including body/hair "items"
    python3 w3save.py --stash <file.sav> [--category armor]   # the stash (same output format)
    python3 w3save.py --alchemy <file.sav> [--en] [--game-dir DIR]
                                                    # known alchemy recipes: brewable / owned / missing ingredients
    python3 w3save.py --quests <file.sav> [--objectives] [--game-dir DIR]
                                                    # quest journal: status per quest, failed/open objectives
    python3 w3save.py --dump <file.sav> <out.bin>   # decompressed blob for research
                                                    # (write it outside the repo and gamesaves)
"""
import os, struct, sys, glob, collections

# ---------------------------------------------------------------- container
#
# .sav layout (verified on 219 saves, game v1.11 .. v5.01):
#   0x00  "SNFHFZLC"
#   0x08  u32 chunk_count
#   0x0c  u32 header_size  (always 0xC0C = 3084; table is zero padded)
#   0x10  chunk_count * { u32 compressed_size, u32 decompressed_size, u32 end_offset }
#         (end_offset = file offset where the chunk ends, 0 for the last chunk)
#   header_size..EOF: chunks back to back, each one raw LZ4 *block* (no frame).
#   Every chunk but the last decompresses to exactly 1 MiB.

HEADER_MAGIC = b'SNFHFZLC'


def lz4_block_decompress(src, out_size):
    """Plain LZ4 block format decoder (no frame header, no checksums)."""
    dst = bytearray()
    i, n = 0, len(src)
    while i < n:
        tok = src[i]; i += 1
        lit = tok >> 4
        if lit == 15:
            while True:
                b = src[i]; i += 1; lit += b
                if b != 255: break
        dst += src[i:i + lit]; i += lit
        if i >= n:
            break  # last sequence carries literals only
        off = src[i] | (src[i + 1] << 8); i += 2
        ml = tok & 15
        if ml == 15:
            while True:
                b = src[i]; i += 1; ml += b
                if b != 255: break
        ml += 4
        start = len(dst) - off
        if off <= 0 or start < 0:
            raise ValueError('bad LZ4 match offset')
        if off >= ml:
            dst += dst[start:start + ml]
        else:  # overlapping copy (run-length style)
            for k in range(ml):
                dst.append(dst[start + k])
    if len(dst) != out_size:
        raise ValueError(f'LZ4 chunk size mismatch: got {len(dst)}, table says {out_size}')
    return bytes(dst)


def read_chunk_table(raw):
    if raw[:8] != HEADER_MAGIC:
        raise ValueError(f'not a Witcher 3 save (magic {raw[:8]!r})')
    count, header_size = struct.unpack_from('<II', raw, 8)
    chunks = [struct.unpack_from('<III', raw, 16 + 12 * k) for k in range(count)]
    return header_size, chunks


def decompress(raw):
    header_size, chunks = read_chunk_table(raw)
    total = header_size + sum(c[0] for c in chunks)
    if total != len(raw):
        raise ValueError(f'chunk table covers {total} bytes, file is {len(raw)}')
    pos, out = header_size, bytearray()
    for comp, size, _end in chunks:
        out += lz4_block_decompress(raw[pos:pos + comp], size)
        pos += comp
    return header_size, bytes(out)


# ---------------------------------------------------------------- inner format
#
# Decompressed data ("blob"):
#   0x00 "SAV3", u32 saveVersion, u32 gameVersion, u32 (unknown, 0xA2..0xA4)
#   then the variable stream:
#     "BS" u16 name                              block start
#     "VL" u16 name, u16 type, value             variable
#     "OP" u16 name, u16 type, value             scripted property
#     "SS" u32 size, raw bytes                   opaque sub-stream (entity data etc.)
#   names/types are 1-based indices into the string table.
#   Tail (last 14 bytes): u32 string_table_ptr, u32 string_table_size?, u32 var_table_ptr, "SE"
#   All pointers are *file* offsets, i.e. blob offset + header_size (0xC0C).
#   string table: "NM" "MANU" u32 count, u32 0, count * (u8 len, bytes), u32 0, "ENOD",
#                 u32 ptr("NM"), u32 ptr(?)
#   variable table: "SC" u32 count, count * (u32 file_offset, u32 size)
#     -- every BS/VL/OP has an entry, children listed before their parent, so the
#        tree can be rebuilt from offset ranges without knowing every value type.


class Save:
    def __init__(self, path):
        self.path = path
        self.raw = open(path, 'rb').read()
        self.header_size, self.d = decompress(self.raw)
        d = self.d
        if d[:4] != b'SAV3':
            raise ValueError(f'unexpected inner magic {d[:4]!r}')
        self.save_version, self.game_version, self.unk_version = struct.unpack_from('<III', d, 4)
        if d[-2:] != b'SE':
            raise ValueError('missing SE footer')
        self.names_ptr, self.names_size, self.vars_ptr = struct.unpack_from('<III', d, len(d) - 14)
        self._read_names()
        self._read_var_table()
        self._build_tree()

    def off(self, file_ptr):
        return file_ptr - self.header_size

    def _read_names(self):
        d, p = self.d, self.off(self.names_ptr)
        if d[p:p + 4] != b'MANU':
            raise ValueError('string table not found')
        count = struct.unpack_from('<I', d, p + 4)[0]
        p += 12
        names = []
        for _ in range(count):
            n = d[p]
            raw = d[p + 1:p + 1 + n]
            try:
                names.append(raw.decode('utf-8'))
            except UnicodeDecodeError:  # a few names carry a cp1252/latin-1 byte (e.g. 0xA0 nbsp)
                names.append(raw.decode('latin-1'))
            p += 1 + n
        self.names = names

    def name(self, idx):
        return self.names[idx - 1] if 0 < idx <= len(self.names) else f'#{idx}'

    def _read_var_table(self):
        d, p = self.d, self.off(self.vars_ptr)
        count = struct.unpack_from('<I', d, p)[0]
        self.var_entries = [struct.unpack_from('<II', d, p + 4 + 8 * k) for k in range(count)]

    def _build_tree(self):
        d = self.d
        nodes = []
        for fo, size in self.var_entries:
            o = self.off(fo)
            tag = d[o:o + 2]
            if tag == b'BS':
                nodes.append(Node('BS', self.name(struct.unpack_from('<H', d, o + 2)[0]), '', o, size, 4))
            elif tag in (b'VL', b'OP'):
                nm, ty = struct.unpack_from('<HH', d, o + 2)
                nodes.append(Node(tag.decode(), self.name(nm), self.name(ty), o, size, 6))
            # anything else: entries pointing inside script-serialized objects; skipped for now
        nodes.sort(key=lambda n: (n.off, -n.size))
        root = Node('BS', '<root>', '', 0, len(d), 0)
        stack = [root]
        for n in nodes:
            while stack[-1] is not root and n.off >= stack[-1].off + stack[-1].size:
                stack.pop()
            stack[-1].children.append(n)
            if n.kind == 'BS':
                stack.append(n)
        self.root = root

    # ---- value decoding for the simple types
    def value(self, node):
        d, o = self.d, node.off + node.hdr
        t = node.type
        try:
            if t == 'Uint8': return d[o]
            if t == 'Uint16': return struct.unpack_from('<H', d, o)[0]
            if t == 'Uint32': return struct.unpack_from('<I', d, o)[0]
            if t == 'Int32': return struct.unpack_from('<i', d, o)[0]
            if t == 'Uint64': return struct.unpack_from('<Q', d, o)[0]
            if t == 'Float': return struct.unpack_from('<f', d, o)[0]
            if t == 'Double': return struct.unpack_from('<d', d, o)[0]
            if t == 'Bool': return bool(d[o])
            if t == 'CName': return self.name(struct.unpack_from('<H', d, o)[0])
            if t == 'String': return read_string(d, o)
        except (struct.error, IndexError):
            return None
        return d[o:node.off + node.size]

    def find(self, *path):
        """First node matching a path of names from the root, e.g. find('saveInfo','time')."""
        cur = self.root
        for p in path:
            nxt = [c for c in cur.children if c.name == p]
            if not nxt:
                return None
            cur = nxt[0]
        return cur


class Node:
    __slots__ = ('kind', 'name', 'type', 'off', 'size', 'hdr', 'children')

    def __init__(self, kind, name, type_, off, size, hdr):
        self.kind, self.name, self.type, self.off, self.size, self.hdr = kind, name, type_, off, size, hdr
        self.children = []


def read_string(d, o):
    """RED string: u8 b; length = b & 0x3F (+ more bytes when 0x40 set); 0x80 = 8-bit chars, else UTF-16."""
    b = d[o]; o += 1
    n = b & 0x3F
    if b & 0x40:
        n |= d[o] << 6; o += 1
    if b & 0x80:
        return d[o:o + n].decode('latin1')
    return d[o:o + 2 * n].decode('utf-16-le', 'replace')


def decode_datetime(v):
    """RED CDateTime packed into a u64 (layout derived from saves vs. their file mtimes).
    hi u32: year<<20 | month0<<15 | day0<<10 ; lo u32: hour<<22 | min<<16 | sec<<10 | ms"""
    hi, lo = v >> 32, v & 0xFFFFFFFF
    year = hi >> 20; month = ((hi >> 15) & 0x1F) + 1; day = ((hi >> 10) & 0x1F) + 1
    h = lo >> 22; mi = (lo >> 16) & 0x3F; s = (lo >> 10) & 0x3F
    return f'{year:04d}-{month:02d}-{day:02d} {h:02d}:{mi:02d}:{s:02d}'


# ---------------------------------------------------------------- inventory
#
# Entity data lives in opaque "SS" sub-streams (universe/world/layerStorage/entityData),
# which the variable table does not index. An inventory component is serialized as
#   u16 name("CInventoryComponent"), u16 next_unique_id, u16 item_count, item_count * item
# item (verified on save versions 57, 64, 67):
#   u16 itemName           CName index, e.g. "Dwimeryte ingot"
#   u16 ?                  differs per item, meaning unknown
#   u8  flags              0x20 => an extra CName (equip category) follows the ability list
#   u8  flags2             bit 0x20 => quantity is u32 (seen on Crowns > 65535); other bits unknown
#   u8[7] ?                mostly zero; byte[0] == 1 in v63+ saves (dye fields present?)
#   [v63+] u16 dye, u16 dye_tag    "Dye Default"/"dye_default"
#   u16|u32 quantity       width given by flags2
#   f32 durability         -1 for items without durability
#   u8  n_tags, n_tags * (u16 name, u32 value, u8 kind)   e.g. NGPItemAdjusted, ammo_current
#   u16 unique_id
#   u8  n_slots, n_slots * (u16 name, u16 ?, u16 ?, u8 n, n * u16 ability)   runes/glyphs
#   u8  n_abilities, n_abilities * u16
#   [flags & 0x20] u16 category CName (armor, steelsword, crossbow, ...)
#   [v67] u16 appearance   0, or the CName of the look picked with Reforge (e.g. "Lynx Armor 4")
# The dye/trailing fields are detected by trial (all four layouts are tried) and the
# layout that parses cleanly is used, so in-between versions (v63) need no special case.

class Item:
    __slots__ = ('name', 'qty', 'durability', 'flags', 'uid', 'tags', 'slots', 'abilities', 'category', 'dye', 'enchant',
                 'appearance')


def _parse_item(sv, p, has_dye, has_trailing):
    d, N = sv.d, sv.name
    it = Item()
    name = struct.unpack_from('<H', d, p)[0]
    if not 0 < name <= len(sv.names):
        raise ValueError('bad name')
    it.name = N(name)
    it.flags = d[p + 4]
    flags2 = d[p + 5]
    p += 13
    it.dye = None
    it.enchant = None
    if has_dye:
        # Enchanted gear (runewright) stores the runeword/glyphword and its "_Stats"
        # ability before the dye, e.g. "Glyphword 7", "Glyphword 7 _Stats".
        first = struct.unpack_from('<H', d, p)[0]
        if 0 < first <= len(sv.names) and N(first).startswith(('Runeword', 'Glyphword')):
            it.enchant = N(first); p += 4
        it.dye = N(struct.unpack_from('<H', d, p)[0]); p += 4
        if not it.dye.lower().startswith('dye'):
            raise ValueError('bad dye')
    qfmt = '<If' if flags2 & 0x20 else '<Hf'
    it.qty, it.durability = struct.unpack_from(qfmt, d, p); p += struct.calcsize(qfmt)
    if not (it.durability == -1.0 or 0.0 <= it.durability <= 1000.0):
        raise ValueError('bad durability')
    n = d[p]; p += 1
    if n > 32: raise ValueError('too many tags')
    it.tags = []
    for _ in range(n):
        t, v, _k = struct.unpack_from('<HIB', d, p); p += 7
        it.tags.append((N(t), v))
    it.uid = struct.unpack_from('<H', d, p)[0]; p += 2
    n = d[p]; p += 1
    if n > 3: raise ValueError('too many slots')
    it.slots = []
    for _ in range(n):
        sn, _a, _b, k = struct.unpack_from('<HHHB', d, p); p += 7 + 2 * k
        it.slots.append(N(sn))
    n = d[p]; p += 1
    it.abilities = [N(struct.unpack_from('<H', d, p + 2 * k)[0]) for k in range(n)]; p += 2 * n
    it.category = None
    if it.flags & 0x20:
        it.category = N(struct.unpack_from('<H', d, p)[0]); p += 2
    if it.enchant:
        # Enchanted gear: u8 n, n * u16 enchantment abilities, before the appearance.
        n = d[p]; p += 1
        if n > 8: raise ValueError('too many enchant abilities')
        p += 2 * n
    it.appearance = None
    if has_trailing:
        look = struct.unpack_from('<H', d, p)[0]; p += 2
        if look:
            if not look <= len(sv.names): raise ValueError('bad appearance')
            it.appearance = N(look)
    return it, p


def parse_inventory_at(sv, off):
    """off = position of the CInventoryComponent name index. Returns list of Items or None."""
    next_uid, count = struct.unpack_from('<HH', sv.d, off + 2)
    if count == 0:
        return []
    for has_dye in (True, False):
        for has_trailing in (True, False):
            p, items = off + 6, []
            try:
                for _ in range(count):
                    it, p = _parse_item(sv, p, has_dye, has_trailing)
                    if it.uid > next_uid: raise ValueError('uid beyond counter')
                    items.append(it)
            except (ValueError, struct.error, IndexError):
                continue
            return items
    return None


def find_inventories(sv):
    """All parseable inventory components: list of (offset, items)."""
    try:
        idx = sv.names.index('CInventoryComponent') + 1
    except ValueError:
        return []
    pat = struct.pack('<H', idx)
    out, start = [], 0
    while True:
        o = sv.d.find(pat, start)
        if o < 0: break
        start = o + 1
        items = parse_inventory_at(sv, o)
        if items:
            out.append((o, items))
    return out


def player_inventory(sv):
    """Geralt's inventory: the one holding 'Geralt fists' (largest if several)."""
    cands = [(o, it) for o, it in find_inventories(sv) if any(i.name == 'Geralt fists' for i in it)]
    if not cands:
        return None, None
    return max(cands, key=lambda c: len(c[1]))


def stash_inventory(sv):
    """The stash: no NPC fists, and the most gear (items with durability). No name marker in the save."""
    cands = [(o, it) for o, it in find_inventories(sv)
             if not any(i.name.startswith('fists') or i.name == 'Geralt fists' for i in it)]
    if not cands:
        return None, None
    return max(cands, key=lambda c: sum(i.durability != -1.0 for i in c[1]))


# ---------------------------------------------------------------- level
def player_level(sv):
    """Value of 'level' (Int32) inside the scripted levelManager property (PORP block)."""
    d = sv.d
    try:
        lm = sv.names.index('levelManager') + 1
        lv = sv.names.index('level') + 1
        i32 = sv.names.index('Int32') + 1
    except ValueError:
        return None
    pos = 0
    while True:
        o = d.find(b'PORP', pos)
        if o < 0: return None
        pos = o + 4
        nm, _ty, size = struct.unpack_from('<HHI', d, o + 4)
        if nm != lm: continue
        body = d[o + 12:o + 12 + size]
        k = body.find(struct.pack('<HHI', lv, i32, 8))
        if k >= 0:
            return struct.unpack_from('<i', body, k + 8)[0]


# ---------------------------------------------------------------- summary
def summarize(sv, with_inventory=True):
    info = collections.OrderedDict()
    info['file'] = os.path.basename(sv.path)
    info['saveVersion'] = sv.save_version
    info['gameVersion'] = sv.game_version
    si = sv.find('saveInfo')
    if si:
        times = [c for c in si.children if c.name == 'time']
        if times:
            info['savedAt'] = decode_datetime(sv.value(times[-1]))
            info['firstSaveAt'] = decode_datetime(sv.value(times[0]))
        pid = sv.find('saveInfo', 'playthroughId')
        if pid: info['playthroughId'] = sv.value(pid)
    b = sv.find('InitialBuildIDBlock', 'InitialBuildID')
    if b: info['initialBuild'] = sv.value(b).strip()
    w = sv.find('worldInfo', 'world')
    if w: info['world'] = sv.value(w)
    ng = sv.find('NewGamePlus', 'active')
    if ng: info['newGamePlus'] = sv.value(ng)
    gt = sv.find('gameProp', 'GameTime')
    if gt: info['gameProp.GameTime'] = fmt_seconds(sv.value(gt))
    lvl = player_level(sv)
    if lvl is not None: info['level'] = lvl
    if with_inventory:
        _o, inv = player_inventory(sv)
        if inv is not None:
            info['inventoryItems'] = len(inv)
            info['crowns'] = sum(i.qty for i in inv if i.name == 'Crowns')
    return info


def fmt_seconds(seconds):
    if seconds is None: return None
    s = int(seconds)
    return f'{s // 3600}h{s % 3600 // 60:02d}m'


HIDDEN_BODY = ('Body ', 'head_', 'Preview Hair', 'Geralt fists')
# not shown in the game's inventory screen (scabbards, hair/head appearance items)
HIDDEN_CATEGORIES = {'steel_scabbards', 'silver_scabbards', 'hair', 'head'}


def print_inventory(sv, show_all=False, category=None, english=False, game_dir=None, stash=False):
    """Geralt's inventory (or the stash) grouped by category, with official Traditional Chinese names."""
    from itemdb import ItemDB, CATEGORY_ALIASES
    off, inv = stash_inventory(sv) if stash else player_inventory(sv)
    who = '倉庫' if stash else 'Geralt 的背包'
    if inv is None:
        print(f'找不到{who}（這個存檔可能是 Ciri 段落，或格式未知）'); return
    db = ItemDB(game_dir)
    ng = bool(sv.find('NewGamePlus', 'active') and sv.value(sv.find('NewGamePlus', 'active')))
    want = None
    if category:
        want = set(CATEGORY_ALIASES.get(category, [category]))
    groups, unresolved, merged = {}, [], {}
    for it in inv:
        rec = db.lookup(it.name, ngplus=ng)
        cat = rec['category'] if rec else ''
        if not show_all and (it.name.startswith(HIDDEN_BODY) or cat in HIDDEN_CATEGORIES):
            continue
        if want is not None and cat not in want:
            continue
        zh = rec.get('zh') if rec else None
        if zh is None:
            unresolved.append(it.name)
        # stackable items (stack limit 100) are stored as several entries: merge them
        mkey = (it.name, tuple(it.slots)) if not it.slots and it.durability == -1.0 else id(it)
        if mkey in merged:
            merged[mkey][2] += it.qty; merged[mkey][3] += 1
            continue
        row = [zh, it, it.qty, 1]
        merged[mkey] = row
        groups.setdefault(cat, []).append(row)
    total = sum(len(r) for r in groups.values())
    print(f'# {who}：{total} 種（存檔內共 {len(inv)} 筆）')
    for cat in sorted(groups, key=lambda c: (-len(groups[c]), c)):
        rows = groups[cat]
        print(f'\n## {db.label(cat)}  [{cat or "?"}]  {len(rows)} 種')
        for zh, it, qty, stacks in sorted(rows, key=lambda r: (r[0] is None, -r[2], r[0] or r[1].name)):
            name = zh if zh is not None else f'【未解析】{it.name}'
            extra = f'  ({it.name})' if english and zh is not None else ''
            if stacks > 1:
                extra += f'  ×{stacks} 疊'
            if it.slots:
                slots = [(db.lookup(s, ng) or {}).get('zh') or f'【未解析】{s}' for s in it.slots]
                extra += '  [' + '、'.join(slots) + ']'
            print(f'{qty:>6}  {name}{extra}')
    if unresolved:
        print(f'\n# 未解析 {len(unresolved)} 項（顯示內部名稱）：' + ', '.join(sorted(set(unresolved))))


def main(argv):
    if len(argv) >= 2 and argv[0] == '--all':
        rows = []
        for f in sorted(glob.glob(os.path.join(argv[1], '*.sav'))):
            try:
                info = summarize(Save(f))
            except Exception as e:  # keep going on one bad file
                info = {'file': os.path.basename(f), 'error': f'{type(e).__name__}: {e}'}
            rows.append(info)
        rows.sort(key=lambda r: r.get('savedAt', ''))
        cols = ('savedAt', 'file', 'saveVersion', 'level', 'crowns', 'inventoryItems', 'newGamePlus', 'world', 'error')
        print('\t'.join(cols))
        for r in rows:
            w = r.get('world', '')
            if w: r['world'] = os.path.basename(w).replace('.w2w', '')
            print('\t'.join(str(r.get(k, '')) for k in cols))
        return
    if len(argv) == 3 and argv[0] == '--dump':
        _, blob = decompress(open(argv[1], 'rb').read())
        open(argv[2], 'wb').write(blob)
        return
    if argv and argv[0] == '--alchemy':
        args = list(argv[1:])
        game_dir = None
        if '--game-dir' in args:
            k = args.index('--game-dir'); game_dir = args[k + 1]; del args[k:k + 2]
        english = '--en' in args
        args = [a for a in args if a != '--en']
        if len(args) != 1:
            print(__doc__); sys.exit(1)
        from alchemy import print_alchemy
        print_alchemy(Save(args[0]), game_dir=game_dir, english=english)
        return
    if argv and argv[0] == '--quests':
        args = list(argv[1:])
        game_dir = None
        if '--game-dir' in args:
            k = args.index('--game-dir'); game_dir = args[k + 1]; del args[k:k + 2]
        objectives = '--objectives' in args
        args = [a for a in args if a != '--objectives']
        if len(args) != 1:
            print(__doc__); sys.exit(1)
        from journal import print_quests
        print_quests(Save(args[0]), objectives=objectives, game_dir=game_dir)
        return
    if argv and argv[0] in ('--inventory', '--inventory-all', '--stash'):
        args = list(argv[1:])
        opts = {}
        for flag in ('--category', '--game-dir'):
            if flag in args:
                k = args.index(flag); opts[flag] = args[k + 1]; del args[k:k + 2]
        english = '--en' in args
        args = [a for a in args if a != '--en']
        if len(args) != 1:
            print(__doc__); sys.exit(1)
        print_inventory(Save(args[0]), show_all=argv[0] == '--inventory-all', category=opts.get('--category'),
                        english=english, game_dir=opts.get('--game-dir'), stash=argv[0] == '--stash')
        return
    if len(argv) != 1:
        print(__doc__); sys.exit(1)
    for k, v in summarize(Save(argv[0])).items():
        print(f'{k:18} {v}')


if __name__ == '__main__':
    main(sys.argv[1:])
