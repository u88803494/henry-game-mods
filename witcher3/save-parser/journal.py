#!/usr/bin/env python3
"""Quest journal of a save: every quest the journal knows, its status and its objectives, with official zh names.

Save side (verified by bytes on v5.01 / saveVersion 67):
  BS CJournalManager > BS JActiveEntries > VL Size, then one BS SJournalEntryStatus per entry:
      BS path   { VL guid [CGUID]  VL resource [String]  VL flags [Uint8] } * n   (root -> entry)
      VL status [EJournalStatus]   u16 CName: JS_Inactive / JS_Active / JS_Success / JS_Failed
      VL JEntryUnread [Bool]
  The path starts at a group resource (e.g. gameplay\\journal\\questact2.journal), then the quest resource
  (gameplay\\journal\\quests\\...\\q303treasure.journal), then phase and objective GUIDs with an empty
  resource. The last guid is the entry the status belongs to. JS_Inactive = known to the game but not
  shown to the player yet; those are left out so nothing unseen is printed.

Game side (read-only): every *.journal in content0/bundles/{startup,dlc0,ep1,bob}.bundle is a CR2W file
  (version 164): header "CR2W", 10 tables at 0x28 of {u32 offset, u32 count, u32 crc}: [0] string blob,
  [1] names {u32 string offset, u32 hash}, [4] exports {u16 class, u16 flags, u32 parent, u32 size,
  u32 offset, u32 template, u32 crc}. Export data = u8 0, then properties {u16 name, u16 type, u32 size
  (counts itself), value} until name 0. Used classes and properties:
      CJournalQuest           guid, parentGuid, baseName, title [LocalizedString u32 = zh.w3strings id],
                              type [eQuestType; missing = Story], world [Uint32]
      CJournalQuestPhase      guid, parentGuid
      CJournalQuestObjective  guid, parentGuid, title
  The parsed definitions are cached as JSON in .cache/ (gitignored); delete it to rebuild.

Labels are the game's own keys (journalQuestMenu.ws): type -> panel_journal_queststatus_story/_side,
panel_journal_legend_monsterhunt/_treasurehunt; status -> panel_journal_legend_succed/_failed; world ->
panel_journal_filters_area_* (GetAreaName). "進行中" and "昆特" are not game keys (see README).

    python3 journal.py <file.sav> [--objectives]
"""
import json, os, struct, sys

from itemdb import bundle_files, CACHE_DIR, DEFAULT_GAME_DIR
from w3strings import W3Strings, key_hash

JOURNAL_BUNDLES = ('startup', 'dlc0', 'ep1', 'bob')
CACHE_VERSION = 1

TYPE_KEYS = {'Story': 'panel_journal_queststatus_story', 'Chapter': 'panel_journal_queststatus_story',
             'Side': 'panel_journal_queststatus_side', 'MonsterHunt': 'panel_journal_legend_monsterhunt',
             'TreasureHunt': 'panel_journal_legend_treasurehunt'}
TYPE_ORDER = ['Story', 'Side', 'MonsterHunt', 'TreasureHunt']
STATUS_KEYS = {'JS_Success': 'panel_journal_legend_succed', 'JS_Failed': 'panel_journal_legend_failed'}
STATUS_FALLBACK = {'JS_Active': '進行中'}
# world (Uint32 EAreaName) -> area key, as GetAreaName() maps it; 10 is a test level, 0 = several places
WORLD_KEYS = {1: 'no_mans_land', 2: 'skellige', 3: 'kaer_morhen', 4: 'prolgue_village', 5: 'wyzima',
              6: 'island_of_myst', 7: 'spiral', 8: 'prolgue_village', 9: 'velen', 11: 'bob'}
GWENT_LABEL = '昆特'  # side quests whose journal file is named cg*.journal (card game)


def _read_string(b, o):
    n = b[o]; o += 1
    ln = n & 0x3F
    if n & 0x40:
        ln |= b[o] << 6; o += 1
    if n & 0x80:
        return b[o:o + ln].decode('latin-1')
    return b[o:o + 2 * ln].decode('utf-16-le')


def parse_cr2w(b):
    """[(class, {prop: value})] for every export; only the scalar types the journal needs are decoded."""
    if b[:4] != b'CR2W':
        raise ValueError('not a CR2W file')
    tables = [struct.unpack_from('<III', b, 0x28 + 12 * i) for i in range(10)]
    so, no, nc, eo, ec = tables[0][0], tables[1][0], tables[1][1], tables[4][0], tables[4][1]

    def cstr(o):
        return b[so + o:b.index(b'\0', so + o)].decode('utf-8', 'replace')
    names = [cstr(struct.unpack_from('<I', b, no + 8 * i)[0]) for i in range(nc)]
    out = []
    for i in range(ec):
        cls, _fl, _par, size, off, _tpl, _crc = struct.unpack_from('<HHIIIII', b, eo + 24 * i)
        props, o, end = {}, off + 1, off + size
        while o + 8 <= end:
            nm, ty, sz = struct.unpack_from('<HHI', b, o)
            if nm == 0:
                break
            v, t = b[o + 8:o + 4 + sz], names[ty]
            if t == 'CGUID': v = v.hex()
            elif t == 'LocalizedString': v = struct.unpack_from('<I', v)[0]
            elif t == 'String': v = _read_string(b, o + 8)
            elif t in ('Uint32', 'Int32'): v = struct.unpack_from('<I', v)[0]
            elif t == 'CName' or (t.startswith('eQuest') and len(v) == 2): v = names[struct.unpack_from('<H', v)[0]]
            props[names[nm]] = v
            o += 4 + sz
        out.append((names[cls], props))
    return out


def _build(game_dir):
    zh = W3Strings.load(os.path.join(game_dir, 'content', 'content0', 'zh.w3strings'))
    by_hash = {h: i for h, i in zh.hashes}
    loc = lambda key: zh.texts.get(by_hash.get(key_hash(key)))
    entries = {}
    bdir = os.path.join(game_dir, 'content', 'content0', 'bundles')
    for bname in JOURNAL_BUNDLES:
        path = os.path.join(bdir, bname + '.bundle')
        if not os.path.exists(path):
            continue
        for res, data in bundle_files(path, lambda n: n.endswith('.journal') and '\\quests\\' in n):
            for k, (cls, p) in enumerate(parse_cr2w(data)):
                kind = {'CJournalQuest': 'quest', 'CJournalQuestPhase': 'phase',
                        'CJournalQuestObjective': 'objective'}.get(cls)
                if not kind or 'guid' not in p:
                    continue
                entries[p['guid']] = {
                    'kind': kind, 'parent': p.get('parentGuid'), 'order': k, 'resource': res,
                    'base': p.get('baseName', ''), 'title': zh.texts.get(p['title']) if 'title' in p else None,
                    'type': p.get('type', 'Story'), 'world': p.get('world', 0)}
    labels = {k: loc(v) for k, v in {**TYPE_KEYS, **STATUS_KEYS}.items()}
    labels.update({f'world{w}': loc('panel_journal_filters_area_' + a) for w, a in WORLD_KEYS.items()})
    labels['world0'] = loc('panel_journal_filters_area_any')
    return {'version': CACHE_VERSION, 'entries': entries, 'labels': labels,
            'zh_mtime': os.path.getmtime(os.path.join(game_dir, 'content', 'content0', 'zh.w3strings'))}


class JournalDB:
    def __init__(self, game_dir=None):
        game_dir = game_dir or os.environ.get('W3_GAME_DIR') or DEFAULT_GAME_DIR
        os.makedirs(CACHE_DIR, exist_ok=True)
        cache = os.path.join(CACHE_DIR, 'journal_zh.json')
        zh_path = os.path.join(game_dir, 'content', 'content0', 'zh.w3strings')
        db = None
        if os.path.exists(cache):
            try:
                db = json.load(open(cache, encoding='utf-8'))
                # Game not installed: trust the cache rather than fail.
                stale = os.path.exists(zh_path) and db.get('zh_mtime') != os.path.getmtime(zh_path)
                if db.get('version') != CACHE_VERSION or stale:
                    db = None
            except (ValueError, OSError):
                db = None
        if db is None:
            db = _build(game_dir)
            with open(cache, 'w', encoding='utf-8') as f:
                json.dump(db, f, ensure_ascii=False)
        self.entries, self.labels = db['entries'], db['labels']

    def quest_of(self, guid):
        """Walk parents up to the quest an entry belongs to."""
        seen = 0
        while guid in self.entries and seen < 8:
            e = self.entries[guid]
            if e['kind'] == 'quest':
                return guid
            guid, seen = e['parent'], seen + 1
        return None

    def type_label(self, q):
        e = self.entries[q]
        if e['type'] == 'Side' and e['resource'].rsplit('\\', 1)[-1].startswith('cg'):
            return GWENT_LABEL
        return self.labels.get(e['type']) or e['type']

    def status_label(self, status):
        return self.labels.get(status) or STATUS_FALLBACK.get(status, status)

    def world_label(self, q):
        return self.labels.get(f"world{self.entries[q]['world']}") or ''


def journal_statuses(sv):
    """{guid: status} for every journal entry the save holds (last guid of each path)."""
    jm = sv.find('CJournalManager')
    out = {}
    if jm is None:
        return out
    for block in jm.children:
        for e in block.children:
            if e.name != 'SJournalEntryStatus':
                continue
            guid = status = None
            for c in e.children:
                if c.name == 'path':
                    for x in c.children:
                        if x.name == 'guid':
                            guid = sv.value(x).hex()
                elif c.name == 'status':
                    status = sv.name(struct.unpack_from('<H', sv.value(c))[0])
            if guid:
                out[guid] = status
    return out


def read_quests(sv, db):
    """[{guid, title, type, world, status, objectives: [(title, status)]}], quests the player has seen."""
    st = journal_statuses(sv)
    quests = {}
    for guid, status in st.items():
        e = db.entries.get(guid)
        if e and e['kind'] == 'quest' and status != 'JS_Inactive':
            quests[guid] = {'guid': guid, 'title': e['title'] or e['base'], 'base': e['base'],
                            'type': db.type_label(guid), 'world': db.world_label(guid), 'status': status,
                            'objectives': []}
    for guid, status in st.items():
        e = db.entries.get(guid)
        if not e or e['kind'] != 'objective' or status == 'JS_Inactive' or not e['title']:
            continue
        q = db.quest_of(guid)
        if q in quests:
            quests[q]['objectives'].append((e['order'], e['title'], status))
    for q in quests.values():
        q['objectives'] = [(t, s) for _, t, s in sorted(q['objectives'])]
    return list(quests.values())


def print_quests(sv, objectives=False, game_dir=None):
    db = JournalDB(game_dir)
    quests = read_quests(sv, db)
    print(f'# {os.path.basename(sv.path)}：任務 {len(quests)} 個')
    order = [db.labels.get(t) for t in TYPE_ORDER]
    groups = {}
    for q in quests:
        groups.setdefault(q['type'], []).append(q)
    rank = {'JS_Active': 0, 'JS_Failed': 1, 'JS_Success': 2}
    for label in order + [GWENT_LABEL] + sorted(set(groups) - set(order) - {GWENT_LABEL}):
        if label not in groups:
            continue
        print(f'\n## {label}（{len(groups[label])}）')
        for q in sorted(groups[label], key=lambda q: (rank.get(q['status'], 3), q['title'])):
            where = f"  （{q['world']}）" if q['world'] else ''
            print(f"  [{db.status_label(q['status'])}] {q['title']}{where}")
            for t, s in q['objectives']:
                if objectives or s == 'JS_Failed' or (q['status'] == 'JS_Active' and s == 'JS_Active'):
                    print(f'      - [{db.status_label(s)}] {t}')


if __name__ == '__main__':
    from w3save import Save
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if len(args) != 1:
        sys.exit(__doc__)
    print_quests(Save(args[0]), objectives='--objectives' in sys.argv)
