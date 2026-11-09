# Haggle Hint（議價提示）— 巫師3 次世代版腳本模組

接獵魔委託、跟委託人用拉桿談報酬時，畫面跳出一則提示，直接告訴你**委託人最多願意付多少**，外加底價、拉桿上限和對方剩下的耐心。
只顯示資訊，不改議價結果、不改耐心。

## 原版怎麼議價

全部在 `game/gui/hud/modules/hudModuleDialog.ws` 的 `CR4HudModuleDialog`：

1. 劇情呼叫 `NegotiateMonsterHunt` → `OpenMonsterHuntNegotiationPopup`，底價 = 這筆報酬的 `gold`。
2. 第一次開（`anger == 0`）時擲骰：
   - `maxMult` = 0.35～0.5 隨機，拉桿上限 = 底價 × (1 + maxMult)。
   - `NPCsPrettyClose` = 1 + (0.2～0.7 隨機) × maxMult → **出價 ≤ 底價 × 這個倍率就成交**。
   - `NPCsTooMuch` = 再往上 0.3 × maxMult，超過算「太多」。
   - 劇情標記「一定成功」的委託，拉到上限也會成交。
3. 出價後（`DialogueSliderDataPopupResult`）：
   - 成交 → 怒氣歸零。
   - 「差一點」→ 怒氣 +10～20；「太多」→ 怒氣 +40～60。
   - 怒氣到 100 → 委託人翻臉，只拿底價。
4. 怒氣沒歸零前重開拉桿，**不會重擲**，同一組門檻繼續用，所以提示在重試時一樣準。

## 這個模組做什麼

- `@wrapMethod(CR4HudModuleDialog) OpenMonsterHuntNegotiationPopup`：原版先跑完（門檻已擲好、拉桿已開），再讀 `NPCsPrettyClose`、`maxHaggleValue`、`anger`，用原版通知框（`ShowNotification`）顯示：
  ```
  委託人最多願意付 XXX 克朗
  底價 YYY，拉桿上限 ZZZ
  耐心剩 NN/100（差一點 -10~20，太多 -40~60）
  ```
  最多願意付 = `FloorF(NPCsPrettyClose × 底價)`，跟原版成交判定用同一個式子，是精確值，不是估計。
- `@wrapMethod(CR4HudModuleDialog) OpenLowerPriceNegotiationPopup`：反過來「殺價」的拉桿（少數劇情），顯示對方最低肯降到多少。不想要可把 `HaggleHint_ShowReverse` 改成 `false`。

## 檔案

- `modHaggleHint/content/scripts/local/hagglehint.ws`：全部程式。提示停留時間（`HaggleHint_Duration`，毫秒）寫在檔案開頭。

## 相容性

- `modAutoLootASremaster` 整份覆寫了 `r4guimanager.ws`、`popups/overlayPopup.ws`，但 `ShowNotification(messageText, duration, queue)` 跟原版一樣。
- `modzzz_sharedutils` 對 `CR4HudModuleDialog` 只包了 `OnDialogOptionSelected`／`OnDialogOptionAccepted` 和加欄位，跟這裡不同方法。
- `modrandom_encounters_reworked` 的議價是 `CR4HudModuleDialog` 的子類別，只覆寫 `DialogueSliderDataPopupResult`，不會經過這裡，RER 自己的懸賞／委託拉桿不會出提示。
- 沒有任何模組覆寫 `hudModuleDialog.ws`。

## 已知限制

- 只對原版 `OpenMonsterHuntNegotiationPopup`／`OpenLowerPriceNegotiationPopup` 有效。
- 提示是一般通知框，停留時間到就消失，拉桿操作中不會一直顯示。
- 報酬是物品時（極少數）顯示「最多願意給 N 個」。

## 安裝

把 `modHaggleHint` 整個資料夾放進遊戲目錄的 `mods/`，重開遊戲。

## 解除安裝

刪掉 `mods/modHaggleHint`。不會寫入存檔。
