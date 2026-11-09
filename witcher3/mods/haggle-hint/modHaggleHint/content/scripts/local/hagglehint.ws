// ============================================================================
// Haggle Hint (modHaggleHint) - Witcher 3 next-gen (4.x / 5.x) annotation mod
// When the witcher-contract reward haggling slider opens, show a notification
// with the highest price the client will accept (read from the thresholds the
// vanilla code just rolled), plus the base price and the remaining patience.
// Vanilla haggling runs first and unchanged; this only reads its fields.
// Uses only @wrapMethod / @addMethod / @addField; ships NO vanilla .ws copy.
// Uninstall: delete the mods/modHaggleHint folder.
// ============================================================================

// ---------------------------------------------------------------------------
// Settings (edit these). WitcherScript has no global constants, so each
// setting is a tiny global function.
// ---------------------------------------------------------------------------

// How long the hint stays on screen, in milliseconds (vanilla uses 9000).
function HaggleHint_Duration() : float		{ return 12000.0; }

// true = also show a hint for the reverse haggling (talking a price down).
function HaggleHint_ShowReverse() : bool	{ return true; }

// ---------------------------------------------------------------------------
// Hook: contract reward haggling. After the vanilla call, NPCsPrettyClose is
// the highest multiplier of the base reward that still counts as a deal
// (DialogueSliderDataPopupResult: value / base > NPCsPrettyClose -> anger).
// The thresholds are only rolled while anger == 0, so on a retry the same
// numbers still apply.
// ---------------------------------------------------------------------------

@wrapMethod(CR4HudModuleDialog)
function OpenMonsterHuntNegotiationPopup( rewardName : name, minimalGold : int, alwaysSuccessful : bool, optional isItemReward : bool )
{
	var rewrd	: SReward;
	var base	: int;
	var best	: int;
	var msg		: string;

	wrappedMethod( rewardName, minimalGold, alwaysSuccessful, isItemReward );

	// Same base value as vanilla uses for the popup and the deal check.
	theGame.GetReward( rewardName, rewrd );
	if ( isItemReward && rewrd.items.Size() > 0 )
		base = rewrd.items[0].amount;
	else
		base = minimalGold;

	best = FloorF( NPCsPrettyClose * base );
	if ( best > maxHaggleValue )
		best = maxHaggleValue;

	if ( isItemReward )
		msg = "委託人最多願意給 " + best + " 個";
	else
		msg = "委託人最多願意付 " + best + " 克朗";

	msg += "<br/>底價 " + base + "，拉桿上限 " + maxHaggleValue;
	msg += "<br/>" + HaggleHint_PatienceText();

	theGame.GetGuiManager().ShowNotification( msg, HaggleHint_Duration(), false );
}

// ---------------------------------------------------------------------------
// Hook: reverse haggling (Geralt talks a price down). Vanilla accepts when
// (value - min) / (max - min) >= NPCsPrettyClose.
// ---------------------------------------------------------------------------

@wrapMethod(CR4HudModuleDialog)
function OpenLowerPriceNegotiationPopup( controlFact : string, bestBarginModifier : float, optional lowestPriceModifier : float )
{
	var lowest	: int;
	var msg		: string;

	wrappedMethod( controlFact, bestBarginModifier, lowestPriceModifier );

	if ( !HaggleHint_ShowReverse() || maxHaggleValue <= minimalHagglingReward )
		return;

	lowest = CeilF( minimalHagglingReward + NPCsPrettyClose * ( maxHaggleValue - minimalHagglingReward ) );
	if ( lowest > maxHaggleValue )
		lowest = maxHaggleValue;

	msg = "對方最低肯降到 " + lowest + " 克朗";
	msg += "<br/>原價 " + maxHaggleValue + "，拉桿下限 " + minimalHagglingReward;
	msg += "<br/>" + HaggleHint_PatienceText();

	theGame.GetGuiManager().ShowNotification( msg, HaggleHint_Duration(), false );
}

// Vanilla: patience runs out at anger 100; "pretty close" adds 10-20,
// "too much" adds 40-60, a deal resets it to 0.
@addMethod(CR4HudModuleDialog)
function HaggleHint_PatienceText() : string
{
	return "耐心剩 " + ( 100 - RoundF( anger ) ) + "/100（差一點 -10~20，太多 -40~60）";
}
