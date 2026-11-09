# Horde Aliases（modHordeAliases）

在除錯主控台（`~`）打短指令，在傑洛特周圍叫出一群敵對的怪。

## 指令

每個指令都可以加數量，例如 `wh(20)`；不加就用預設值。

| 指令 | 叫出 | 預設數量 |
|---|---|---|
| `wh` | 狂獵 | 10 |
| `ww` | 狼人 | 10 |
| `tr` | 巨魔 | 10 |
| `fi` | 魔鬼 | 10 |
| `cy` | 獨眼巨人 | 10 |
| `gi` | 冰巨人 | 10 |
| `gr` | 獅鷲獸 | 10 |
| `wy` | 飛龍 | 10 |
| `ek` | 伊米拉 | 10 |
| `kt` | 卡塔坎 | 10 |
| `br` | 布魯克薩 | 10 |
| `les` | 樹精（`le` 跟原版變數撞名，所以用 `les`） | 10 |
| `gar` | 石像鬼 | 10 |
| `go` | 魔像 | 10 |
| `de` | 迪拉夫 | 10 |
| `wit` | 獵巫人 | 15 |
| `ren` | 叛變騎士 | 30 |
| `boss` | 狂獵 8 + 狼人 4 + 巨魔 4，混在一起出現 | — |
| `kk` | 停掉還沒出現的波次，清掉這個模組叫出來的所有怪 | — |

## 行為

- 怪分波出現：每 2 秒來 1～3 隻，出現在 15～25 公尺外、可以走到的地面。
- 等級設成跟傑洛特一樣（`HordeAliases_MatchPlayerLevel()` 改 `false` 就用原本模板的等級）。
- 叫出來的怪都掛 `HordeAliases_Entity` 標籤，`kk` 只清這些，不會動到任務 NPC 或 RER 自己生的怪。
- 沒有 RER 的戰利品、懸賞、獎盃，就是單純開打。

## 為什麼不呼叫 RER

第一版直接呼叫 RER 的 `RER_HordeRequest` 等類別，結果編譯失敗（`Unknown type 'CreatureType'`）。RER 在遊戲裡跑的是 `precompiled.rsblob`，資料夾裡的 `.ws` 原始碼不會被編譯，所以其他模組看不到它的類別和列舉。現在改用原版的 `theGame.CreateEntity` 自己生怪，模板路徑抄自 RER 原始碼的 `bestiary/entries/*.ws`、`bestiary/human_entries/*.ws`，跟 RER 完全獨立。

舊版備份：`../../backup/2026-11-08-rer-aliases-disabled/`。

安裝：把 `modHordeAliases` 複製到遊戲的 `mods/`。移除：刪掉那個資料夾。改完要重開遊戲。
