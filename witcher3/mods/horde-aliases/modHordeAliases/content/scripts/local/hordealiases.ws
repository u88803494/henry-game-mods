// ============================================================================
// Horde Aliases (modHordeAliases) - Witcher 3 next-gen (4.x / 5.x) script mod
// Short debug-console commands that spawn a hostile horde around Geralt,
// e.g. "wh" = Wild Hunt, "ren(30)" = 30 renegades, "kk" = remove them all.
// Self-contained: spawns with vanilla CreateEntity. It does NOT call Random
// Encounters Reworked (RER runs from a precompiled.rsblob, so its classes and
// enums are invisible to other mods' scripts). Template paths are copied from
// RER's bestiary (bestiary/entries/*.ws, bestiary/human_entries/*.ws).
// Uses only global functions plus @addField / @addMethod on CR4Player.
// Uninstall: delete the mods/modHordeAliases folder.
// ============================================================================

// ---------------------------------------------------------------------------
// Settings (edit these). WitcherScript has no global constants, so each
// setting is a tiny global function.
// ---------------------------------------------------------------------------

// Creatures per horde when no count is typed.
function HordeAliases_DefaultCount() : int	{ return 10; }

// Humans spawned by wit / ren when no count is typed.
function HordeAliases_WitchHunterCount() : int	{ return 15; }
function HordeAliases_RenegadeCount() : int	{ return 30; }

// boss: three hordes at once.
function HordeAliases_BossWildHunt() : int	{ return 8; }
function HordeAliases_BossWerewolf() : int	{ return 4; }
function HordeAliases_BossTroll() : int		{ return 4; }

// Waves: every WaveInterval seconds, 1..WaveMax creatures arrive.
function HordeAliases_WaveInterval() : float	{ return 2.0; }
function HordeAliases_WaveMax() : int		{ return 3; }

// Spawn ring around Geralt (meters).
function HordeAliases_MinDist() : float		{ return 15.0; }
function HordeAliases_MaxDist() : float		{ return 25.0; }

// true = spawned creatures get Geralt's level (harder); false = template level.
function HordeAliases_MatchPlayerLevel() : bool	{ return true; }

// Tag put on every spawned creature; kk removes everything with it.
function HordeAliases_Tag() : name		{ return 'HordeAliases_Entity'; }

// ---------------------------------------------------------------------------
// Template lists (from RER's bestiary).
// ---------------------------------------------------------------------------

function HordeAliases_Templates( group : name ) : array<string>
{
	var t : array<string>;

	switch ( group )
	{
	case 'wildhunt':
		t.PushBack("quests\part_2\quest_files\q403_battle\characters\q403_wild_hunt_2h_axe.w2ent");
		t.PushBack("quests\part_2\quest_files\q403_battle\characters\q403_wild_hunt_2h_halberd.w2ent");
		t.PushBack("quests\part_2\quest_files\q403_battle\characters\q403_wild_hunt_2h_hammer.w2ent");
		t.PushBack("quests\part_2\quest_files\q403_battle\characters\q403_wild_hunt_2h_spear.w2ent");
		t.PushBack("quests\part_2\quest_files\q403_battle\characters\q403_wild_hunt_2h_sword.w2ent");
		t.PushBack("characters\npc_entities\monsters\wildhunt_minion_lvl1.w2ent");
		t.PushBack("characters\npc_entities\monsters\wildhunt_minion_lvl2.w2ent");
		break;
	case 'werewolf':
		t.PushBack("characters\npc_entities\monsters\werewolf_lvl1.w2ent");
		t.PushBack("characters\npc_entities\monsters\werewolf_lvl2.w2ent");
		t.PushBack("characters\npc_entities\monsters\werewolf_lvl3__lycan.w2ent");
		t.PushBack("characters\npc_entities\monsters\werewolf_lvl4__lycan.w2ent");
		t.PushBack("characters\npc_entities\monsters\werewolf_lvl5__lycan.w2ent");
		break;
	case 'troll':
		t.PushBack("characters\npc_entities\monsters\troll_cave_lvl1.w2ent");
		break;
	case 'fiend':
		t.PushBack("characters\npc_entities\monsters\bies_lvl1.w2ent");
		t.PushBack("gameplay\templates\monsters\bies_lvl2a.w2ent");
		break;
	case 'cyclop':
		t.PushBack("characters\npc_entities\monsters\cyclop_lvl1.w2ent");
		t.PushBack("characters\npc_entities\monsters\cyclop_lvl2.w2ent");
		break;
	case 'giant':
		t.PushBack("characters\npc_entities\monsters\ice_giant.w2ent");
		break;
	case 'gryphon':
		t.PushBack("characters\npc_entities\monsters\gryphon_lvl1.w2ent");
		t.PushBack("characters\npc_entities\monsters\gryphon_lvl2.w2ent");
		t.PushBack("characters\npc_entities\monsters\gryphon_lvl3__volcanic.w2ent");
		break;
	case 'wyvern':
		t.PushBack("characters\npc_entities\monsters\wyvern_lvl1.w2ent");
		t.PushBack("characters\npc_entities\monsters\wyvern_lvl2.w2ent");
		break;
	case 'ekimmara':
		t.PushBack("characters\npc_entities\monsters\vampire_ekima_lvl1.w2ent");
		break;
	case 'katakan':
		t.PushBack("characters\npc_entities\monsters\vampire_katakan_lvl1.w2ent");
		t.PushBack("characters\npc_entities\monsters\vampire_katakan_lvl3.w2ent");
		break;
	case 'bruxa':
		t.PushBack("dlc\bob\data\characters\npc_entities\monsters\bruxa_alp.w2ent");
		t.PushBack("dlc\bob\data\characters\npc_entities\monsters\bruxa.w2ent");
		break;
	case 'leshen':
		t.PushBack("characters\npc_entities\monsters\lessog_lvl1.w2ent");
		t.PushBack("characters\npc_entities\monsters\lessog_lvl2__ancient.w2ent");
		break;
	case 'gargoyle':
		t.PushBack("gameplay\templates\monsters\gargoyle_lvl1_lvl25.w2ent");
		break;
	case 'golem':
		t.PushBack("characters\npc_entities\monsters\golem_lvl1.w2ent");
		t.PushBack("characters\npc_entities\monsters\golem_lvl2__ifryt.w2ent");
		t.PushBack("characters\npc_entities\monsters\golem_lvl3.w2ent");
		break;
	case 'detlaff':
		t.PushBack("dlc\bob\data\characters\npc_entities\monsters\dettlaff_vampire.w2ent");
		break;
	case 'witchhunter':
		t.PushBack("gameplay\templates\characters\presets\inquisition\inq_1h_mace_t2.w2ent");
		t.PushBack("gameplay\templates\characters\presets\inquisition\inq_1h_sword_t2.w2ent");
		t.PushBack("gameplay\templates\characters\presets\inquisition\inq_2h_sword.w2ent");
		t.PushBack("gameplay\templates\characters\presets\inquisition\inq_crossbow.w2ent");
		break;
	case 'renegade':
		t.PushBack("living_world\enemy_templates\baron_renegade_2h_axe.w2ent");
		t.PushBack("living_world\enemy_templates\baron_renegade_axe.w2ent");
		t.PushBack("living_world\enemy_templates\baron_renegade_blunt.w2ent");
		t.PushBack("living_world\enemy_templates\baron_renegade_boss.w2ent");
		t.PushBack("living_world\enemy_templates\baron_renegade_bow.w2ent");
		t.PushBack("living_world\enemy_templates\baron_renegade_crossbow.w2ent");
		t.PushBack("living_world\enemy_templates\baron_renegade_shield.w2ent");
		t.PushBack("living_world\enemy_templates\baron_renegade_sword_hard.w2ent");
		t.PushBack("living_world\enemy_templates\baron_renegade_sword_normal.w2ent");
		break;
	}

	return t;
}

// ---------------------------------------------------------------------------
// Queue + wave timer
// ---------------------------------------------------------------------------

// Template paths still waiting to spawn.
@addField(CR4Player)
var hordeAliases_queue : array<string>;

function HordeAliases_Count( count : int, fallback : int ) : int
{
	if ( count <= 0 )
		return fallback;
	return count;
}

// Adds count random picks from the group to the queue and starts the waves.
function HordeAliases_Add( group : name, count : int )
{
	var templates	: array<string>;
	var i		: int;

	if ( !thePlayer )
		return;

	templates = HordeAliases_Templates( group );
	if ( templates.Size() == 0 )
	{
		HordeAliases_Notify( "叫怪：沒有這個種類（" + NameToString( group ) + "）" );
		return;
	}

	// Random insert position, so groups added together (boss) arrive mixed.
	for ( i = 0; i < count; i += 1 )
		thePlayer.hordeAliases_queue.Insert( RandRange( thePlayer.hordeAliases_queue.Size() + 1 ),
			templates[ RandRange( templates.Size() ) ] );

	HordeAliases_Notify( "叫怪：" + count + " 隻（" + NameToString( group ) + "），分波出現" );
	thePlayer.HordeAliases_StartWaves();
}

function HordeAliases_Notify( text : string )
{
	theGame.GetGuiManager().ShowNotification( text, 4000.0 );
}

@addMethod(CR4Player)
function HordeAliases_StartWaves()
{
	// Re-adding replaces a running timer, so stacking commands is fine.
	AddTimer( 'HordeAliases_Wave', HordeAliases_WaveInterval(), true );
	HordeAliases_Wave( 0.0, 0 );
}

@addMethod(CR4Player)
timer function HordeAliases_Wave( dt : float, id : int )
{
	var n, i : int;

	if ( hordeAliases_queue.Size() == 0 )
	{
		RemoveTimer( 'HordeAliases_Wave' );
		return;
	}

	n = Min( RandRange( HordeAliases_WaveMax() + 1, 1 ), hordeAliases_queue.Size() );
	for ( i = 0; i < n; i += 1 )
	{
		HordeAliases_SpawnOne( hordeAliases_queue[0] );
		hordeAliases_queue.Erase( 0 );
	}
}

@addMethod(CR4Player)
function HordeAliases_SpawnOne( path : string )
{
	var tmpl	: CEntityTemplate;
	var ent		: CEntity;
	var npc		: CNewNPC;
	var pos		: Vector;
	var tags	: array<name>;

	tmpl = (CEntityTemplate)LoadResource( path, true );
	if ( !tmpl )
	{
		HordeAliases_Notify( "叫怪失敗：載入不到模板 " + path );
		return;
	}

	if ( !HordeAliases_FindSpot( pos ) )
	{
		HordeAliases_Notify( "叫怪失敗：附近找不到可以站的地面" );
		return;
	}

	tags.PushBack( HordeAliases_Tag() );
	ent = theGame.CreateEntity( tmpl, pos, VecToRotation( GetWorldPosition() - pos ), , , , , tags );
	npc = (CNewNPC)ent;
	if ( !npc )
	{
		HordeAliases_Notify( "叫怪失敗：生成失敗 " + path );
		return;
	}

	if ( HordeAliases_MatchPlayerLevel() )
		npc.SetLevel( GetLevel() );

	npc.SetTemporaryAttitudeGroup( 'hostile_to_player', AGP_Default );
	npc.NoticeActor( this );
}

// Random walkable point on the ring around Geralt, close to his height.
@addMethod(CR4Player)
function HordeAliases_FindSpot( out spot : Vector ) : bool
{
	var world	: CWorld;
	var playerPos	: Vector;
	var cand, safe	: Vector;
	var z		: float;
	var i		: int;

	world = theGame.GetWorld();
	playerPos = GetWorldPosition();

	for ( i = 0; i < 12; i += 1 )
	{
		cand = playerPos + VecRotByAngleXY( Vector( 0, 1, 0 ), RandRangeF( 360.0, 0.0 ) )
			* RandRangeF( HordeAliases_MaxDist(), HordeAliases_MinDist() );

		if ( !world.NavigationFindSafeSpot( cand, 1.5, 6.0, safe ) )
			continue;

		if ( world.NavigationComputeZ( safe, safe.Z - 5.0, safe.Z + 5.0, z ) )
			safe.Z = z;

		if ( AbsF( safe.Z - playerPos.Z ) > 6.0 )
			continue;

		spot = safe;
		return true;
	}

	return false;
}

// ---------------------------------------------------------------------------
// Commands. Every horde command takes an optional count, e.g. wh(20).
// ---------------------------------------------------------------------------

exec function wh( optional count : int )	{ HordeAliases_Add( 'wildhunt', HordeAliases_Count( count, HordeAliases_DefaultCount() ) ); }
exec function ww( optional count : int )	{ HordeAliases_Add( 'werewolf', HordeAliases_Count( count, HordeAliases_DefaultCount() ) ); }
exec function tr( optional count : int )	{ HordeAliases_Add( 'troll', HordeAliases_Count( count, HordeAliases_DefaultCount() ) ); }
exec function fi( optional count : int )	{ HordeAliases_Add( 'fiend', HordeAliases_Count( count, HordeAliases_DefaultCount() ) ); }
exec function cy( optional count : int )	{ HordeAliases_Add( 'cyclop', HordeAliases_Count( count, HordeAliases_DefaultCount() ) ); }
exec function gi( optional count : int )	{ HordeAliases_Add( 'giant', HordeAliases_Count( count, HordeAliases_DefaultCount() ) ); }
exec function gr( optional count : int )	{ HordeAliases_Add( 'gryphon', HordeAliases_Count( count, HordeAliases_DefaultCount() ) ); }
exec function wy( optional count : int )	{ HordeAliases_Add( 'wyvern', HordeAliases_Count( count, HordeAliases_DefaultCount() ) ); }
exec function ek( optional count : int )	{ HordeAliases_Add( 'ekimmara', HordeAliases_Count( count, HordeAliases_DefaultCount() ) ); }
exec function kt( optional count : int )	{ HordeAliases_Add( 'katakan', HordeAliases_Count( count, HordeAliases_DefaultCount() ) ); }
exec function br( optional count : int )	{ HordeAliases_Add( 'bruxa', HordeAliases_Count( count, HordeAliases_DefaultCount() ) ); }
// "le" is a member variable of the vanilla boat component; use "les".
exec function les( optional count : int )	{ HordeAliases_Add( 'leshen', HordeAliases_Count( count, HordeAliases_DefaultCount() ) ); }
exec function gar( optional count : int )	{ HordeAliases_Add( 'gargoyle', HordeAliases_Count( count, HordeAliases_DefaultCount() ) ); }
exec function go( optional count : int )	{ HordeAliases_Add( 'golem', HordeAliases_Count( count, HordeAliases_DefaultCount() ) ); }
exec function de( optional count : int )	{ HordeAliases_Add( 'detlaff', HordeAliases_Count( count, HordeAliases_DefaultCount() ) ); }

exec function wit( optional count : int )	{ HordeAliases_Add( 'witchhunter', HordeAliases_Count( count, HordeAliases_WitchHunterCount() ) ); }
exec function ren( optional count : int )	{ HordeAliases_Add( 'renegade', HordeAliases_Count( count, HordeAliases_RenegadeCount() ) ); }

// boss: Wild Hunt + werewolves + trolls, mixed in the same waves.
exec function boss()
{
	HordeAliases_Add( 'wildhunt', HordeAliases_BossWildHunt() );
	HordeAliases_Add( 'werewolf', HordeAliases_BossWerewolf() );
	HordeAliases_Add( 'troll', HordeAliases_BossTroll() );
}

// kk: stop pending waves and remove everything this mod spawned.
exec function kk()
{
	var entities	: array<CEntity>;
	var i		: int;

	if ( thePlayer )
	{
		thePlayer.hordeAliases_queue.Clear();
		thePlayer.RemoveTimer( 'HordeAliases_Wave' );
	}

	theGame.GetEntitiesByTag( HordeAliases_Tag(), entities );
	for ( i = 0; i < entities.Size(); i += 1 )
		entities[i].Destroy();

	HordeAliases_Notify( "叫怪：清掉 " + entities.Size() + " 隻" );
}
