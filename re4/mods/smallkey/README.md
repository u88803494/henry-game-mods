# smallkey — 小鑰匙兌換（未完成）

把別人在 Windows 版做的 Small Key MOD（作者 upisud20，商人免費換小鑰匙、子彈材料、
專屬升級券、金銀代幣）移植到 Mac 版。**玩家回報會導致遊戲進不去，沒有在用。**

本機檔案（都不進 git）：

- `smallkey_patch.pak`：第一版，路徑用 Windows 版的 `natives/STM/...`。
- `smallkey_patch_v2.pak`：第二版，路徑改成 Mac 版的 `natives/mac/...`。原本在 Desktop 還有一個 `smallkey_patch_v2_BROKEN.pak`，內容跟 v2 完全一樣，沒有複製。
- `original-xiaoyaoshi5/`：原作者的模組（`modinfo.ini`、截圖、`.user.2`），只作參考。

[`../../tools/hashcalc/`](../../tools/hashcalc/) 就是為了算這個 `.user.2` 路徑的雜湊寫的。
