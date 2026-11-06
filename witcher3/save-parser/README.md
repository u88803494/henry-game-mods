# The Witcher 3 — 存檔解析器（唯讀）

直接讀 `.sav`，不需要開遊戲、不用 mod。純 Python 3，沒有外部套件（LZ4、bundle、w3strings 都是自己實作的）。
**只讀不寫**：不會在存檔資料夾或遊戲資料夾產生任何檔案。
例外是 `mod-translations/autoloot_zh.py --write`，它會刻意寫入 mod 的 `zh.w3strings`，見最下方。

驗證過的存檔共 219 個，saveVersion 57 / 63 / 64 / 67，對應遊戲 v1.11 → v1.32 → 次世代 v5.01。

## 用法

```bash
# 單一存檔摘要
python3 w3save.py <file.sav>

# 整個資料夾的時間軸（依存檔時間排序，TSV；219 個檔約 3–4 分鐘）
python3 w3save.py --all "<…>/Documents/The Witcher 3/gamesaves"

# Geralt 背包：遊戲官方繁體中文名稱，依分類分組，同一物品的多疊會合併
python3 w3save.py --inventory <file.sav>
python3 w3save.py --inventory <file.sav> --category crafting   # 只看打造材料
python3 w3save.py --inventory <file.sav> --en                  # 名稱後面附上內部名稱
python3 w3save.py --inventory-all <file.sav>                   # 連劍鞘、身體部位、髮型等遊戲不顯示的物品都列出

# 鍊金術：已學會的配方 → (a) 材料夠但還沒做過 (b) 已經有 (c) 材料不夠（列出缺什麼）
python3 w3save.py --alchemy <file.sav>
python3 w3save.py --alchemy <file.sav> --en                    # 附上內部名稱

# 任務日誌：每個玩家看得到的任務（進行中／已完成／失敗）、類型、地區；預設只列失敗和進行中的目標
python3 w3save.py --quests <file.sav>
python3 w3save.py --quests <file.sav> --objectives             # 每個任務的所有目標都列出
```

`--category` 可以用簡寫，也可以直接用遊戲內部的分類名（例如 `steelsword`）。簡寫如下：
crafting（打造材料）、alchemy（鍊金術材料）、junk、food、potion、oil、bomb、mutagen、upgrade、trophy、
diagram（藍圖）、formula（鍊金術配方）、book、quest、dye、weapon、armor、horse。

遊戲資料夾預設為 Cyder 的路徑，要改的話加 `--game-dir <The Witcher 3 資料夾>`，或設定環境變數 `W3_GAME_DIR`。
第一次執行時會從遊戲檔案建出物品資料庫，大約 2 秒。結果快取在 `.cache/itemdb_zh.json`，已經 gitignore；
遊戲的 `zh.w3strings` 更新後會自動重建。

存檔位置（Cyder/CrossOver）：
`~/Library/Application Support/Cyder/bottles/shared/drive_c/users/crossover/Documents/The Witcher 3/gamesaves/`

## 中文名稱與分類是怎麼來的

1. 從存檔讀出物品的內部名稱，例如 `Dwimeryte ore`。
2. 到遊戲的 `content/content0/bundles/{xml,dlc0,ep1,bob}.bundle` 找物品定義 XML，路徑是
   `gameplay/items*/*.xml`，以及 `dlc/<dlc>/data/gameplay/items*/*.xml`。從定義取得
   `category` 和 `localisation_key_name`（例如 `item_name_dwimeryte_ingot`）。
   - 石之心（ep1）、血與酒（bob）和免費 DLC 的物品定義都在這幾個 bundle 裡。
   - NG+ 存檔會優先採用 `items_plus` 的版本。
3. 用 key 名稱算出雜湊值，到 `zh.w3strings` 的雜湊表找到字串 id，再取出繁體中文文字。
   雜湊演算法是：key 先轉小寫，再做 `h = h*31 + byte`。
4. 分類名稱用遊戲自己的 `item_category_<分類>` 字串，例如 打造材料、鍊金術材料、廢物、藍圖。
   遊戲裡沒有對應字串的分類，才改用 `itemdb.py` 裡 `FALLBACK_LABELS` 的**自訂中文標籤**，這些不是遊戲原文：
   其他、藥草、馬鞍、馬眼罩、鋼劍劍鞘、銀劍劍鞘、頭部（外觀）、髮型（外觀）等。

找不到中文的物品會顯示成 `【未解析】內部名稱`，**絕不自行翻譯**。
用最新存檔（v5.01，517 筆）測試：預設畫面顯示的 453 種物品 100% 都有官方中文。
未解析的只有劍鞘、身體部位、髮型這些遊戲本來就不顯示的技術性物品，它們在遊戲資料裡也沒有名稱 key。

## 鍊金術（`--alchemy`，`alchemy.py`）

- **已學會的配方**：`W3PlayerWitcher` 的 `saved var alchemyRecipes : array<name>`。存檔裡是一個
  `PORP` 區塊：`u16 名稱, u16 型別(array:2,0,CName), u32 大小, u32 數量, 數量 × u16 CName`，
  大小剛好等於 4 + 2×數量，而且名單照字母排序（和腳本 `AddAlchemyRecipe` 的插入排序一致）。
  抽查 40 個存檔（v64 / v67）都讀得到，名單裡的配方 100% 在遊戲資料裡找得到定義。
- **配方內容**：bundle 裡 `def_item_alchemy_recipes_*.xml` 的 `<custom><alchemy_recipes>`，
  含石之心（ep1）、血與酒（bob）。`items_plus`（NG+）版本目前和一般版完全相同，NG+ 存檔仍優先用它。
- **判斷規則**照遊戲腳本 `alchemyManager.ws` 的 `CanCookRecipe`：
  - 成品有 `SingletonItem` 標籤（魔藥、煎藥、劍油、炸彈）＝冥想自動補充；身上有它、或有同系列更高階的，就算「已經有」。
    注意：依遊戲資料，**煎藥也是冥想自動補充**，不是一次性。
  - 一次性＝沒有 `SingletonItem` 的成品：突變誘發物轉換、鍊金物質、酒精、染劑、部分任務物品。
  - 標記 `MutagenIngredient` 的材料，已裝備（`itemSlots`）的不算數量。
- 分組標題用遊戲自己的字串（魔藥、煎藥、劍油、炸彈、鍊金物質、酒精、染劑、任務）。
- 已知差異：遊戲判斷「更高階」用物品的 `level` 屬性，這裡用名稱結尾的 1/2/3 代替；
  儲物箱裡的材料不算（遊戲的鍊金術畫面也只算身上的）。
- 幾個任務用配方的成品／材料在 `zh.w3strings` 沒有中文（例如 `mq7023_*`、`sq703_*`），會顯示 `【未解析】`。

## 任務日誌（`--quests`，`journal.py`）

- **存檔**：`CJournalManager > JActiveEntries` 底下每筆 `SJournalEntryStatus` 有一條 `path`
  （分組資源 → 任務資源 → 階段 → 目標，每層一個 GUID）和 `status`（`JS_Inactive / JS_Active / JS_Success / JS_Failed`）。
  路徑最後一個 GUID 就是這筆狀態所屬的項目。`JS_Inactive` 是遊戲已登記、但還沒顯示給玩家的項目，不列出，避免劇透。
- **遊戲資料**：`startup / dlc0 / ep1 / bob.bundle` 裡的 `*.journal`（CR2W 檔），讀 `CJournalQuest`
  （GUID、`title`＝zh.w3strings 的字串 id、`type`、`world`）、`CJournalQuestPhase`、`CJournalQuestObjective`。
  解析結果快取在 `.cache/journal_zh.json`，`zh.w3strings` 更新後會自動重建。
- **標籤**都用遊戲自己的字串：主線任務／支線任務／狩魔委託／尋寶任務、已完成／失敗、地區名（任務選單 `GetAreaName` 的對照）。
  只有兩個不是遊戲字串：「進行中」（遊戲用分類標題代替，沒有獨立字串），「昆特」（日誌檔名以 `cg` 開頭的支線任務，遊戲裡算支線）。
- 驗證：最新存檔讀到 118 個任務；失敗的目標有「前往史凱利傑」的「教訓史坦葛林一頓」、
  「打倒二世」的「閱讀你找到的檔案」等，和遊戲內日誌一致。

## 目前讀得到的欄位

| 欄位 | 來源 | 可信度 |
|---|---|---|
| saveVersion / gameVersion | 解壓後檔頭 `SAV3` | 確定（與 v5.01 的 `.json` 一致：67 / 29） |
| savedAt / firstSaveAt | `saveInfo/time`（打包的 CDateTime） | 確定（是遊戲機器的本地時間） |
| world / newGamePlus / initialBuild | 對應的區塊 | 確定 |
| level | 腳本物件 `levelManager` 內的 `level` | 很可能正確 |
| crowns / inventoryItems | Geralt 背包 | 很可能正確 |
| gameProp.GameTime | `gameProp/GameTime`（秒） | **意義未確認**，疑似遊玩時間 |
| 背包物品 | 名稱、數量、耐久度、符文/雕文插槽、分類、官方中文名 | OK |

## 格式筆記（都對照實際位元組驗證過）

**`.sav`**
- 結構：`SNFHFZLC` + 區塊表 `{壓縮大小, 解壓大小, 結束位移}`，接著是一塊接一塊的 LZ4 block，每塊解壓後最多 1 MiB。
- 解壓後的內容以 `SAV3` 加版本號開頭，接著是變數串流（BS/VL/OP/SS）。檔尾記錄字串表 `NM MANU` 和變數表 `SC` 的位置。
- 背包藏在 `SS` 子串流裡，格式寫在 `w3save.py` 的註解。

**`.w3strings`**（`w3strings.py`；讀取後重新寫回，與遊戲 zh/en/cn 檔及 mod 檔逐 byte 完全相同）
- 結構：`RTSW`、版本 162 或 164、u16 key 前半，接著三段：
  - 字串表 `{id^K, 位移, 長度}`
  - 雜湊表 `{雜湊, id^K}`
  - UTF-8 文字（每個字串以 0 結尾）

  最後是 u16 key 後半。
- 文字加密：長度 L 的字串，第 i 個 byte 要 XOR `((L+1) * rotl16(Kx, i%16)) & 0xFF`，其中 `Kx = (K>>8)&0xFFFF`。
- 每種語言的 K 列在 `LANG_KEYS`，是拿各語言檔的雜湊表和沒加密的 cn 檔比對求出來的。
- cn、kr 等語言的 key 為 0，表示沒有加密。

**bundle（POTATO70）**：TOC 每筆 304 bytes，壓縮方式只出現 0（未壓縮）和 1（zlib）。

## 還沒做 / 已知限制

- 馬鞍袋：還沒讀（倉庫用 `--stash`）。
- 任務：`JTrackedQuest`（目前追蹤中的任務）還沒對應；石之心、血與酒的任務已在資料裡，但這個周目還沒進到，沒實測過。
- 經驗值、技能點：還沒寫。
- 物品數量用 u16 讀，目前所有存檔都沒超過 65535。

## mod 翻譯：AutoLoot Advanced Settings 繁體中文

`mod-translations/autoloot_zh.py` 以 mod 自帶的簡體 `cn.w3strings` 為底，轉成台灣用語的繁體中文。
遊戲術語一律照抄遊戲 `zh.w3strings` 的用字（藍圖、符記、符文石、錢幣、戰掠品、白鴉葡萄園、橘色……）。
cn 翻錯或掉了 markup 的條目，改成從英文翻譯，清單在 `FROM_EN`。

```bash
python3 mod-translations/autoloot_zh.py "<…>/mods/modAutoLootASremaster/content"          # 只檢查，不寫入
python3 mod-translations/autoloot_zh.py "<…>/mods/modAutoLootASremaster/content" --write  # 備份成 zh.w3strings.bak-english 後寫入
```

要還原時，把 `zh.w3strings.bak-english` 改名回 `zh.w3strings` 即可。
