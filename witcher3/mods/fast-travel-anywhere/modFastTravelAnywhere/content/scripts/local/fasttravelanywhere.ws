// ============================================================================
// Fast Travel Anywhere
// Turns on the game's own debug switch (CCommonMapManager.DBG_AllowFT, the same
// thing the AllowFT console command does) on every spawn / save load, so the
// world map can fast travel without standing at a signpost.
// Quest locks (EIAB_FastTravel / EIAB_FastTravelGlobal) still apply.
// ============================================================================

@wrapMethod(CR4Player)
function OnSpawned(spawnData : SEntitySpawnData)
{
	wrappedMethod(spawnData);

	theGame.GetCommonMapManager().DBG_AllowFT(true);
}
