# Fast Travel Anywhere（隨處快速旅行）— 巫師3 次世代版腳本模組

不用走到路標，打開世界地圖就能直接快速旅行到任何已發現的路標、港口。

## 做法

遊戲本身就有這個開關：`CCommonMapManager.DBG_AllowFT`（主控台指令 `AllowFT(true)` 也是開它），
地圖選單 `OnStaticMapPinUsed` 只要看到它是開的，就跳過「必須站在路標旁」的檢查。
這個開關不會寫進存檔，所以用 `@wrapMethod(CR4Player) OnSpawned` 在每次讀檔／新遊戲時打開。

劇情鎖住快速旅行的時候（`EIAB_FastTravel`、跨地區的 `EIAB_FastTravelGlobal`）照樣不能傳，跟原版一樣。

## 安裝

把 `modFastTravelAnywhere` 整個資料夾放進遊戲目錄的 `mods/`。

## 解除安裝

刪掉 `mods/modFastTravelAnywhere`。不會寫入存檔。
