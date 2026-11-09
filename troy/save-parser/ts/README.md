# TROY 每回合情報報告（TypeScript 版）

`../turn_report.py` 的 TypeScript 移植，連它依賴的 ESF 存檔解析器一起改寫，跑在
Deno 上。沒有 `package.json`、沒有 `tsconfig.json`、不用 `npm install`、不用編譯。

```bash
deno run -A turn_report.ts                 # 持續盯著存檔資料夾
deno run -A turn_report.ts --once          # 只看最新存檔，印完就結束
deno run -A turn_report.ts --faction hippolyta
deno run -A turn_report.ts --save-dir /path/to/saves --campaign 113305681 --interval 30
```

需要 `xz`（macOS 用 `brew install xz`）。報告同時印到 stdout 並附加到
`turn_report_ts.log`。

## 檔案

| 檔案 | 作用 |
|---|---|
| `esf.ts` | 讀 `.save`（ESF / CAAB 格式）成物件樹 |
| `loc.ts` | 把內部 key 換成遊戲裡顯示的中文名稱 |
| `turn_report.ts` | 產生報告本身 |

`loc.ts` 讀的是 `../loc_zh.json` 這份快取，不是 12 MB 的語言包。快取要重建時：

```bash
python3 ../../db-parser/loc.py "/Users/Shared/Epic Games/TotalWarSagaTROY/TroyData/data/local_zh.pack" --export ../loc_zh.json
```

## 跟 Python 版的關係

`../turn_report.py` 還在，而且是目前背景常駐的那一支；這裡沒有取代它。兩版的
log 與 state 檔名不同（`turn_report_ts.log` / `turn_report_ts_state.json`），可以
同時跑而不會互相覆寫。

兩版輸出設計上要逐行一致，已用三份存檔（第 91、79、89 回，含資源 delta 與
戰爭變化）驗證過 101 行全部相同。唯一的例外是 `⚔ 新開戰` / `✓ 戰爭結束`
這兩行：Python 版是直接迭代 `set`，順序由字串 hash 決定，而 Python 預設每個
process 的 hash seed 都不一樣，所以那兩行在 Python 版**每次執行順序都不同**。
TS 版改成依顯示名稱排序，輸出是決定性的。

## 移植時實際踩到的三個地雷

這幾件事不是風格選擇，是不這樣做就會壞：

**1. 節點樹必須用迴圈走，不能遞迴。** Python 版要
`setrecursionlimit(2_000_000)` 加 1 GiB 的 thread stack 才走得完這種存檔。V8 的
stack 大約 1 MB 而且沒辦法拉到那個量級，所以 `esf.ts` 用顯式 stack 模擬呼叫框架。
只有深度上限很小的幾個輔助函式（`firstStr` 上限 6、`positions` 上限 8）還留著遞迴。

**2. `size` 要先讀進變數再加 `pos`。** `r.pos + r.cauleb128()` 在 JS 會先取到
**呼叫前**的 `r.pos`，算出來是錯的位置；Python 那邊剛好沒有這個問題。這種錯誤不會
當場爆掉，只會讓後面的 block size 檢查在很遠的地方失敗。

**3. int 和 float 在 JS 分不開。** Python 用 `isinstance(x, int)`，JS 只有一種
number 型別，所以 `isInt()` 只能用 `Number.isInteger`，值剛好是整數的 float 也會
通過。真正在意這件事的只有三處（回合數、faction id、資源數量，後者另外還有
`POOLED_RESOURCE_FACTOR` 這個鄰居可以驗），而且都已經跟 Python 的輸出對過了。

另外兩個比較細的差異：地圖座標在 `esf.ts` 裡是有標籤的物件（`{x, y}`）而不是
`[x, y]` 陣列，否則沒辦法跟長度 2 的整數陣列區分；以及 Python 的 `f"{x:.1f}"`
遇到剛好 5 的尾數會往偶數捨入（8.25 → 8.2），JS 的 `toFixed` 會往上（8.3），所以
平均等級用 `fixed1()` 自己算 —— 20 個單位等級總和 165 這種剛好打平的情況在真實
存檔裡會出現。

## 架構上跟 Python 版不同的地方

Python 版對整棵樹（解壓後約 39 MB）重複呼叫 `find_all()` 好幾次，每次都重走一遍。
TS 版改成**一次掃描**就把 `FACTION`、`CHARACTER`、`REGION`、`CAMPAIGN_CALENDAR`
和 Lua 狀態字串全部收集完，再對範圍小得多的玩家 faction 節點另外掃。

## 格式重點

`esf.ts` 的 module docstring 有完整的格式說明，這裡只記最容易誤判的一點：

**24-bit 的 optimized int 是 big-endian，這個格式裡其他整數都是 little-endian。**
讀錯方向的症狀是庫存超過 32767 的回合，食物和木材會變成幾百萬、甚至變成負數
（低於資源自己的下限 0）。證據鏈寫在 `esf.ts` 的 `u24()` 註解裡。
