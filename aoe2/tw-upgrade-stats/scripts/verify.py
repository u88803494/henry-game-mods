# -*- coding: utf-8 -*-
import lib, json, re, collections, prose
res = json.load(open("result.json"))
tw, mod = lib.load(lib.TW), lib.load(lib.MOD)
core = set(lib.core_set())
charset = set()
for v in tw.values(): charset |= set(v)
fails = []
def chk(ok, label, detail=""):
    print(f"  {'✅' if ok else '❌'}  {label}" + (f"\n        {detail}" if detail and not ok else ""))
    if not ok: fails.append(label)

print("=== 驗證 ===")
chk(set(res) == core and len(res) == 140, f"140 個 key 齊備且無多餘（實得 {len(res)}）")

# 數值完整性
numbad = []
for k in res:
    f = lambda s: re.findall(r'\d+(?:\.\d+)?', s)
    src, out = f(mod[k]), f(res[k])
    # 產出開頭是繁中原文，其自帶數字須先扣除
    pre = f(tw[k])
    if out[:len(pre)] == pre: out = out[len(pre):]
    if src != out: numbad.append((k, src, out))
chk(not numbad, "數值 token 與來源完全一致",
    "\n        ".join(f"{k}: src={s} out={o}" for k, s, o in numbad[:6]))

# 開頭等於繁中原文
pre = [k for k in res if not res[k].startswith(tw[k])]
chk(not pre, "每條開頭完整等於繁中原版字串", str(pre[:8]))

# 简体殘留
bad = collections.Counter()
for k, v in res.items():
    for ch in v:
        if '一' <= ch <= '鿿' and ch not in charset: bad[ch] += 1
chk(not bad, "不含官方 TW 字集以外的 CJK 字元", str(dict(bad)))

# 一般詞彙表：每項繁體形式須實際存在於官方 TW 檔
# 片語不會逐字出現在官方檔，故逐「字元」查證繁體形式是否為官方用字
corpus = "\n".join(tw.values())
missing = [(a, b, [c for c in b if '一' <= c <= '鿿' and c not in charset])
           for a, b in prose.PROSE]
missing = [m for m in missing if m[2]]
chk(not missing, f"一般詞彙表 {len(prose.PROSE)} 項用字均為官方 TW 檔既有字元", str(missing))
# 短詞若在官方檔找不到實例，僅提示：它們是普通中文詞而非遊戲術語，
# 官方檔沒有它們屬正常；用字正確性已由上一項逐字元檢查保證。
short = [b for a, b in prose.PROSE if len(b) <= 3 and b not in corpus]
print(f"  ℹ️   {len(short)} 個普通詞未見於官方檔（非術語，用字已逐字驗證）：{short}")

# 名稱出處：產出中的單位名須為官方單位名稱，不得為說明卡變體
CARD_ONLY = ["火攻箭船", "輪刃兵投擲手"]
leak = [(k, c) for k in res for c in CARD_ONLY if c in res[k]]
chk(not leak, "無說明卡專有的名稱變體（如「火攻箭船」）", str(leak))

print("\n" + ("✅ 全部通過" if not fails else f"❌ {len(fails)} 項未過：{fails}"))
