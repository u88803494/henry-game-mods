# tw-ashley-name — 繁中修正

資料夾名字沿用最早的目的，實際內容比譯名多。遊戲裡裝的是 v5（90 個檔案，2026-10-04）：

- 譯名：「艾殊莉」→「愛旭莉」
- 簡體殘留、繁中欄位空白而退回簡中的列；「綫」→「線」
- 台灣用語：保存→儲存、獲取→取得、支持→支援、硬件→硬體、鼠標→滑鼠、設置→設定、過山車→雲霄飛車、魔鬼魚→刺虹、開鎖小能手→開鎖大師、開什麼國際玩笑→開什麼玩笑、數據→資料、小哥→老兄
- 感嘆的「我去」→「我靠」（「我去找……」這類非感嘆句不動）；「退出」保留不改

掃過的範圍是 `_chainsaw`、`_mercenaries`、`_anotherorder` 的 message 檔，`re_chunk_001`～`005` 沒看過。

做法見 [`../../README.md`](../../README.md) 的
「tw-ashley-name 做法」，工具在 [`../../tools/`](../../tools/)。

這裡有兩個版本（pak 不進 git，只在本機）：

| 檔案 | 來源 | 狀態 |
|---|---|---|
| `re_chunk_000.pak.patch_002.installed-2026-10-04.pak` | 2026-10-26 從遊戲 App 裡救出來的 | **實際裝在遊戲裡、驗證過生效的版本** |
| `re_chunk_000.pak.patch_002.scratch-2026-10-05.pak` | `~/Desktop/re4-mod-build/claude-1b-scratch/` 最後產出的 | 比上面大 4 bytes，**沒有裝進遊戲過**，不確定改了什麼 |

沒有 build script：當初是手動一步步跑 `ree-pak-cli unpack` → `REMSG_Converter` 改 csv → 寫回 → `ree-pak-cli pack`。

## 裝回去

把 installed 那版改名成 `re_chunk_000.pak.patch_002.pak`，放進 `Resident Evil 4.app/Contents/Resources/`。
編號不能跳號（見上層 README 的「Patch 編號」），所以要搭配 `patch_001`。
