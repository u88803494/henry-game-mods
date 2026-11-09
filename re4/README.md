# Resident Evil 4 (2023 Remake)

Platform: **Mac App Store** native build (not Steam/Windows), which rules out
the whole Fluffy Mod Manager / REFramework ecosystem — that's Windows-only.

平台是 **Mac App Store** 原生版(不是 Steam/Windows),所以 Windows 那套
Fluffy Mod Manager / REFramework 工具鏈完全用不上。

## Mod manager situation

[Jacob Mod Manager](https://github.com/Spix3/Jacob-Mod-Manager) (formerly
Mac Mod Manager) is the Mac-native option. Its free tier can only enable
**one top-level mod package at a time** — multiple mods need the paid tier.

[Jacob Mod Manager](https://github.com/Spix3/Jacob-Mod-Manager)(前身
Mac Mod Manager)是 Mac 原生的模組管理器。免費版一次只能啟用**一個頂層
模組包**,要同時套用多個模組得付費解鎖。

### Workaround: patch pak chaining

RE Engine natively supports chained override paks next to the base archive:

```
re_chunk_000.pak              # base game data
re_chunk_000.pak.patch_001.pak  # Jacob Mod Manager writes this slot
re_chunk_000.pak.patch_002.pak  # we add more slots by hand
re_chunk_000.pak.patch_003.pak  # ...
```

Each `patch_NNN.pak` only needs to contain the *files it changes* — the
engine resolves a requested path by walking the chain from the highest
patch number down to the base, so a small patch pak overriding one file
doesn't require touching or rebuilding the multi-GB base pak at all. This
lets Jacob Mod Manager keep owning `patch_001.pak` (its one free slot)
while additional mods get layered in as `patch_002.pak`, `patch_003.pak`, …
built independently, without needing Jacob Mod Manager's paid tier.

遊戲引擎原生支援在 base pak 旁邊疊加一串 override pak(見上方檔名)。引擎解
析某個路徑時會從最高編號的 patch 往下找到 base,所以一個只蓋過單一檔案的小
patch pak,完全不需要動到或重建那個幾 GB 的 base pak。這讓 Jacob Mod
Manager 繼續佔用它唯一的免費插槽(`patch_001.pak`),而我們額外的模組各自獨
立建成 `patch_002.pak`、`patch_003.pak`……疊上去,不用解鎖 Jacob Mod
Manager 的付費版。

### Tooling

- **[ree-pak-rs](https://github.com/eigeen/ree-pak)** (Rust) — builds/reads
  RE Engine KPKA `.pak` containers. Compiled locally as `ree-pak-cli`.
- **[REMSG_Converter](https://github.com/dtlnor/REMSG_Converter)** (Python,
  cross-platform) — converts the game's `.msg.NN` text tables to/from
  txt/json/csv. Replaces the Windows-only `REngine_msg_Tool.exe` that the
  Fluffy-based workflow would otherwise need.

## Mods

| 模組 | 狀態 (2026-10-04) |
|---|---|
| **kar98k-skin** — 武器外觀 | 已在 Jacob 的 `patch_001.pak` 內。腳本尚未搬進這個 repo。 |
| **smallkey** — 小鑰匙兌換 | 目前不在遊戲資料夾內(`patch_002` 空缺)。玩家回報會導致遊戲進不去,待修。 |
| **tw-ashley-name** — 譯名修正 | 已驗證生效。遊戲內 Ashley 的繁中譯名由「艾殊莉」改為「愛旭莉」。 |

### tw-ashley-name 做法

- 來源:`re_chunk_006.pak`(358 個 `_chainsaw` message 檔)與 `re_chunk_008.pak`(16 個 DLC message 檔)。這個 Mac 版的 message 檔不在 `re_chunk_000`,要用 `ree-pak-cli unpack -f` 依路徑過濾。
- 解碼與回寫:`REMSG_Converter`,`-m csv -n` 解出(含英文與繁中欄位),修改後用 `-i <msg> -e <csv> -m csv` 產生 `.msg.22.new`。
- 只改 `TraditionalChinese` 欄位,61 個檔案共 234 處「艾殊莉」→「愛旭莉」。改完再解回去驗證,列數一致、無殘留。
- 封裝:`ree-pak-cli pack -i <staging> -o re_chunk_000.pak.patch_00N.pak`,staging 路徑需保留 `natives/mac/...` 結構。

## Patch 編號(重要)

- 把翻譯修正放在 `patch_003.pak`(Jacob 的 `patch_001` 之後、空缺的 `patch_002` 之後)時,遊戲**沒有載入**,章節字幕仍是舊譯名。
- 同一個 pak 改名為 `patch_002.pak` 後**生效**。
- 推論:引擎依編號連續載入,遇到缺口就停止,後面的 patch 被忽略。目前只驗證過 `001` + `002` 的組合,還沒測過 `002` 存在時 `003` 是否也能生效。
- 修改 `patch_001` 之前要先關閉遊戲,Jacob 會拒絕在遊戲執行時改動。

## Status

**Scaffold only — the actual pipeline and build scripts live on a different
machine right now and haven't been moved into this repo yet.** Everything
above (patch pak chaining mechanism, tool choices, what's been built so far)
is reported secondhand from a parallel Claude session working directly on
the Mac with the real game install and a working Rust/Python toolchain —
it has confirmed the Kar-98K + small-key two-layer chain builds and deploys.
The translation fix (tw-ashley-name) was built and verified in this session
directly against the installed game on the same Mac, and is the only item
below whose in-game result has been confirmed. Everything else still needs
an in-game check.

**目前只有架子,還沒有東西——實際的 pipeline 跟 build script 現在在另一台機
器上,還沒搬進這個 repo。**上面寫的內容(patch pak 疊加機制、工具選擇、目前
做到哪)全部是另一個直接在那台 Mac 上操作(有真正的遊戲安裝和 Rust/Python
環境)的 Claude session 轉述回來的——那邊已經確認 Kar-98K + 小鑰匙兩層疊加
能建置、能部署,但玩家本人還沒進遊戲實測,譯名修正已在遊戲內驗證生效(見上方「Patch 編號」)。這個 repo
這邊完全沒有獨立驗證過。

2026-10-26: moved in before uninstalling the game. There turned out to be no
build scripts — everything had been run by hand — so `mods/<name>/` holds the
pak outputs (gitignored) plus a README each, and the tools went into
[`tools/`](tools/).

2026-10-26:移除遊戲前搬進來了。結果當初根本沒有 build script(全部是手動
一步步跑的),所以 `mods/<name>/` 放的是 pak 成品(`.gitignore` 排除)加各自
的 README,工具放在 [`tools/`](tools/)。
