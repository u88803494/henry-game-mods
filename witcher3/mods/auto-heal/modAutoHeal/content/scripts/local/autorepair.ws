// ============================================================================
// Auto Repair (part of modAutoHeal)
// Walking into a grindstone / armorer's table interaction area applies its buff
// as if the interact button was pressed. Uses only @wrapMethod.
// ============================================================================

@wrapMethod(W3ItemRepairObject)
function OnAreaEnter( area : CTriggerAreaComponent, activator : CComponent )
{
	var witcher : W3PlayerWitcher;
	var hadBuff : bool;
	var res : bool;

	res = wrappedMethod(area, activator);

	witcher = GetWitcherPlayer();
	if( !witcher || activator.GetEntity() != witcher )
		return res;

	hadBuff = ( !RepairsSword() || witcher.HasBuff(EET_EnhancedWeapon) )
		&& ( !RepairsArmor() || witcher.HasBuff(EET_EnhancedArmor) );

	// Re-applying refreshes the duration; only announce when something was missing.
	if( witcher.AddRepairObjectBuff(RepairsArmor(), RepairsSword()) && !hadBuff )
	{
		witcher.DisplayHudMessage(GetLocStringByKeyExt("panel_hud_message_repair_done"));
		if( RepairsSword() )
			SoundEvent("gui_inventory_silversword_attach");
		else
			SoundEvent("gui_inventory_armor_attach");
	}
	return res;
}
