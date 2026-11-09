// ============================================================================
// Auto Heal (modAutoHeal) - Witcher 3 next-gen (4.x / 5.x) annotation mod
// Automatically eats food / drinks Swallow when Geralt's health is low.
// Uses only @wrapMethod / @addMethod / @addField; ships NO vanilla .ws copy.
// Uninstall: delete the mods/modAutoHeal folder.
// ============================================================================

// ---------------------------------------------------------------------------
// Settings (edit these). WitcherScript has no global constants, so each
// setting is a tiny global function.
// ---------------------------------------------------------------------------

// Check interval in seconds.
function AutoHeal_CheckInterval() : float		{ return 1.0; }

// Eat food / drink when health is below this fraction (0.50 = 50%).
function AutoHeal_EatThreshold() : float		{ return 0.50; }

// Also drink a Swallow when health is below this fraction (0.35 = 35%).
function AutoHeal_PotionThreshold() : float		{ return 0.35; }

// Minimum seconds between two automatic food/drink uses.
function AutoHeal_EatCooldown() : float			{ return 10.0; }

// Minimum seconds between two automatic Swallow uses.
function AutoHeal_PotionCooldown() : float		{ return 20.0; }

// true = do not eat while a food/drink regen buff (WellFed / WellHydrated) is active.
function AutoHeal_SkipEatIfFoodBuff() : bool	{ return true; }

// true = never let toxicity reach the toxicity-damage threshold by auto-drinking.
function AutoHeal_RespectToxicityThreshold() : bool	{ return true; }

// Text shown before the item name. Change to e.g. "Auto-used: " if the
// Chinese text shows up garbled in game.
function AutoHeal_MessagePrefix() : string		{ return "自動使用："; }

// true = cast (tap) Quen automatically in combat when no Quen shield is up.
function AutoQuen_Enabled() : bool				{ return true; }

// Minimum seconds between two automatic Quen attempts.
function AutoQuen_Cooldown() : float			{ return 4.0; }

// Seconds to wait for the cast before switching the selected sign back anyway.
function AutoQuen_RestoreTimeout() : float		{ return 3.0; }

// true = keep the decoctions below active (re-drink when the effect runs out).
function AutoDecoction_Enabled() : bool			{ return true; }

// Decoctions always kept active, by priority (1 = first; 0 = not fixed).
// Item names come from the game's item xml.
function AutoDecoction_FixedPriority(itemName : name) : int
{
	switch(itemName)
	{
		case 'Mutagen 10':	return 1;	// 翼手龍煎藥: +1% attack power per hit, no cap, resets when hit
		case 'Mutagen 14':	return 2;	// 女夜魔煎藥: +1% attack power per 2 s in combat, max +30%
		case 'Mutagen 1':	return 3;	// 卡塔卡恩煎藥: +10% crit chance
		case 'Mutagen 7':	return 4;	// 血魔煎藥: heal 10% of damage dealt
	}
	return 0;
}

// Euphoria (癮頭) mutation equipped: toxicity raises damage, so instead of one
// decoction under the toxicity-damage threshold, keep as many of these active as
// fit under max toxicity (minus AutoHeal_SwallowReserve), by priority.
function AutoDecoction_EuphoriaPriority(itemName : name) : int
{
	switch(itemName)
	{
		case 'Mutagen 7':	return 1;	// 血魔煎藥: heal 10% of damage dealt
		case 'Mutagen 1':	return 2;	// 卡塔卡恩煎藥: +10% crit chance
		case 'Mutagen 12':	return 3;	// 巨魔煎藥: constant health regen
		case 'Mutagen 10':	return 4;	// 翼手龍煎藥
	}
	return 0;
}

// With Euphoria, these decoctions are held back until health drops below
// AutoDecoction_EuphoriaHealThreshold (in combat). Each decoction locks 50 toxicity
// and max toxicity is 213, so the four above always fill it: nothing is held back.
function AutoDecoction_EuphoriaHealOnly(itemName : name) : bool
{
	return false;	// none: max toxicity (213) fits exactly 4 decoctions, Troll is one of them
}
function AutoDecoction_EuphoriaHealThreshold() : float	{ return 0.40; }

// Toxicity kept free for Swallow while Euphoria is equipped (Troll regen covers
// the toxicity damage, so less is needed than AutoHeal_SwallowReserve).
function AutoHeal_EuphoriaSwallowReserve() : float	{ return 0.05; }

// true = with Euphoria, only drink decoctions once combat starts (saves charges
// and keeps toxicity low while exploring). The fixed one-decoction mode is unaffected.
function AutoDecoction_EuphoriaCombatOnly() : bool	{ return true; }

// Seconds between two decoction checks while Euphoria is equipped. Each check
// drinks every missing decoction at once (up to AutoDecoction_EuphoriaMaxPerCheck).
function AutoDecoction_EuphoriaCheckInterval() : float	{ return 1.0; }
function AutoDecoction_EuphoriaMaxPerCheck() : int	{ return 5; }

// Optional extra slot: when none of these is active, drink a random one of them.
// Empty for now: toxicity only fits one decoction, so the fixed list covers it.
function AutoDecoction_InRandomPool(itemName : name) : bool
{
	return false;
}

// Seconds the decoction notification box stays on screen.
function AutoDecoction_TipDuration() : float	{ return 6.0; }

// How to play while each decoction is active; shown under the item name.
function AutoDecoction_Tip(itemName : name) : string
{
	switch(itemName)
	{
		case 'Mutagen 3':	return "鍊金物品多一次使用次數";
		case 'Mutagen 7':	return "打中就回血，多出手";
		case 'Mutagen 1':	return "暴擊率提升，多用快攻";
		case 'Mutagen 10':	return "連續打中越打越痛，被打到就歸零，專心閃避";
		case 'Mutagen 14':	return "戰鬥越久攻擊力越高";
		case 'Mutagen 11':	return "繞到敵人背後打，暴擊傷害更高";
		case 'Mutagen 2':	return "受到的傷害減少，背包越輕效果越好";
		case 'Mutagen 12':	return "持續回血，抵銷高毒性扣血";
	}
	return "";
}

// Seconds between two decoction checks (they last ~30 min, no need to check every tick).
function AutoDecoction_CheckInterval() : float	{ return 10.0; }

// Fraction of max toxicity kept free for an emergency Swallow when auto-drinking
// decoctions or Cat (0.15 = 15%). Swallow itself may use the whole budget.
function AutoHeal_SwallowReserve() : float		{ return 0.15; }

// true = keep a Cat potion (night vision) active at night (checked with the decoctions).
// Off: outdoors at night it mostly just greys the screen; drink it by hand in caves.
function AutoCat_Enabled() : bool				{ return false; }

// Drink White Raffard's Decoction (instant big heal) when health is below this fraction.
function AutoRaffard_Threshold() : float		{ return 0.25; }

// Minimum seconds between two automatic White Raffard's uses.
function AutoRaffard_Cooldown() : float			{ return 15.0; }

// true = raise a torch on entering a cave / dungeon (interior outside a settlement),
// put it away again on leaving if the mod raised it.
function AutoTorch_Enabled() : bool				{ return true; }

// Light raised in caves: the Oil Lamp (蠟燭燈) if Geralt carries one, otherwise a Torch.
function AutoTorch_PreferredLight() : name		{ return 'Oil Lamp'; }
function AutoTorch_FallbackLight() : name		{ return 'Torch'; }

// Seconds to wait for the torch to spawn before restoring the selected quick slot item.
function AutoTorch_RestoreTimeout() : float		{ return 5.0; }

// Seconds out of combat before raising a torch that combat put away (still in the cave).
function AutoTorch_AfterCombatDelay() : float	{ return 2.0; }

// true = drink Killer Whale (more breath) when the breath bar runs low,
// underwater or in poison gas (both drain the same BCS_Air stat).
function AutoBreath_Enabled() : bool			{ return true; }

// Drink Killer Whale when breath is below this fraction.
function AutoBreath_Threshold() : float			{ return 0.40; }

// true = in a boss fight, keep Thunderbolt (attack power) active, highest tier first.
// Only respects the toxicity-damage threshold: the Swallow reserve is not kept,
// White Raffard's still works as the life-saver.
function AutoThunderbolt_Enabled() : bool		{ return true; }

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

@addField(CR4Player)
var autoHeal_lastEatTime : float;

@addField(CR4Player)
var autoHeal_lastPotionTime : float;

@addField(CR4Player)
var autoQuen_lastTryTime : float;

// Sign that was selected before auto-Quen switched to Quen.
@addField(CR4Player)
var autoQuen_restoreSign : ESignType;

@addField(CR4Player)
var autoQuen_pending : bool;

@addField(CR4Player)
var autoDecoction_lastCheckTime : float;

@addField(CR4Player)
var autoRaffard_lastTime : float;

@addField(CR4Player)
var autoBreath_lastTime : float;

// Torch: whether we were in a cave last tick, whether the mod raised the torch,
// and the quick slot item to select again once the torch is in hand.
@addField(CR4Player)
var autoTorch_wasInCave : bool;

@addField(CR4Player)
var autoTorch_raised : bool;

@addField(CR4Player)
var autoTorch_pending : bool;

@addField(CR4Player)
var autoTorch_restoreItem : SItemUniqueId;

@addField(CR4Player)
var autoTorch_raiseTime : float;

// Torch was in hand on the last tick out of combat / combat put it away
// (raise it again after the fight) / last tick spent in combat.
@addField(CR4Player)
var autoTorch_heldBeforeCombat : bool;

@addField(CR4Player)
var autoTorch_combatStowed : bool;

@addField(CR4Player)
var autoTorch_lastCombatTime : float;

// ---------------------------------------------------------------------------
// Hook: start the repeating timer whenever the player entity spawns
// (new game and every save load).
// ---------------------------------------------------------------------------

@wrapMethod(CR4Player)
function OnSpawned(spawnData : SEntitySpawnData)
{
	wrappedMethod(spawnData);

	autoHeal_lastEatTime = -1000.0;
	autoHeal_lastPotionTime = -1000.0;
	autoQuen_lastTryTime = -1000.0;
	autoQuen_pending = false;
	autoDecoction_lastCheckTime = -1000.0;
	autoRaffard_lastTime = -1000.0;
	autoBreath_lastTime = -1000.0;
	autoTorch_wasInCave = false;
	autoTorch_raised = false;
	autoTorch_pending = false;
	autoTorch_heldBeforeCombat = false;
	autoTorch_combatStowed = false;
	autoTorch_lastCombatTime = -1000.0;
	AddTimer('AutoHeal_Tick', AutoHeal_CheckInterval(), true, , , false, true);
}

// ---------------------------------------------------------------------------
// Timer
// ---------------------------------------------------------------------------

@addMethod(CR4Player)
timer function AutoHeal_Tick(dt : float, id : int)
{
	var witcher : W3PlayerWitcher;
	var hp, now : float;
	var item : SItemUniqueId;
	var drunk : int;

	// Only Geralt (W3PlayerWitcher); Ciri sections are skipped.
	witcher = (W3PlayerWitcher)this;
	if(!witcher)
		return;

	now = theGame.GetEngineTimeAsSeconds();

	// Put the player's own sign back once the auto-Quen cast went through.
	if(autoQuen_pending && (witcher.IsAnyQuenActive() || now - autoQuen_lastTryTime >= AutoQuen_RestoreTimeout()))
	{
		if(witcher.GetEquippedSign() == ST_Quen)
			witcher.SetEquippedSign(autoQuen_restoreSign);
		autoQuen_pending = false;
	}

	// Select the player's own quick slot item again once the torch is in hand.
	if(autoTorch_pending && (GetCurrentlyUsedItemL() || now - autoTorch_raiseTime >= AutoTorch_RestoreTimeout()))
	{
		selectedItemId = autoTorch_restoreItem;
		autoTorch_pending = false;
	}

	// Killer Whale when out of breath. Before AutoHeal_CanAct, which skips diving.
	if(AutoBreath_Enabled() && now - autoBreath_lastTime >= 3.0 && AutoBreath_CanAct(witcher)
		&& !witcher.HasBuff(EET_KillerWhale) && witcher.GetStatPercents(BCS_Air) < AutoBreath_Threshold())
	{
		item = AutoHeal_FindPotion(witcher, EET_KillerWhale, 0.0);
		if(witcher.GetInventory().IsIdValid(item))
		{
			AutoHeal_Notify(witcher, item);
			witcher.DrinkPreparedPotion(EES_Potion1, item);
			autoBreath_lastTime = now;
		}
	}

	if(!AutoHeal_CanAct(witcher))
		return;

	// Torch
	if(AutoTorch_Enabled())
		AutoTorch_Update(now);

	// 0) Quen
	if(AutoQuen_Enabled() && !autoQuen_pending && now - autoQuen_lastTryTime >= AutoQuen_Cooldown()
		&& AutoQuen_ShouldCast(witcher))
	{
		autoQuen_lastTryTime = now;
		autoQuen_restoreSign = witcher.GetEquippedSign();
		if(autoQuen_restoreSign != ST_Quen)
		{
			witcher.SetEquippedSign(ST_Quen);
			autoQuen_pending = true;
		}
		witcher.SetupCombatAction(EBAT_CastSign, BS_Pressed);
	}

	// 0b) Decoctions, then Cat at night (one drink per check so toxicity is re-read;
	// with Euphoria every missing decoction is drunk in the same check)
	if(now - autoDecoction_lastCheckTime >= AutoDecoction_CheckInterval()
		|| (AutoHeal_EuphoriaMode(witcher) && now - autoDecoction_lastCheckTime >= AutoDecoction_EuphoriaCheckInterval()))
	{
		autoDecoction_lastCheckTime = now;
		drunk = 0;
		if(AutoDecoction_Enabled() && AutoDecoction_Refresh(witcher))
		{
			drunk = 1;
			// Euphoria: drink the rest in the same tick. DrinkPreparedPotion adds the
			// buff and toxicity immediately, so each call re-reads both.
			if(AutoHeal_EuphoriaMode(witcher))
			{
				while(drunk < AutoDecoction_EuphoriaMaxPerCheck() && AutoDecoction_Refresh(witcher))
				{
					drunk += 1;
				}
			}
		}
		if(drunk == 0)
		{
			if(AutoCat_Enabled() && theGame.envMgr.IsNight() && !witcher.HasBuff(EET_Cat))
			{
				item = AutoHeal_FindPotion(witcher, EET_Cat, AutoHeal_SwallowReserve());
				if(witcher.GetInventory().IsIdValid(item))
				{
					AutoHeal_Notify(witcher, item, "夜視，暗處看得清楚");
					witcher.DrinkPreparedPotion(EES_Potion1, item);
				}
			}
		}
	}

	// 0c) Thunderbolt in boss fights
	if(AutoThunderbolt_Enabled() && !witcher.HasBuff(EET_Thunderbolt) && AutoHeal_IsBossFight(witcher))
	{
		item = AutoHeal_FindPotion(witcher, EET_Thunderbolt, 0.0);
		if(witcher.GetInventory().IsIdValid(item))
		{
			AutoHeal_Notify(witcher, item, "打王，攻擊力提升");
			witcher.DrinkPreparedPotion(EES_Potion1, item);
		}
	}

	hp = witcher.GetHealthPercents();
	if(hp <= 0 || hp >= AutoHeal_EatThreshold())
		return;

	// 1) Food / drink
	if(now - autoHeal_lastEatTime >= AutoHeal_EatCooldown())
	{
		if(!AutoHeal_SkipEatIfFoodBuff() || (!witcher.HasBuff(EET_WellFed) && !witcher.HasBuff(EET_WellHydrated)))
		{
			item = AutoHeal_FindFood(witcher);
			if(witcher.GetInventory().IsIdValid(item))
			{
				AutoHeal_Notify(witcher, item);
				if(witcher.ConsumeItem(item))
					autoHeal_lastEatTime = now;
			}
		}
	}

	// 2) White Raffard's Decoction (instant heal) when health is very low.
	if(hp < AutoRaffard_Threshold() && now - autoRaffard_lastTime >= AutoRaffard_Cooldown())
	{
		// Life-saver: ignores the toxicity-damage threshold (game's own max still applies).
		item = AutoHeal_FindPotion(witcher, EET_WhiteRaffardDecoction, -1.0);
		if(witcher.GetInventory().IsIdValid(item))
		{
			AutoHeal_Notify(witcher, item);
			witcher.DrinkPreparedPotion(EES_Potion1, item);
			autoRaffard_lastTime = now;
			return;
		}
	}

	// 3) Swallow
	if(hp < AutoHeal_PotionThreshold() && now - autoHeal_lastPotionTime >= AutoHeal_PotionCooldown())
	{
		if(!witcher.HasBuff(EET_Swallow))
		{
			item = AutoHeal_FindPotion(witcher, EET_Swallow, 0.0);
			if(witcher.GetInventory().IsIdValid(item))
			{
				AutoHeal_Notify(witcher, item);
				witcher.DrinkPreparedPotion(EES_Potion1, item);
				autoHeal_lastPotionTime = now;
			}
		}
	}
}

// Raise the torch once when entering a cave (interior outside a settlement),
// and again after a fight that put it away; put it away on leaving if the mod
// raised it. Putting it away by hand inside the cave is respected until the
// next entry.
@addMethod(CR4Player)
function AutoTorch_Update(now : float)
{
	var inCave, holding : bool;
	var held : name;

	inCave = IsInInterior() && !IsInSettlement();
	held = inv.GetItemName(currentlyEquipedItemL);
	holding = IsHoldingItemInLHand() && (held == AutoTorch_PreferredLight() || held == AutoTorch_FallbackLight());

	if(inCave && IsInCombat())
	{
		// Drawing the sword puts the torch away; remember to raise it afterwards.
		if(autoTorch_heldBeforeCombat && !holding)
			autoTorch_combatStowed = true;
		autoTorch_lastCombatTime = now;
	}
	else if(inCave && !autoTorch_wasInCave)
	{
		AutoTorch_Raise(now);
	}
	else if(inCave && autoTorch_combatStowed)
	{
		if(holding)
			autoTorch_combatStowed = false;
		else if(now - autoTorch_lastCombatTime >= AutoTorch_AfterCombatDelay() && AutoTorch_Raise(now))
			autoTorch_combatStowed = false;
	}
	else if(!inCave && autoTorch_raised)
	{
		if(holding)
			HideUsableItem();
		autoTorch_raised = false;
	}

	if(!inCave)
		autoTorch_combatStowed = false;
	if(!IsInCombat())
		autoTorch_heldBeforeCombat = holding;
	autoTorch_wasInCave = inCave;
}

// Raise a torch from the inventory the same way the use-item key does.
// Returns true if the torch is on its way to the hand.
@addMethod(CR4Player)
function AutoTorch_Raise(now : float) : bool
{
	var torches : array<SItemUniqueId>;

	if(autoTorch_pending || IsHoldingItemInLHand() || IsInCombat() || IsSwimming() || !GetBIsInputAllowed()
		|| !IsActionAllowed(EIAB_UsableItem) || IsUsableItemLBlocked())
		return false;

	torches = inv.GetItemsByName(AutoTorch_PreferredLight());
	if(torches.Size() <= 0)
		torches = inv.GetItemsByName(AutoTorch_FallbackLight());
	if(torches.Size() <= 0)
	{
		autoTorch_combatStowed = false;	// nothing to raise, stop retrying
		return false;
	}

	// The game spawns the item from selectedItemId, so select the torch
	// until it is in hand, then restore (see AutoHeal_Tick).
	autoTorch_restoreItem = selectedItemId;
	selectedItemId = torches[0];
	SetPlayerActionToRestore(PATR_Default);
	if(!OnUseSelectedItem())
	{
		selectedItemId = autoTorch_restoreItem;
		return false;
	}
	autoTorch_raised = true;
	autoTorch_pending = true;
	autoTorch_raiseTime = now;
	return true;
}

// ---------------------------------------------------------------------------
// Helpers (global functions, prefixed to avoid name clashes)
// ---------------------------------------------------------------------------

// In combat against a boss, using the same checks the game uses for boss damage
// caps: a quest boss fight (boss health bar), a contract monster, or an enemy
// with the Boss ability.
function AutoHeal_IsBossFight(witcher : W3PlayerWitcher) : bool
{
	var enemies : array<CActor>;
	var i : int;

	if(!witcher.IsInCombat())
		return false;
	if(witcher.GetBossTag() != '')
		return true;

	enemies = witcher.GetHostileEnemies();
	for(i = 0; i < enemies.Size(); i += 1)
	{
		if(!enemies[i] || !enemies[i].IsAlive())
			continue;
		if((W3MonsterHuntNPC)enemies[i] || enemies[i].HasAbility('Boss') || enemies[i].HasAbility('SkillBoss')
			|| enemies[i].GetCharacterStats().HasAbilityWithTag('Boss'))
			return true;
	}
	return false;
}

// Euphoria (癮頭, EPMT_Mutation10) equipped: more toxicity = more damage.
function AutoHeal_EuphoriaMode(witcher : W3PlayerWitcher) : bool
{
	return witcher.GetEquippedMutationType() == EPMT_Mutation10;
}

function AutoHeal_CanAct(witcher : W3PlayerWitcher) : bool
{
	if(!witcher.IsAlive())
		return false;

	if(theGame.IsPaused() || theGame.IsBlackscreen() || theGame.IsFading())
		return false;

	if(theGame.IsDialogOrCutscenePlaying())
		return false;

	if(witcher.IsInNonGameplayCutscene() || witcher.IsInGameplayScene())
		return false;

	if(theGame.GetGuiManager().IsAnyMenu())
		return false;

	// Same gate the game uses for quick-slot food/potion input.
	if(!witcher.IsActionAllowed(EIAB_QuickSlots))
		return false;

	if(witcher.IsFistFightMinigameEnabled() || witcher.IsInCombatFist())
		return false;

	if(witcher.IsDiving())
		return false;

	return true;
}

// Like AutoHeal_CanAct, but allowed while diving (the game lets you drink underwater).
function AutoBreath_CanAct(witcher : W3PlayerWitcher) : bool
{
	if(!witcher.IsAlive())
		return false;

	if(theGame.IsPaused() || theGame.IsBlackscreen() || theGame.IsFading())
		return false;

	if(theGame.IsDialogOrCutscenePlaying() || witcher.IsInNonGameplayCutscene() || witcher.IsInGameplayScene())
		return false;

	if(theGame.GetGuiManager().IsAnyMenu())
		return false;

	return witcher.IsActionAllowed(EIAB_QuickSlots);
}

// Same checks the game's own cast input does (playerInput.ws OnCastSign), plus:
// only in combat, never over an existing Quen, never mid-attack/dodge/cast.
function AutoQuen_ShouldCast(witcher : W3PlayerWitcher) : bool
{
	if(!witcher.IsInCombat())
		return false;

	if(witcher.IsAnyQuenActive())
		return false;

	if(witcher.GetCurrentlyCastSign() != ST_None || witcher.IsInCombatAction())
		return false;

	if(!witcher.GetBIsInputAllowed() || !witcher.IsActionAllowed(EIAB_Signs))
		return false;

	if(witcher.IsSignBlocked(ST_Quen) || !witcher.CanUseSkill(S_Magic_4))
		return false;

	if(!witcher.HasStaminaToUseSkill(S_Magic_4, false))
		return false;

	return true;
}

function AutoHeal_FindFood(witcher : W3PlayerWitcher) : SItemUniqueId
{
	var inv : CInventoryComponent;
	var items : array<SItemUniqueId>;
	var buffs : array<SEffectInfo>;
	var abilities : array<name>;
	var i, score, bestScore, qty, bestQty : int;
	var itemName : name;
	var best : SItemUniqueId;

	inv = witcher.GetInventory();
	items = inv.GetItemsByCategory('edibles');
	best = GetInvalidUniqueId();
	bestScore = -1;
	bestQty = 0;

	for(i = 0; i < items.Size(); i += 1)
	{
		itemName = inv.GetItemName(items[i]);

		// Skip special consumables handled by W3PlayerWitcher.ConsumeItem.
		if(itemName == 'Clearing Potion' || itemName == 'Restoring Potion' || itemName == 'Wolf Hour'
			|| itemName == 'q111_imlerith_acorn' || itemName == 'q704_ft_golden_egg' || itemName == 'mq7023_cake')
			continue;

		if(inv.IsItemQuest(items[i]))
			continue;

		// Alcohol adds toxicity + drunkenness.
		if(inv.ItemHasTag(items[i], 'Alcohol'))
			continue;

		// Must actually give a buff (regen).
		buffs.Clear();
		if(inv.GetItemBuffs(items[i], buffs) <= 0)
			continue;

		abilities.Clear();
		inv.GetItemAbilities(items[i], abilities);
		if(abilities.Contains('FoodEdibleQuality_3') || abilities.Contains('BeverageQuality_3'))
			score = 3;
		else if(abilities.Contains('FoodEdibleQuality_2') || abilities.Contains('BeverageQuality_2'))
			score = 2;
		else if(abilities.Contains('FoodEdibleQuality_1') || abilities.Contains('BeverageQuality_1'))
			score = 1;
		else
			score = 0;

		qty = inv.GetItemQuantity(items[i]);

		if(score > bestScore || (score == bestScore && qty > bestQty))
		{
			best = items[i];
			bestScore = score;
			bestQty = qty;
		}
	}

	return best;
}

// Highest-tier non-empty potion of the given effect (Swallow / Cat / Thunderbolt) that the
// toxicity budget allows, keeping `reserve` of max toxicity free.
function AutoHeal_FindPotion(witcher : W3PlayerWitcher, wanted : EEffectType, reserve : float) : SItemUniqueId
{
	var inv : CInventoryComponent;
	var items : array<SItemUniqueId>;
	var i, tier, bestTier : int;
	var effectType : EEffectType;
	var customAbilityName, itemName : name;
	var best : SItemUniqueId;

	inv = witcher.GetInventory();
	items = inv.GetItemsByTag('Potion');
	best = GetInvalidUniqueId();
	bestTier = -1;

	for(i = 0; i < items.Size(); i += 1)
	{
		if(inv.ItemHasTag(items[i], 'Mutagen'))
			continue;

		effectType = EET_Undefined;
		if(!inv.GetPotionItemBuffData(items[i], effectType, customAbilityName))
			continue;
		if(effectType != wanted)
			continue;

		// Empty bottle (refills on meditation).
		if(inv.SingletonItemGetAmmo(items[i]) <= 0)
			continue;

		if(!AutoHeal_ToxicityAllows(witcher, items[i], effectType, reserve))
			continue;

		itemName = inv.GetItemName(items[i]);
		if(itemName == 'Swallow 3' || itemName == 'Cat 3' || itemName == 'Thunderbolt 3' || itemName == 'White Raffards Decoction 3')
			tier = 3;
		else if(itemName == 'Swallow 2' || itemName == 'Cat 2' || itemName == 'Thunderbolt 2' || itemName == 'White Raffards Decoction 2')
			tier = 2;
		else if(itemName == 'Swallow 1' || itemName == 'Cat 1' || itemName == 'Thunderbolt 1' || itemName == 'White Raffards Decoction 1')
			tier = 1;
		else
			tier = 0;

		if(tier > bestTier)
		{
			best = items[i];
			bestTier = tier;
		}
	}

	return best;
}

// Game's own toxicity check (includes perk cost reductions), plus optionally
// staying below the toxicity-damage threshold minus `reserve` (fraction of max;
// negative = skip the threshold check). With Euphoria the threshold is ignored
// and only `reserve` of max toxicity is kept free.
function AutoHeal_ToxicityAllows(witcher : W3PlayerWitcher, item : SItemUniqueId, effectType : EEffectType, reserve : float) : bool
{
	var finalTox, toxOffset, adrenaline, maxTox, newTox : float;

	if(!witcher.HasFreeToxicityToDrinkPotion(item, effectType, finalTox, toxOffset, adrenaline))
		return false;

	maxTox = witcher.GetStatMax(BCS_Toxicity);
	if(maxTox > 0 && reserve >= 0)
	{
		newTox = (witcher.GetStat(BCS_Toxicity, false) + finalTox + toxOffset) / maxTox;
		if(AutoHeal_EuphoriaMode(witcher))
		{
			if(newTox + reserve > 1.0)
				return false;
		}
		else if(AutoHeal_RespectToxicityThreshold() && newTox + reserve >= witcher.GetToxicityDamageThreshold())
			return false;
	}

	return true;
}

// Drink one decoction per call (toxicity is re-read before the next one):
// first the highest-priority fixed one that is missing, otherwise, if no
// random-pool decoction is active, a random one from the pool.
// Returns true if something was drunk.
function AutoDecoction_Refresh(witcher : W3PlayerWitcher) : bool
{
	var inv : CInventoryComponent;
	var items, pool : array<SItemUniqueId>;
	var i, prio, bestPrio : int;
	var itemName, customAbilityName : name;
	var effectType : EEffectType;
	var inPool, poolActive, euphoria : bool;
	var reserve : float;
	var best : SItemUniqueId;

	inv = witcher.GetInventory();
	items = inv.GetItemsByTag('Mutagen');
	best = GetInvalidUniqueId();
	bestPrio = 1000;
	poolActive = false;
	euphoria = AutoHeal_EuphoriaMode(witcher);
	if(euphoria && AutoDecoction_EuphoriaCombatOnly() && !witcher.IsInCombat())
		return false;

	for(i = 0; i < items.Size(); i += 1)
	{
		itemName = inv.GetItemName(items[i]);
		if(euphoria)
		{
			prio = AutoDecoction_EuphoriaPriority(itemName);
			if(AutoDecoction_EuphoriaHealOnly(itemName)
				&& witcher.GetHealthPercents() >= AutoDecoction_EuphoriaHealThreshold())
				continue;
		}
		else
			prio = AutoDecoction_FixedPriority(itemName);
		inPool = AutoDecoction_InRandomPool(itemName);
		if(prio <= 0 && !inPool)
			continue;

		effectType = EET_Undefined;
		if(!inv.GetPotionItemBuffData(items[i], effectType, customAbilityName))
			continue;

		if(witcher.HasBuff(effectType))
		{
			if(inPool)
				poolActive = true;
			continue;
		}

		if(inv.SingletonItemGetAmmo(items[i]) <= 0)
			continue;

		if(euphoria)
			reserve = AutoHeal_EuphoriaSwallowReserve();
		else
			reserve = AutoHeal_SwallowReserve();
		if(!AutoHeal_ToxicityAllows(witcher, items[i], effectType, reserve))
			continue;

		if(prio > 0 && prio < bestPrio)
		{
			best = items[i];
			bestPrio = prio;
		}
		else if(inPool)
		{
			pool.PushBack(items[i]);
		}
	}

	if(!inv.IsIdValid(best) && !poolActive && pool.Size() > 0)
		best = pool[RandRange(pool.Size())];

	if(inv.IsIdValid(best))
	{
		AutoHeal_Notify(witcher, best, AutoDecoction_Tip(inv.GetItemName(best)));
		witcher.DrinkPreparedPotion(EES_Potion1, best);
		return true;
	}
	return false;
}

function AutoHeal_Notify(witcher : W3PlayerWitcher, item : SItemUniqueId, optional tip : string)
{
	var inv : CInventoryComponent;
	var msg : string;

	inv = witcher.GetInventory();
	msg = AutoHeal_MessagePrefix() + GetLocStringByKeyExt(inv.GetItemLocalizedNameByUniqueID(item));
	if(tip == "")
	{
		witcher.DisplayHudMessage(msg);
		return;
	}

	// Same overlay box the AutoLoot mod uses for loot (vanilla ShowNotification);
	// queued so it does not replace a loot popup.
	msg += "<br/><font color='#B0B000'>" + tip + "</font>";
	theGame.GetGuiManager().ShowNotification(msg, AutoDecoction_TipDuration(), true);
}
