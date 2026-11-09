# RE4 工具

製作 `re4/mods/` 那些 pak 用到的工具。上游原封不動複製到本機（沒有改過），
避免哪天原作者刪 repo 就重建不了；別人的工具目前都不放上 GitHub。原本放在 `~/Desktop/re4-mod-build/`。

| 工具 | 上游 | 版本（commit） | 授權 | 在 GitHub 上 |
|---|---|---|---|---|
| `ree-pak-rs/` | https://github.com/eigeen/ree-pak-rs | `25562e6`（2026-04-02） | MIT | ❌ 只在本機（`.gitignore`） |
| `REMSG_Converter/` | https://github.com/dtlnor/REMSG_Converter | `4289554`（2026-08-24） | MIT | ❌ 只在本機（`.gitignore`） |
| `hashcalc/` | 自己寫的，10 行 | — | 同 repo | ✅ |
| `REE.PAK.Tool/` | https://github.com/Ekey/REE.PAK.Tool | `3626a12`（2026-10-01） | **沒有授權條款** | ❌ 只在本機（`.gitignore`） |

- **ree-pak-rs**：讀寫 RE Engine 的 `.pak`。`cargo build --release` 產生 `ree-pak-cli`（`target/` 不進 git，約 255 MB，要用時重新編）。
- **REMSG_Converter**：遊戲文字表 `.msg.22` ⇄ csv，翻譯修正靠它。
- **hashcalc**：算單一路徑的 `hash_mixed`，當初拿來對 smallkey 檔案在 pak 裡的雜湊。依賴旁邊的 `../ree-pak-rs/ree-pak-core`，要編譯得先把 ree-pak-rs 放到旁邊。
- **REE.PAK.Tool**：只留了程式和 `Projects/RE4_*.list`（RE4 的檔案路徑清單，unpack 時把雜湊轉回檔名要用）。其他遊戲的清單約 380 MB，用不到沒有複製。因為上游沒有授權，不能放進公開 repo；本機這份就是備份。
