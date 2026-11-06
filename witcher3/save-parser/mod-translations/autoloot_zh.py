#!/usr/bin/env python3
"""Traditional Chinese (Taiwan) strings for the mod "AutoLoot Advanced Settings" (modAutoLootASremaster).

Base: the mod's own cn.w3strings (Simplified) converted to Traditional with Taiwan wording; game
terminology taken from the game's content0/zh.w3strings (藍圖, 符記, 符文石, 突變誘發物, 錢幣, 奧倫幣,
戰掠品, 走私品, 白鴉葡萄園, 一般/大師/魔法/遺物/狩魔獵人, 篩選, 彈出視窗, 行動資訊, 獲得 ...).
Where the cn text dropped markup or got the meaning wrong, the English text was translated instead
(listed in FROM_EN).

    python3 autoloot_zh.py <mod content dir>          # dry run: shows diff summary, writes nothing
    python3 autoloot_zh.py <mod content dir> --write  # backs up zh.w3strings -> zh.w3strings.bak-english, writes new zh
"""
import os, re, shutil, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from w3strings import W3Strings, LANG_KEYS  # noqa: E402

BASE_ID = 2117400000
O = '<font color="#FF8F00">*</font>'

ZH = {
    0: '自動拾取進階設定',
    1: '設定',
    2: '設定預設集',
    3: '預設',
    4: '啟用自動拾取模組',
    5: '增加傑洛特的負重能力',
    6: '防止意外偷竊',
    7: '關閉偷竊機制',
    8: '擊殺敵人時自動拾取',
    9: '自動拾取了任務/受保護的容器時發出警告',
    10: '強制自動拾取任務容器',
    11: '重設所有設定 (關閉選單/讀取存檔後生效)',
    12: '全域篩選',
    13: '全域篩選預設集',
    14: '排除狩魔獵人藍圖 (尋寶任務)',
    15: '<font size="22">排除特殊容器<font size="18"> (強盜營地/寶藏/走私品/戰掠品)</font>',
    16: '排除戰利品',
    17: '排除白鴉葡萄園的藥草',
    18: '排除蜂窩',
    19: '排除掉落的物品',
    20: '騎馬時不拾取',
    21: '摧毀白色品質的武器 + 護甲 (<font color="#BC1515">實驗性功能!</font>)',
    22: '<font color="#7F7F7F">關閉</font>',
    23: '開啟 (十字弓除外)',
    24: '開啟',
    25: '容器篩選',
    26: '容器篩選預設集',
    27: '僅限屍體',
    28: '僅限單一物品',
    29: '屍體篩選 (檢查"容器"是否為屍體)',
    30: '掉落物品篩選',
    31: '數量篩選 (檢查容器內的物品數)',
    32: '物品數量 (比較門檻)',
    33: '數量比較模式',
    34: '小於或等於 (&lt;= 門檻)',
    35: '等於 (= 門檻)',
    36: '大於或等於 (&gt;= 門檻)',
    37: '互動鍵拾取<br/><font color="#7F7F7F"><font size="18">(拾取所有東西)</font>',
    38: '互動鍵預設集',
    39: "互動鍵 ('E') 的行為",
    40: '<font size="22"><font color="#7F7F7F">原版彈出視窗 (停用下方選項)</font>',
    41: '<font size="22">僅獨特容器顯示原版彈出視窗</font>',
    42: '<font size="22">自動拾取容器</font>',
    43: '拾取一個容器時搜尋其他容器的距離',
    44: '拾取一株藥草時搜尋其他藥草的距離',
    45: '物品篩選',
    46: '物品篩選預設集',
    47: '全選',
    48: '略過白色品質物品',
    49: '<font color="#FF8F00">使用篩選</font> <font size="21">(關閉時拾取所有東西)</font>',
    50: '藥草篩選',
    51: '護甲篩選',
    52: '選擇品質',
    53: '物品欄中的最大持有數量 (0 = 停用)',
    54: '= 一般 (白色)',
    55: '= 大師 (藍色)',
    56: '= 魔法 (黃色)',
    57: '= 遺物 (橘色)',
    58: '= 狩魔獵人 (綠色)',
    59: '&lt;= 大師 (藍色)',
    60: '&lt;= 魔法 (黃色)',
    61: '&lt;= 遺物 (橘色)',
    62: '>= 大師 (藍色)',
    63: '>= 魔法 (黃色)',
    64: '>= 遺物 (橘色)',
    65: '選擇價值 (>= 才拾取)',
    66: '武器篩選',
    67: '材料篩選 (打造/鍊金材料/染劑)',
    68: '廢物篩選 (拾取被視為"廢物"的物品)',
    69: '讀物篩選 (書、筆記、地圖等) - 未讀',
    70: '讀物篩選 (書、筆記、地圖等) - 已讀',
    71: '<font size="21">物品欄中缺少的書籍最大持有數量 (0 = 停用)</font>',
    72: '貨幣篩選 (克朗/錢幣/奧倫幣)',
    73: '選擇每種貨幣的數量 (>= 才拾取)',
    74: '食物與飲料篩選',
    75: '升級物品篩選 (符記/符文石/突變誘發物)',
    76: '馬具篩選 (眼罩/馬鞍/馬鞍袋)',
    77: '戰利品篩選',
    78: '工具篩選 (修理工具)',
    79: '其他篩選 ("任務道具/其他"分頁) - 不含鑰匙/讀物',
    80: '配方篩選 (藍圖/配方)',
    81: '面具篩選',
    82: '鑰匙篩選',
    83: '範圍鍵拾取',
    84: '範圍拾取預設集',
    85: '輕度模式',
    86: '一般模式',
    87: '極限模式',
    88: '按住範圍拾取鍵時忽略篩選 (拾取所有東西)',
    89: '真自動拾取模式',
    90: '真自動拾取預設集',
    91: '使用真自動拾取',
    92: '遊戲開始/讀取時開始搜尋',
    93: '遊戲開始/讀取時的彈出視窗設定',
    94: '兩者都顯示',
    95: '隱藏"已停用"彈出視窗',
    96: '隱藏"已啟用"彈出視窗',
    97: '兩者都隱藏',
    98: '玩家沒有移動時不拾取 (騎馬/乘船/游泳除外)',
    99: '真自動拾取彈出視窗的最短間隔 (秒)',
    100: '搜尋頻率 (秒)',
    101: '通知',
    102: '通知預設集',
    103: O + '原版',
    104: O + '模組預設',
    105: O + '無背景 2',
    106: O + '帶外框',
    107: '啟用拾取通知',
    108: '預設彈出視窗的黑色背景',
    109: O + '拾取彈出視窗的黑色背景',
    110: O + '拾取彈出視窗的背景不透明度 (0% = 隱藏)',
    111: O + '加上文字外框',
    112: '無外框',
    113: '細外框',
    114: '粗外框',
    115: '替代外框',
    116: '通知字體大小',
    117: '拾取彈出視窗水平位移 (X 軸)',
    118: '拾取彈出視窗垂直位移 (Y 軸)',
    119: '拾取彈出視窗寬度',
    120: '書籍彈出視窗水平位移 (X 軸)',
    121: '書籍彈出視窗垂直位移 (Y 軸)',
    122: O + '標題/後綴 (已讀、已知) 的顏色',
    148: '<font color="#666666">C26=黑色 (搭配無外框使用)</font>',
    149: O + '一般品質物品顏色 (主要)',
    162: O + '大師品質物品顏色 (藍色)',
    163: O + '魔法品質物品顏色 (黃色)',
    164: O + '遺物品質物品顏色 (橘色)',
    165: O + '狩魔獵人品質物品顏色 (綠色)',
    166: '使用通知標題',
    167: '使用物品說明',
    168: '顯示物品編號',
    169: '每個拾取彈出視窗的最大物品數',
    170: '顯示數量',
    171: '使用拾取音效',
    172: '使用物品顏色',
    173: '使用物品圖示',
    174: '戰鬥結束前隱藏通知',
    175: '在行動資訊中顯示拾取物',
    176: '顯示時間 (秒)',
    177: '每件物品額外顯示時間 (毫秒)',
    178: '快捷鍵',
    179: '快捷鍵預設集',
    180: '停用距離快捷鍵:',
    181: '範圍拾取',
    182: '真自動拾取',
    183: '兩者',
    184: '範圍拾取距離按鍵的調整幅度',
    185: '真自動拾取距離按鍵的調整幅度',
    186: '*距離按鍵的替代按法功能 (見下方選項)',
    187: '範圍拾取距離 (1)',
    188: '範圍拾取距離 (2)',
    189: '範圍拾取距離 (3)',
    190: '真自動拾取距離 (1)',
    191: '真自動拾取距離 (2)',
    192: '真自動拾取距離 (3)',
    193: '靜默彈出視窗',
    194: '靜默彈出視窗預設集',
    195: "以互動鍵 ('E') 拾取時，下方所選項目顯示自動拾取彈出視窗",
    196: '僅限採集的藥草',
    197: '停用拾取彈出視窗: 藥草',
    198: '停用拾取彈出視窗: 材料 (依品質選擇)',
    199: '隱藏白色',
    200: '隱藏藍色-',
    201: '隱藏黃色-',
    202: '隱藏橘色-',
    203: '停用拾取彈出視窗: 讀物 (已讀)',
    204: '停用拾取彈出視窗: 食物與飲料',
    205: '停用拾取彈出視窗: 廢物 ("貝殼"除外)',
    206: '廢物價值 (>= 顯示 / 1 全部隱藏 / 預設 150)',
    207: '停用拾取彈出視窗: 貨幣 (克朗/錢幣/奧倫幣)',
    208: '每種貨幣的數量 (>= 顯示 / 1 全部隱藏)',
    209: '停用拾取彈出視窗: 護甲 (依品質選擇)',
    210: '停用拾取彈出視窗: 武器 (依品質選擇)',
    211: '模組',
    212: '自動拾取: 已載入預設設定',
    214: '自動拾取 錯誤: 未設定字體大小!',
    215: '<font color="#FF0000">警告</font>: 自動拾取拾取了任務/受保護的容器!',
    216: '自動拾取彈出視窗目前的位置...',
    217: '獲得:',
    218: '戰鬥中獲得:',
    219: ' (已讀)',
    220: ' (已知)',
    221: '範圍拾取距離',
    222: '真自動拾取距離',
    223: '真自動拾取',
    224: '篩選',
    225: '資訊',
    226: '關閉',
    227: '啟用',
    228: '使用篩選',
    229: '關閉 (拾取所有物品)',
    230: '目前 (按下) / 切換 (按住): "使用篩選" 設定',
    231: '啟動自動拾取範圍',
    232: '切換真自動拾取',
    233: '範圍拾取: 目前距離 / 距離 (2)*',
    234: '真自動拾取: 目前距離 / 距離 (2)*',
    235: '範圍拾取: 距離調整[-] / 距離 (1)*',
    236: '真自動拾取: 距離調整[-] / 距離 (1)*',
    237: '範圍拾取: 距離調整[+] / 距離 (3)*',
    238: '真自動拾取: 距離調整[+] / 距離 (3)*',
    239: '戰鬥中也啟用',
    240: '拾取物搜尋距離',
    241: '單次最多拾取的容器數',
    242: '容器搜尋距離',
    243: '藥草搜尋距離',
}

# Translated from English because cn dropped markup, contains a wrong meaning, or has a stray
# non-Chinese word (44 had Korean "약초").
FROM_EN = [9, 15, 20, 31, 44, 71, 79, 81, 88, 162, 170, 195, 215, 236]


def build(en_texts, cn_texts):
    out = {}
    for i in en_texts:
        k = i - BASE_ID
        if k in ZH:
            out[i] = ZH[k]
        elif 123 <= k <= 161:  # colour swatches: only the word "Color" is text
            out[i] = re.sub(r'Color (\d+)', r'顏色 \1', en_texts[i]).replace('(Vanilla)', '(原版)')
        elif k == 213:  # long error message: Simplified -> Traditional, markup/path untouched
            t = cn_texts[i]
            for a, b in [('自动拾取 错误', '自動拾取 錯誤'), ('模组菜单缺失/过期', '模組選單遺失/過期'),
                         ('请检查以下文件是否存在、是否过期或已被重命名', '請檢查下列檔案是否存在、是否過期或已被重新命名'),
                         ('请运行', '請執行'), ('将以下内容添加到', '將下列內容加入')]:
                t = t.replace(a, b)
            out[i] = t
        else:
            raise KeyError(f'no translation for {k}')
    return out


def check_markup(en, zh):
    """Tags, entities and %-style tokens must survive unchanged."""
    tok = lambda s: sorted(re.findall(r'<[^>]+>|&\w+;|%\w|\{\d+\}', s))
    return tok(en) == tok(zh)


def main(argv):
    d = argv[0]
    en = W3Strings.load(os.path.join(d, 'en.w3strings'))
    cn = W3Strings.load(os.path.join(d, 'cn.w3strings'))
    zh_path = os.path.join(d, 'zh.w3strings')
    old = W3Strings.load(zh_path)
    texts = build(en.texts, cn.texts)
    bad = [i - BASE_ID for i in texts if not check_markup(en.texts[i], texts[i])]
    if bad:
        raise SystemExit(f'markup mismatch in {bad}')
    new = W3Strings.load(zh_path)  # keep zh layout (entry order, hash table)
    new.texts = texts
    if new.file_key != LANG_KEYS['zh'][0]:
        raise SystemExit('existing zh.w3strings does not carry the zh key')
    blob = new.save_bytes()
    if '--write' in argv:
        bak = zh_path + '.bak-english'
        if not os.path.exists(bak):
            shutil.copy2(zh_path, bak)
        with open(zh_path, 'wb') as f:
            f.write(blob)
        back = W3Strings.load(zh_path)
        assert back.texts == texts and set(back.texts) == set(old.texts)
        print(f'wrote {zh_path} ({len(blob)} bytes), backup {bak}')
    else:
        print(f'dry run: {len(texts)} strings, {len(blob)} bytes; pass --write to apply')


if __name__ == '__main__':
    main(sys.argv[1:])
