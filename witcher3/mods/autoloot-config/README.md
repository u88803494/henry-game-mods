# AutoLoot 設定（不是模組本體）

模組本體是 Nexus 7400 號 **AutoLoot Advanced Settings - NG and Remastered**（版本 5.01.1，對應遊戲 5.01），別人寫的，沒有放進來。
這裡只放自己加的東西。

| 檔案 | 在 git 裡 | 說明 |
|---|---|---|
| `dx12filelist.txt`、`dx11filelist.txt` | ✅ | 自己建的。5.01 的遊戲資料夾裡原本沒有，列出 `user_config_matrix/pc/` 裡全部的 `.xml`（每行 `檔名.xml;`，Windows 換行）。兩個內容相同。這份是目前遊戲裡的完整清單，含 RER、昆特地圖、飛行坐騎、SwordFX；沒裝那些 mod 的話要刪掉對應的行 |
| `AHDAutoLootConfig.xml` | ❌ | 模組附的設定選單定義，原作者的檔案 |
| `zh.w3strings` | ❌ | 繁中選單文字，用 [`../../save-parser/mod-translations/autoloot_zh.py`](../../save-parser/mod-translations/autoloot_zh.py) 從模組的 `cn.w3strings` 產生 |

## 裝回去

1. 從 Nexus 下載模組，`modAutoLootASremaster` 放進遊戲資料夾的 `mods/`（沒有就新建）。
2. `AHDAutoLootConfig.xml`、兩個 filelist 放進 `bin/config/r4game/user_config_matrix/pc/`。
3. 繁中選單：跑 `autoloot_zh.py --write`，或把這裡的 `zh.w3strings` 蓋到 `mods/modAutoLootASremaster/content/`。
4. 遊戲內設定（存在 `dx12user.settings`，存檔備份裡有）：`useNoAccidentalStealing=true`、`noBeehives=true`、`noHerbsCorvoBianco=true`。
