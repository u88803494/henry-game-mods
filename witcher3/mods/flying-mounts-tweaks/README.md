# Flying Mounts（Nexus 14470，Core 1.2.2）自用調整

`flyingMountsCore.ws` 是改過的版本，覆蓋 `mods/modFlyingMountsCore/content/scripts/local/flyingMountsCore.ws`。它是原作者的程式，只留在本機（列在 `.gitignore`），不放上 GitHub；下面記的是改了什麼。

- 所有簡體中文字串轉成繁體（繁中字型沒有「骑、键、飞」等簡體字，會顯示方塊）；五個坐騎的中文名見下面「坐騎中文名」
- `Land()`：按 X 降落的高度上限 3 m → 25 m
- 降落時下降速度 2.5 → 5 m/s
- 2026-11-04：換坐騎改到「設定 → 模組 → 飛行坐騎 → 目前坐騎」（見下）

## 換坐騎：設定 → 模組 → 飛行坐騎 → 目前坐騎

暫停選單的「坐騎」項目拿掉了，改成設定選單裡的下拉選單。

| 檔案 | 放到遊戲資料夾的哪裡 | 說明 |
|---|---|---|
| `flyingMountsCore.ws` | `mods/modFlyingMountsCore/content/scripts/local/` | 新增 `SettingsMenuTick()` 等方法，由 `ServiceTick()` 每秒呼叫 |
| `flyingMountsMenu.ws` | 同上 | 只剩註解。原本暫停選單的 `PopulateMenuData`／`OnItemActivated` wrap 全部移除 |
| `flyingMountsSettings.xml` | `bin/config/r4game/user_config_matrix/pc/` | 選單定義，顯示名稱都是 localisation key（跟 RER、AutoLoot 一樣） |
| `dx11filelist.txt`、`dx12filelist.txt` | 同上 | 多加一行 `flyingMountsSettings.xml;`，沒加重製版不會讀 xml |
| `zh.w3strings` | `mods/modFlyingMountsCore/content/` | 選單的繁中文字，用 `build_strings.py` 產生（ID 2124470000 起） |

選項的值是寫死的，對應坐騎 id（不是選單排序）：

| 值 | 坐騎 | id | 解鎖 |
|---|---|---|---|
| 0 | 叉尾龍 | `fm_forktail` | 完成費雷斯達的「委託：巨龍」 |
| 1 | 獅鷲獸 | `gm_griffin` | 擊敗白果園的獅鷲獸 |
| 2 | 皇家翼手龍 | `fmc_royalwyvern` | 安裝即可用 |
| 3 | 大獅鷲獸 | `fmc_archgriffin` | 安裝即可用 |
| 4 | 石化雞蛇 | `fmc_cockatrice` | 安裝即可用 |

行為：

- 讀檔後約 1 秒，下拉選單會被改成這個存檔目前選的坐騎（存檔為準，設定值是全域的）。
- 在設定裡換選項，關掉選單回到遊戲後約 1 秒內套用，走原本的 `SelectMenuRow` 檢查，成功會跳「目前坐騎：xxx」。
- 選到未解鎖的坐騎、或正在騎乘／飛行中／召喚途中，會跳原本的提示（解鎖條件、「請先著陸並完成下坐騎。」），下拉選單自動改回目前的坐騎，要換的話等條件符合再選一次。
- 下拉選單的文字是固定的，不會標「（未解鎖）」。
- 以後裝了新的坐騎 provider，要在 `SettingsMountId()`／`SettingsValueOf()`、xml、`build_strings.py` 三個地方都加一筆。

## 坐騎中文名

五個坐騎各是獨立的 Nexus 模組，腳本是原作者的，不放進來。[`mount-names-zh-tw.json`](mount-names-zh-tw.json) 只記自己改的兩個字串（2026-11-06 從遊戲裡抓出來）。重裝坐騎模組後，打開 `script` 指到的檔案，把 `value.labelZH`、`value.requirementZH` 換成這裡的值。除了簡轉繁，也統一成遊戲內譯名，例如「鸡蛇」→「石化雞蛇」、「费雷斯达尔的“巨龙”委托」→「費雷斯達的「委託：巨龍」」。

原檔備份（`witcher3/backup/` 不進 git，只在本機）：

- `../../backup/2026-11-03-flyingmounts-zh/`：轉繁體之前的版本（含 `flyingMountsMenu.ws.orig`）
- `../../backup/2026-11-04-flyingmounts-settings/`：改設定選單之前的 `flyingMountsCore.ws`、`flyingMountsMenu.ws`（暫停選單版，「坐騎」插在「繼續」下面）和兩個 filelist

模組更新後要重新套用。

已知問題：騎乘者綁在翼龍 `spine2` 骨頭上，拍翅時傑洛特會跟著抖。作者註明翼龍座位是「初步估計，尚未在遊戲中驗證」。
