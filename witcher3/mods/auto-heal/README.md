# Auto Heal（自動補血＋自動昆恩＋自動煎藥）— 巫師3 次世代版（PC v4.x / 5.x）腳本模組

血量低時自動吃東西，血量很低時再自動喝燕子藥水；戰鬥中自動補昆恩；指定的煎藥效果沒了就補喝。

## 功能

每 1 秒檢查一次，條件都符合才動作：

1. **血量 < 50%** → 吃一份食物／飲料（`edibles` 類別）。
   - 身上已有食物或飲料的回血效果（WellFed / WellHydrated）時不吃。
   - 跳過酒類（會加毒性、會醉）、任務物品、特殊道具（洗點藥水、狼時、伊勒瑞斯橡實等）。
   - 優先挑品質高的；品質相同時挑數量多的。
2. **血量 < 35%** → 另外喝一瓶燕子（Swallow 1/2/3，優先高等級）。
   - 已有燕子效果時不喝；空瓶不喝。
   - 喝下去後毒性會到「毒性傷害門檻」（基本 50%，有技能會更高）就不喝。
3. **戰鬥中身上沒有昆恩** → 自動放一次一般昆恩（點按，不是按住的主動護盾）。
   - 只在戰鬥中、沒在攻擊／翻滾／施法、耐力夠、法印沒被鎖時才放，至少間隔 4 秒。
   - 做法跟按下施法鍵一樣（`SetupCombatAction(EBAT_CastSign)`），會播施法動作、扣耐力。
   - 施法前暫時把選中的法印切成昆恩，放出去（或等 3 秒）後切回原本選的法印。
4. **煎藥效果沒了** → 自動補喝，每 10 秒檢查一次。
   - 依順序維持一種：翼手龍（每打中一下攻擊力 +1%，被打到歸零）→ 女夜魔（戰鬥中每 2 秒攻擊力 +1%，最多 +30%）→ 卡塔卡恩（暴擊率 +10%）→ 血魔（打中回血）。毒性只放得下一種，所以實際上是喝第一個有瓶子的。
   - 隨機池（`AutoDecoction_InRandomPool`）目前是空的，需要時再加。
   - 喝下去時用跟 AutoLoot 撿東西一樣的提示框（原版 `ShowNotification`，排隊不蓋掉撿東西的框）顯示煎藥名稱，下一行黃字是打法，例如「繞到敵人背後打，暴擊傷害更高」（`AutoDecoction_Tip`），停留 6 秒。吃食物、喝燕子仍是左上角的短訊息。
   - 一次只喝一種，下一種等下次檢查（重新讀毒性）。
   - 毒性檢查：喝下去後要再留 15% 毒性上限給燕子（`AutoHeal_SwallowReserve`），不夠就不喝，所以毒性上限不夠時可能只維持得了一種。
   - 不限戰鬥中，平常也會補。
   - **裝上「癮頭」突變時自動改成「盡量喝」**（`AutoHeal_EuphoriaMode`，偵測 `EPMT_Mutation10`，換回其他突變就恢復上面的做法）：
     - 依序維持血魔 → 卡塔卡恩 → 巨魔 → 翼手龍（`AutoDecoction_EuphoriaPriority`）。每瓶煎藥鎖 50 毒性、效果結束前不退；毒性上限 213（耐性 3 級、沒學代謝控制）剛好放 4 瓶，所以只列 4 種。女夜魔 2026-11-04 拿掉，換巨魔固定喝。
     - 毒性只看遊戲的上限，不管傷害門檻；喝煎藥時只保留 5% 上限給燕子（`AutoHeal_EuphoriaSwallowReserve`，巨魔回血已抵銷毒性扣血），燕子和雷霆可以用到滿。
     - **只在戰鬥中才喝**（`AutoDecoction_EuphoriaCombatOnly`），平常走路不喝，省煎藥次數。每 1 秒檢查一次（`AutoDecoction_EuphoriaCheckInterval`），開打時缺的煎藥**同一次全部喝完**（每喝一瓶重新讀毒性，最多 `AutoDecoction_EuphoriaMaxPerCheck` 瓶），不用一瓶一瓶等。
4b. **快沒氣時自動喝殺人鯨** → 「氣息」條低於 40%（`AutoBreath_Threshold`）而且身上沒有殺人鯨效果時喝一瓶，至少間隔 3 秒。
   - 潛水和毒氣扣的是同一條 `BCS_Air`，殺人鯨提高氣息上限，兩種情況都有用。
   - 這一項在潛水時也會動作（其他功能潛水時都停），只要遊戲允許用快捷欄。
5. **晚上自動喝貓（夜視）**，預設關閉（`AutoCat_Enabled`）→ 開啟時跟煎藥同一次檢查，這次沒喝煎藥、遊戲時間是晚上、身上沒有貓的效果時，喝最高等級的貓。
   - 一樣要留 15% 毒性給燕子。戶外的夜晚喝了畫面只會變灰，所以預設關掉，進洞穴再自己喝。
6. **血量 < 25%** → 喝白色拉法達煎藥（瞬間回大量血，優先高等級），至少間隔 15 秒。
   - 救命用，不管毒性傷害門檻，只受遊戲本身的毒性上限限制；喝了這一次就不再喝燕子。
   - 非戰鬥時門檻降到 10%（`AutoRaffard_OutOfCombatThreshold`），只防摔傷、中毒、燃燒；戰後殘血靠吃東西，免得殘留毒性讓下一場的癮頭煎藥少喝一瓶。
7. **進洞穴自動舉燈** → 進到「室內而且不在城鎮裡」的地方（洞穴、地窖、地下城）時舉起照明一次：背包有**蠟燭燈**（`Oil Lamp`，只照前方）就舉蠟燭燈，沒有才舉火炬；離開時若是模組舉的就收起來。
   - 戰鬥中、游泳、劇情鎖定時不舉；在洞裡自己收起來，就等下次進洞才再舉。
   - 戰鬥開始前手上有火把、戰鬥中被收掉（拔劍時遊戲會自動收），離開戰鬥 2 秒後還在洞裡就再舉一次（`AutoTorch_AfterCombatDelay`）。不在戰鬥中時火把不見了，一律當成自己收的。
   - 做法跟按下使用道具鍵一樣：暫時把選中的道具換成火炬，火炬拿到手（或等 5 秒）後換回原本選的道具。
8. **打王時自動喝雷霆**（`AutoThunderbolt_Enabled`）→ 戰鬥中有王、身上沒有雷霆效果時，喝最高等級的雷霆（攻擊力提升），效果沒了就補喝。
   - 王的判斷跟遊戲本身一樣：劇情首領戰（出現首領血條）、懸賞委託的目標、帶「首領」能力的敵人。
   - 只看毒性傷害門檻，不保留給燕子的 15%；毒性不夠時血量危急改喝白色拉法達。
9. **走到磨刀石／護甲台旁邊自動強化** → 一走進可以互動的範圍，就跟按了互動鍵一樣套上武器強化／護甲強化（`autorepair.ws`）。
   - 已經有效果時也會重新套一次（刷新持續時間），但只有原本沒效果時才跳「已強化」的訊息和音效。
   - 呼叫遊戲本身的 `AddRepairObjectBuff`，數值、持續時間都照原版。
10. 冷卻時間：吃東西至少間隔 10 秒，喝藥至少間隔 20 秒。
11. 用掉東西時，畫面左上角會跳出「自動使用：物品名稱」。

以下情況不動作：過場動畫／對話、開著選單、暫停／黑畫面、拳鬥（含拳鬥小遊戲）、
潛水、遊戲禁止使用快捷欄（劇情鎖定）、扮演希里時、角色已死亡。

吃喝都是呼叫遊戲本身的 `ConsumeItem` / `DrinkPreparedPotion`，跟手動從快捷欄使用一樣：
回血效果、毒性、技能加成、音效都照遊戲原本的規則。

## 調整數值

全部寫在 `modAutoHeal/content/scripts/local/autoheal.ws` 最上面：

| 函式 | 預設 | 說明 |
|---|---|---|
| `AutoHeal_CheckInterval` | 1.0 | 檢查間隔（秒） |
| `AutoHeal_EatThreshold` | 0.50 | 血量低於多少吃東西 |
| `AutoHeal_PotionThreshold` | 0.35 | 血量低於多少喝燕子 |
| `AutoHeal_EatCooldown` | 10.0 | 吃東西最短間隔（秒） |
| `AutoHeal_PotionCooldown` | 20.0 | 喝藥最短間隔（秒） |
| `AutoHeal_SkipEatIfFoodBuff` | true | 已有食物回血效果時不吃 |
| `AutoHeal_RespectToxicityThreshold` | true | 不讓毒性超過傷害門檻 |
| `AutoHeal_MessagePrefix` | "自動使用：" | 提示文字（若顯示成亂碼改成英文） |
| `AutoQuen_Enabled` | true | 戰鬥中自動放昆恩 |
| `AutoQuen_Cooldown` | 4.0 | 自動昆恩最短間隔（秒） |
| `AutoQuen_RestoreTimeout` | 3.0 | 等施法多久後切回原本的法印（秒） |
| `AutoDecoction_Enabled` | true | 自動補喝煎藥 |
| `AutoDecoction_FixedPriority` | 翼手龍 1、女夜魔 2、卡塔卡恩 3、血魔 4 | 固定維持的煎藥與順序（0 不在固定名單；用遊戲內部物品名稱） |
| `AutoDecoction_InRandomPool` | （空） | 隨機那一格的候選 |
| `AutoDecoction_Tip` | 每種一句 | 喝下去時顯示的打法提示 |
| `AutoDecoction_TipDuration` | 6.0 | 煎藥提示框停留秒數 |
| `AutoDecoction_CheckInterval` | 10.0 | 檢查煎藥（和貓）的間隔（秒） |
| `AutoDecoction_EuphoriaPriority` | 血魔 1、卡塔卡恩 2、巨魔 3、翼手龍 4 | 裝癮頭時維持的煎藥與順序 |
| `AutoDecoction_EuphoriaHealThreshold` | 0.40 | `AutoDecoction_EuphoriaHealOnly` 列的煎藥要血量低於多少才喝（目前沒有列任何煎藥） |
| `AutoHeal_EuphoriaSwallowReserve` | 0.05 | 裝癮頭時喝煎藥保留給燕子的毒性 |
| `AutoDecoction_EuphoriaCombatOnly` | true | 裝癮頭時只在戰鬥中喝煎藥 |
| `AutoDecoction_EuphoriaCheckInterval` | 1.0 | 裝癮頭時檢查煎藥的間隔（秒） |
| `AutoDecoction_EuphoriaMaxPerCheck` | 5 | 裝癮頭時一次檢查最多連喝幾瓶 |
| `AutoHeal_SwallowReserve` | 0.15 | 自動喝煎藥／貓時，保留給燕子的毒性（佔上限的比例） |
| `AutoCat_Enabled` | false | 晚上自動喝貓 |
| `AutoRaffard_Threshold` | 0.25 | 血量低於多少喝白色拉法達煎藥 |
| `AutoRaffard_Cooldown` | 15.0 | 白色拉法達最短間隔（秒） |
| `AutoTorch_Enabled` | true | 進洞穴自動舉燈 |
| `AutoTorch_PreferredLight` | `'Oil Lamp'` | 優先舉的照明（蠟燭燈） |
| `AutoTorch_FallbackLight` | `'Torch'` | 沒有蠟燭燈時改舉的照明（火炬） |
| `AutoThunderbolt_Enabled` | true | 打王時自動喝雷霆 |
| `AutoBreath_Enabled` | true | 快沒氣時自動喝殺人鯨 |
| `AutoBreath_Threshold` | 0.40 | 氣息低於多少喝殺人鯨 |
| `AutoTorch_RestoreTimeout` | 5.0 | 等火把拿到手多久後換回原本選的道具（秒） |
| `AutoTorch_AfterCombatDelay` | 2.0 | 戰鬥中被收掉的火把，離開戰鬥幾秒後再舉（秒） |

改完存檔，下次開遊戲會重新編譯。

## 安裝

把 `modAutoHeal` 整個資料夾放進遊戲目錄的 `mods/` 底下。
只用次世代的註解語法（`@wrapMethod` / `@addMethod` / `@addField`），
不含任何原版 `.ws` 檔案的完整複本，所以不會跟 AutoLoot 之類覆蓋整份檔案的模組衝突。

掛的點：

- `@wrapMethod(CR4Player) OnSpawned` — 讀檔／新遊戲時啟動計時器。
- `@addMethod(CR4Player) timer AutoHeal_Tick` — 每秒檢查一次。
- `@addMethod(CR4Player) AutoTorch_Update`、`AutoTorch_Raise` — 進出洞穴、打完架時舉／收火把（要用到 `selectedItemId` 等 CR4Player 的欄位）。
- `@wrapMethod(W3ItemRepairObject) OnAreaEnter` — 走進磨刀石／護甲台範圍時自動強化（`autorepair.ws`）。
- `@addField(CR4Player)` 十五個欄位 — 記錄上次吃／喝／放昆恩／檢查煎藥／喝拉法達的時間、要切回的法印，和火把的狀態（含戰鬥前有沒有拿著、是不是被戰鬥收掉）。

## 解除安裝

刪掉遊戲目錄下的 `mods/modAutoHeal` 資料夾即可。不會寫入存檔，移除後存檔照常可讀。
