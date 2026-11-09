# Roach Summon（蘿蔔一叫就到）— 巫師3 次世代版腳本模組

吹口哨叫蘿蔔，她卻站在原地不動（隔著河、懸崖、圍籬，找不到路）時，把她傳送到傑洛特身後、鏡頭看不到的地方，讓她馬上跑過來。
蘿蔔找得到路、正常跑過來的時候，完全跟原版一樣。

## 原版怎麼叫馬

1. `CPlayerInput.OnCommSpawnHorse`：先檢查 `EIAB_CallHorse` 沒被劇情／戰鬥動作鎖住、不在室內、不在空中，才呼叫 `CR4Game.OnSpawnPlayerHorse`。
2. `CR4Game.OnSpawnPlayerHorse` 分兩種：
   - 蘿蔔不存在／死了／距離超過 40 公尺／看不到且超過 30 公尺 → 呼叫原生的 `SummonPlayerHorse(true, …)`，直接在身後安全點生出來。
   - 其他情況（30–40 公尺內、看得到）→ 只對她送 `HorseSummon` 事件，讓她**自己跑過來**。
3. 第二種情況要靠尋路。中間隔著河或懸崖、導航網格不通時，她就站著不動，或在原地鬼打牆。這就是「叫了不來」的原因。

## 這個模組做什麼

- `@wrapMethod(CR4Game) OnSpawnPlayerHorse`：原版邏輯照跑，跑完才開始每 0.5 秒看一次蘿蔔有沒有越來越近。
- **一叫就瞬移**（2026-11-08 起預設，`RoachSummon_Immediate`）：吹口哨時蘿蔔在 14 公尺外，就直接傳送到附近，不等她跑。
- 判定卡住（瞬移失敗或關掉瞬移時的後備）：叫完 2 秒後，連續 1.5 秒沒有靠近至少 1.5 公尺；或者 8 秒後還在 19 公尺外。
- 卡住就傳送：在**鏡頭背後** 14 公尺（找不到再試 8.4 公尺、偏左右各角度）找導航網格上的點，條件是：
  - 跟傑洛特高度差 4 公尺內；
  - 從那個點到傑洛特有一條直線可走（`NavigationLineTest`）；
  - 比蘿蔔現在的位置至少近 2 公尺（不會越傳越遠）。
  找到就把她傳過去，再送一次原版的 `HorseSummon` 讓她跑完最後一段。找不到合適的點就什麼都不做。
- 已經騎上馬、上船／飛行坐騎、進到室內、過場動畫或對話開始、蘿蔔已在 8 公尺內 → 停止觀察，不傳送。

不改劇情、不改存檔、不碰任何原版 .ws，也不影響任務腳本直接叫馬（任務走 `SummonPlayerHorse`，不經過這裡）。

## 檔案

- `modRoachSummon/content/scripts/local/roachsummon.ws`：全部程式。距離、秒數都寫在檔案開頭的設定函式，想調直接改數字。

## 相容性

- `modAlwaysFullExp` 整份覆寫了 `r4Game.ws`，但裡面的 `OnSpawnPlayerHorse` 跟原版一模一樣，用 `@wrapMethod` 包得到。
- `modFlyingMountsCore` 包了 `CPlayerInput.OnCommSpawnHorse`，騎飛行坐騎時直接吃掉叫馬鍵，根本不會走到這裡。它自己吹口哨只發動畫事件，不會呼叫 `OnSpawnPlayerHorse`。
- `modAutoLootASremaster` 覆寫的 `r4Player.ws`、`modUltraGore2RMSTR` 覆寫的 `npc.ws` 裡，用到的函式（`GetHorseWithInventory`、`IsInInterior`、`GetHorseComponent`）都還在、簽名沒變。

## 已知限制

- 關掉 `RoachSummon_Immediate` 的話，蘿蔔需要 1.5–2 秒才會被判定卡住，不是一叫就瞬移。
- 「鏡頭看不到」是用鏡頭朝向的反方向推算的，不是真的做可見度檢查；鏡頭貼著牆或地形很亂時，偶爾可能看到她冒出來。
- 直線可走檢查用的是人的導航網格，不保證馬一定走得過（例如很窄的小橋）。
- 傑洛特一直往遠離蘿蔔的方向跑，也會被當成「沒靠近」而傳送。

## 安裝

把 `modRoachSummon` 整個資料夾放進遊戲目錄的 `mods/`，重開遊戲。

## 解除安裝

刪掉 `mods/modRoachSummon`。不會寫入存檔。
