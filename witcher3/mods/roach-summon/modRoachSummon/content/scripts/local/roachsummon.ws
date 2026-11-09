// ============================================================================
// Roach Summon (modRoachSummon) - Witcher 3 next-gen (4.x / 5.x) annotation mod
// When Geralt whistles and Roach does not actually come (no path: river, cliff,
// fence...), teleport her to a walkable spot behind the camera so she arrives.
// Vanilla whistle logic runs first and unchanged; this only watches the result.
// Uses only @wrapMethod / @addMethod / @addField; ships NO vanilla .ws copy.
// Uninstall: delete the mods/modRoachSummon folder.
// ============================================================================

// ---------------------------------------------------------------------------
// Settings (edit these). WitcherScript has no global constants, so each
// setting is a tiny global function.
// ---------------------------------------------------------------------------

// Seconds between two checks while watching Roach after a whistle.
function RoachSummon_TickInterval() : float	{ return 0.5; }

// Seconds Roach gets to start moving before she can be judged stuck.
function RoachSummon_GraceTime() : float	{ return 2.0; }

// Roach must get this many meters closer within RoachSummon_StuckTime,
// otherwise she counts as stuck.
function RoachSummon_MinProgress() : float	{ return 1.5; }
function RoachSummon_StuckTime() : float	{ return 1.5; }

// Stop watching after this many seconds. If she is still farther than
// RoachSummon_TeleportDist + 5 m by then, teleport her anyway.
function RoachSummon_MaxWait() : float		{ return 8.0; }

// Roach closer than this counts as arrived (vanilla stops a few meters away).
function RoachSummon_ArrivedDist() : float	{ return 8.0; }

// Preferred teleport distance behind the camera (also tried at 60%).
function RoachSummon_TeleportDist() : float	{ return 14.0; }

// Max height difference (m) between the teleport spot and Geralt.
function RoachSummon_MaxHeightDiff() : float	{ return 4.0; }

// true = teleport Roach right away on the whistle when she is farther than
// RoachSummon_TeleportDist, instead of first waiting to see if she gets stuck.
function RoachSummon_Immediate() : bool		{ return true; }

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

@addField(CR4Player)
var roachSummon_active : bool;

@addField(CR4Player)
var roachSummon_startTime : float;

// Best (smallest) distance seen so far and when it was reached.
@addField(CR4Player)
var roachSummon_bestDist : float;

@addField(CR4Player)
var roachSummon_bestTime : float;

// ---------------------------------------------------------------------------
// Hook: vanilla whistle. CR4Game.OnSpawnPlayerHorse is only reached after the
// vanilla input checks passed (EIAB_CallHorse allowed, not interior, not in
// air). It either summons Roach behind Geralt (far / unseen) or tells her to
// run to him. Both cases are left untouched; we only start watching.
// ---------------------------------------------------------------------------

@wrapMethod(CR4Game)
function OnSpawnPlayerHorse()
{
	wrappedMethod();

	if ( thePlayer )
		thePlayer.RoachSummon_Start();
}

@addMethod(CR4Player)
function RoachSummon_Start()
{
	var horse	: CNewNPC;
	var dist	: float;

	if ( IsUsingVehicle() || IsInInterior() )
		return;

	// Bring her over at once; the watch below still catches a failed teleport.
	horse = GetHorseWithInventory();
	if ( RoachSummon_Immediate() && horse && horse.IsAlive() )
	{
		dist = VecDistance( GetWorldPosition(), horse.GetWorldPosition() );
		if ( dist > RoachSummon_TeleportDist() )
			RoachSummon_Teleport( horse, dist );
	}

	roachSummon_active = true;
	roachSummon_startTime = theGame.GetEngineTimeAsSeconds();
	roachSummon_bestDist = 100000.0;
	roachSummon_bestTime = roachSummon_startTime;

	AddTimer( 'RoachSummon_Tick', RoachSummon_TickInterval(), true, , , false, true );
}

@addMethod(CR4Player)
function RoachSummon_Stop()
{
	roachSummon_active = false;
	RemoveTimer( 'RoachSummon_Tick' );
}

// ---------------------------------------------------------------------------
// Timer: watch whether Roach is getting closer.
// ---------------------------------------------------------------------------

@addMethod(CR4Player)
timer function RoachSummon_Tick( dt : float, id : int )
{
	var horse	: CNewNPC;
	var now		: float;
	var dist	: float;
	var elapsed	: float;

	if ( !roachSummon_active )
	{
		RoachSummon_Stop();
		return;
	}

	now = theGame.GetEngineTimeAsSeconds();
	elapsed = now - roachSummon_startTime;

	// Mounted / got into a vehicle / went inside / cutscene: leave it alone.
	if ( IsUsingVehicle() || IsInInterior() || theGame.IsDialogOrCutscenePlaying() || !IsAlive() )
	{
		RoachSummon_Stop();
		return;
	}

	horse = GetHorseWithInventory();
	if ( !horse )
	{
		// Vanilla may still be spawning her; wait until MaxWait.
		if ( elapsed > RoachSummon_MaxWait() )
			RoachSummon_Stop();
		return;
	}
	if ( !horse.IsAlive() )
	{
		RoachSummon_Stop();
		return;
	}

	dist = VecDistance( GetWorldPosition(), horse.GetWorldPosition() );

	if ( dist <= RoachSummon_ArrivedDist() )
	{
		RoachSummon_Stop();
		return;
	}

	if ( dist < roachSummon_bestDist - RoachSummon_MinProgress() )
	{
		roachSummon_bestDist = dist;
		roachSummon_bestTime = now;
	}

	if ( elapsed >= RoachSummon_GraceTime() && now - roachSummon_bestTime >= RoachSummon_StuckTime() )
	{
		// No progress: she has no path (or never started running).
		RoachSummon_Teleport( horse, dist );
		RoachSummon_Stop();
		return;
	}

	if ( elapsed > RoachSummon_MaxWait() )
	{
		// Still coming, but very slowly / along a huge detour.
		if ( dist > RoachSummon_TeleportDist() + 5.0 )
			RoachSummon_Teleport( horse, dist );
		RoachSummon_Stop();
	}
}

// ---------------------------------------------------------------------------
// Teleport
// ---------------------------------------------------------------------------

@addMethod(CR4Player)
function RoachSummon_Teleport( horse : CNewNPC, horseDist : float )
{
	var spot	: Vector;
	var horseComp	: W3HorseComponent;

	if ( !RoachSummon_FindSpot( horseDist, spot ) )
		return;

	horse.TeleportWithRotation( spot, VecToRotation( GetWorldPosition() - spot ) );

	// Same call vanilla makes, so she runs the last few meters to Geralt.
	horse.SignalGameplayEventParamObject( 'HorseSummon', this );
	horseComp = horse.GetHorseComponent();
	if ( horseComp )
		horseComp.NGELookatPlayer();
}

// Finds a navmesh spot behind the camera (so usually off screen) that has a
// straight walkable line to Geralt, roughly the same height, and is clearly
// closer than Roach is now (never makes things worse).
@addMethod(CR4Player)
function RoachSummon_FindSpot( horseDist : float, out spot : Vector ) : bool
{
	var world		: CWorld;
	var playerPos	: Vector;
	var back		: Vector;
	var cand		: Vector;
	var safe		: Vector;
	var z			: float;
	var angles		: array<float>;
	var dists		: array<float>;
	var i, j		: int;

	world = theGame.GetWorld();
	playerPos = GetWorldPosition();
	back = theCamera.GetCameraForwardOnHorizontalPlane() * -1.0;

	angles.PushBack( 0.0 );
	angles.PushBack( 30.0 );
	angles.PushBack( -30.0 );
	angles.PushBack( 60.0 );
	angles.PushBack( -60.0 );
	angles.PushBack( 90.0 );
	angles.PushBack( -90.0 );
	angles.PushBack( 135.0 );
	angles.PushBack( -135.0 );

	dists.PushBack( RoachSummon_TeleportDist() );
	dists.PushBack( RoachSummon_TeleportDist() * 0.6 );

	for ( j = 0; j < dists.Size(); j += 1 )
	{
		for ( i = 0; i < angles.Size(); i += 1 )
		{
			cand = playerPos + VecRotByAngleXY( back, angles[i] ) * dists[j];

			if ( !world.NavigationFindSafeSpot( cand, 1.5, 4.0, safe ) )
				continue;

			if ( world.NavigationComputeZ( safe, safe.Z - 3.0, safe.Z + 3.0, z ) )
				safe.Z = z;

			if ( AbsF( safe.Z - playerPos.Z ) > RoachSummon_MaxHeightDiff() )
				continue;

			if ( VecDistance( safe, playerPos ) > horseDist - 2.0 )
				continue;

			if ( !world.NavigationLineTest( safe, playerPos, 0.8 ) )
				continue;

			spot = safe;
			return true;
		}
	}

	return false;
}
