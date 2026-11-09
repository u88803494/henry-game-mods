/**
 * Turn internal keys into the names the game shows, ported from db-parser/loc.py.
 *
 * This reads the JSON cache rather than the 12 MB language pack: a watcher
 * resolves names on every save and should not re-parse the pack each time.
 * Rebuild the cache from the game install with
 *
 *     python3 ../../db-parser/loc.py ".../local_zh.pack" --export ../loc_zh.json
 *
 * Working from raw keys invites plausible but wrong translations -- the game
 * calls `pen_furies` 憤怒者, not "Furies", and `pen_hippomachoi` 亞馬遜槍騎兵
 * rather than any transliteration -- so analysis written without this does not
 * survive contact with the actual UI.
 */

/** Loc keys are `<table>_<field>_<record key>`; these tables' record keys are
 * the ones that actually turn up in saves and db rows. */
const PREFIXES = [
  "land_units_onscreen_name_",
  "main_units_onscreen_name_",
  "unit_class_onscreen_name_",
  "building_culture_variants_name_",
  "building_levels_onscreen_name_",
  "regions_onscreen_",
  "regions_battle_name_",
  "factions_screen_name_",
  "technologies_onscreen_name_",
  "character_skills_localised_name_",
  "ancillaries_onscreen_name_",
  "missions_localised_title_",
];

/** building_culture_variants glues a subculture onto the record key with no
 * separator, so it has to come off the right-hand side as well. */
const SUFFIXES = [
  "troy_amazons_sbc_horde_amazons",
  "troy_rem_sbc_hordes_aethiopians",
];

export interface LocIndex {
  /** Loc keys verbatim, ~60k entries. */
  full: Record<string, string>;
  /** Table prefix stripped, so a bare record key looks up directly, ~7k. */
  short: Record<string, string>;
}

export function stripKey(locKey: string): string | null {
  for (const prefix of PREFIXES) {
    if (!locKey.startsWith(prefix)) continue;
    let bare = locKey.slice(prefix.length);
    for (const suffix of SUFFIXES) {
      if (bare.endsWith(suffix)) {
        bare = bare.slice(0, -suffix.length);
        break;
      }
    }
    return bare || null;
  }
  return null;
}

const EMPTY: LocIndex = { full: {}, short: {} };

/** Load the JSON cache, or an empty index if it has not been exported yet. */
export async function loadLoc(path = new URL("../loc_zh.json", import.meta.url)): Promise<LocIndex> {
  try {
    const parsed = JSON.parse(await Deno.readTextFile(path)) as Partial<LocIndex>;
    return { full: parsed.full ?? {}, short: parsed.short ?? {} };
  } catch {
    return EMPTY;
  }
}

/**
 * Record key -> in-game name, falling back to `fallback`.
 *
 * The scan over `full` covers tables that PREFIXES does not list. It is a
 * 60k-entry linear scan, so it only runs on a miss.
 */
export function displayName(index: LocIndex, key: string, fallback: string): string {
  const direct = index.short[key];
  if (direct !== undefined) return direct;
  for (const [locKey, text] of Object.entries(index.full)) {
    if (locKey.endsWith(key)) return text;
  }
  return fallback;
}
