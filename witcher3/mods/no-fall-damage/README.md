# No Fall Damage（modNoFallDamage）

傑洛特從任何高度掉下來都不扣血、不會摔死。

- 包住 `CR4Player.ApplyFallingDamage`，一律回傳 0。一般落地、滑坡、布娃娃落地、`WhenFallen` 都經過這個函式，所以全部擋住；回傳 0 時落地動作也會跟沒受傷一樣。
- 只有 `@wrapMethod`，不帶原版 `.ws`。AutoLoot 覆蓋了整份 `r4Player.ws`，包裝會套在它上面，不衝突。
- 擋不到：少數任務在懸崖、深淵底下放的「碰到就死」觸發區，那不是摔落傷害。
- 想暫時恢復原版：把 `NoFallDamage_Enabled()` 改成 `false`。

安裝：把 `modNoFallDamage` 複製到遊戲的 `mods/`。移除：刪掉那個資料夾。改完都要重開遊戲。
