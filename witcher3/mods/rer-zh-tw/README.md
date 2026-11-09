# RER 繁體中文化

> **來源與權利**：[Random Encounters Reworked](https://github.com/Aelto/tw3-random-encounters-reworked)（作者 Aeltoth，[Nexus 5018](https://www.nexusmods.com/witcher3/mods/5018)）。這裡只是個人用的繁中翻譯，`menu_descriptors/` 是原作者腳本換上中文字串的版本，著作權屬於原作者。原作者如有意見，我會立即移除。

Random Encounters Reworked（Nexus 5018，4.0.2）附的 `zh.w3strings` 內容其實是英文。這裡把它換成繁體中文。

- `zh-tw.json`：手翻字串，鍵是字串 id 的末三碼（id = 2115018000 + 鍵）
- 跟原版英文完全相同的字串（例如怪物種類、戰利品名稱），直接用遊戲 `content0/zh.w3strings` 的官方翻譯
- `build.py` 會檢查 `{{placeholder}}` 有沒有漏，產生新的 `zh.w3strings`

```
python3 build.py "<遊戲>/mods/modrandom_encounters_reworked/content" "<遊戲>/content/content0" zh.w3strings
```

產出的檔案覆蓋 `mods/modrandom_encounters_reworked/content/zh.w3strings`。RER 更新後會被蓋回英文，重跑一次即可；新版若新增字串，`build.py` 會列出還沒翻的。

選單下方的說明框文字不在 w3strings 裡，是寫死在腳本 `scripts/local/random_encounters_reworked/helpers/menu_descriptors/main.ws`、`contracts.ws` 的字串。`menu_descriptors/` 是翻好的版本（UTF-8 BOM），RER 更新後要先比對原版有沒有改，再覆蓋。但遊戲實際讀的是 mod 內的 `precompiled.rsblob`，改 .ws 沒有效果。也不能把 rsblob 拿掉改從原始碼編譯：Sharedutils 用了 `@wrapMethod` 包原生函式，編譯器會報「only allowed in modio mods」，只能用作者的預編譯版，RER 又依賴它。

所以 `precompiled.rsblob` 是直接改二進位的版本：rsblob 裡的字串格式是 `0x07` + RED cint 長度 + 原始位元組（不以 NUL 結尾），把中文 UTF-8 寫進原位置、不足的長度補空白，長度值和檔案大小都不變。中文位元組數必須 ≤ 原英文。

原檔備份（不進 git，只在本機）：`../../backup/2026-11-03-rer-zh/zh.w3strings.orig`。改完要重開遊戲才生效。
