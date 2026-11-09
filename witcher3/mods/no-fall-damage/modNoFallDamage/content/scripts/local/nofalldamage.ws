// ============================================================================
// No Fall Damage (modNoFallDamage) - Witcher 3 next-gen (4.x / 5.x) annotation mod
// Geralt takes no damage and never dies from falling, at any height.
// Every landing path (land, slide, ragdoll, WhenFallen) goes through
// ApplyFallingDamage, so wrapping it here covers them all. Returning 0 also
// makes the landing play as a normal, undamaged landing.
// Not covered: scripted kill volumes some quests place under cliffs/abysses.
// Uses only @wrapMethod; ships NO vanilla .ws copy.
// Uninstall: delete the mods/modNoFallDamage folder.
// ============================================================================

// false = vanilla fall damage again (no need to uninstall).
function NoFallDamage_Enabled() : bool	{ return true; }

@wrapMethod(CR4Player)
function ApplyFallingDamage( heightDiff : float, optional reducing : bool ) : float
{
	if ( NoFallDamage_Enabled() )
		return 0.0f;

	return wrappedMethod( heightDiff, reducing );
}
