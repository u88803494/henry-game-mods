#!/usr/bin/env -S deno run -A
/**
 * Watch the TROY save folder and print a per-turn intel report for the player faction.
 *
 * Each new save is parsed once and reduced to the things worth looking at before
 * taking a turn: resource deltas, the state of every army, which settlements are
 * off raid cooldown, and which enemy armies are close enough to matter.
 *
 *     deno run -A turn_report.ts                 # watch forever
 *     deno run -A turn_report.ts --once          # report the newest save and exit
 *     deno run -A turn_report.ts --faction hippolyta
 *
 * Reports go to stdout and are appended to ../turn_report.log.
 *
 * This is a port of ../turn_report.py and is meant to stay output-identical to
 * it. The log and state files are named differently so both versions can run
 * side by side without fighting over them.
 */

import {
  children,
  type Coord2,
  type EsfNode,
  findAll,
  isCoord2,
  isInt,
  isRecord,
  parseSaveFile,
  type RecordNode,
  walk,
} from "./esf.ts";
import { displayName, loadLoc, type LocIndex } from "./loc.ts";

const SAVE_DIR = `${Deno.env.get("HOME")}/Library/Application Support/Feral Interactive/Troy/` +
  "VFS/User/AppData/Roaming/The Creative Assembly/Troy/save_games";
// The TypeScript build is now the primary watcher, so it appends to the same
// history file the Python version wrote: one continuous log across both.
const LOG = new URL("../turn_report.log", import.meta.url);
const STATE = new URL("./turn_report_ts_state.json", import.meta.url);

const RESOURCES = ["troy_food", "troy_bronze", "troy_gold", "troy_wood", "troy_stones"];
const RESOURCE_LABEL: Record<string, string> = {
  troy_food: "食物",
  troy_bronze: "青銅",
  troy_gold: "黃金",
  troy_wood: "木材",
  troy_stones: "石材",
};
// Enemy armies further away than this can't reach us next turn, so they are noise.
const THREAT_RADIUS = 40;
// How far to scan for settlements worth detouring to raid.
const RAID_SCAN_RADIUS = 60;

let LOC: LocIndex = { full: {}, short: {} };

function name(key: string): string {
  return displayName(LOC, key, key);
}

/** Children that are not record nodes. */
function prims(node: EsfNode | undefined): EsfNode[] {
  return children(node).filter((child) => !isRecord(child));
}

/** First string in a shallow walk -- used for army and slot labels. */
function firstStr(node: EsfNode | undefined, depth = 0, limit = 6): string | null {
  if (typeof node === "string" && node) return node;
  if (depth < limit && isRecord(node)) {
    for (const child of children(node)) {
      const found = firstStr(child, depth + 1, limit);
      if (found) return found;
    }
  }
  return null;
}

/** Faction id is the first integer in the node -- not its position in the tree. */
function firstInt(node: EsfNode | undefined, depth = 0, limit = 6): number | null {
  if (isInt(node)) return node;
  if (depth < limit && isRecord(node)) {
    for (const child of children(node)) {
      const found = firstInt(child, depth + 1, limit);
      if (found !== null) return found;
    }
  }
  return null;
}

function positions(node: EsfNode | undefined, depth = 0, limit = 8, out: Coord2[] = []): Coord2[] {
  if (isCoord2(node)) out.push(node);
  if (depth < limit && isRecord(node)) {
    for (const child of children(node)) positions(child, depth + 1, limit, out);
  }
  return out;
}

/**
 * Each pool is the triple (key, amount, POOLED_RESOURCE_FACTOR).
 *
 * Matching on the trailing factor node is what makes this safe: plain "string
 * followed by int" also matches breakdown entries such as ('looting', 27) and
 * unrelated nodes elsewhere under the faction.
 */
function readResources(faction: RecordNode): Record<string, number> {
  const out: Record<string, number> = {};
  for (const pool of findAll(faction, "POOLED_RESOURCE")) {
    const seq = children(pool);
    for (let i = 0; i < seq.length - 2; i++) {
      const key = seq[i];
      const value = seq[i + 1];
      const factor = seq[i + 2];
      if (typeof key !== "string" || !isInt(value)) continue;
      if (!isRecord(factor) || factor._r !== "POOLED_RESOURCE_FACTOR") continue;
      if (RESOURCES.includes(key) && !(key in out)) out[key] = value;
    }
  }
  return out;
}

/** The capture-bonus cooldown table is a Lua state blob, one counter per settlement. */
function raidCooldowns(luaBlobs: string[], factionKey: string): Map<string, number> {
  const found = new Map<string, number>();
  const escaped = factionKey.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const entry = new RegExp(`\\["${escaped}"\\]=\\{(.*?)\\},\\}?`, "s");
  for (const blob of luaBlobs) {
    const match = entry.exec(blob);
    if (!match) continue;
    for (const [, key, value] of match[1].matchAll(/\["(troy_main_\w+)"\]=(\d+)/g)) {
      found.set(key, Number(value));
    }
  }
  return found;
}

/** Python tuple ordering: compare element by element, numbers and strings alike. */
function compareTuples(a: (number | string)[], b: (number | string)[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const x = a[i], y = b[i];
    if (x === y) continue;
    if (typeof x === "number" && typeof y === "number") return x - y;
    return String(x) < String(y) ? -1 : 1;
  }
  return a.length - b.length;
}

/**
 * One decimal place, rounding ties to the even digit the way Python's `:.1f`
 * does. JS `toFixed` rounds a tie away from zero instead, so an average level of
 * exactly 8.25 prints 8.2 in ../turn_report.py and would print 8.3 here. Real
 * saves hit this: a 20-unit army summing to level 165 is an exact tie.
 *
 * The decision is made on the double's own decimal expansion rather than on
 * `value * 10`, because that multiplication can move a value across the .5 line.
 */
function fixed1(value: number): string {
  const exact = Math.abs(value).toFixed(20);
  const [whole, frac] = exact.split(".");
  const keep = Number(frac[0]);
  const rest = frac.slice(1);
  const half = "5" + "0".repeat(rest.length - 1);

  let digit = keep;
  let carry = 0;
  if (rest > half || (rest === half && keep % 2 === 1)) {
    digit += 1;
    if (digit === 10) {
      digit = 0;
      carry = 1;
    }
  }
  return `${value < 0 ? "-" : ""}${Number(whole) + carry}.${digit}`;
}

function signed(value: number): string {
  return value >= 0 ? `+${value}` : `${value}`;
}

export interface ReportState {
  turn: number | null;
  resources: Record<string, number>;
  wars: string[];
  file: string;
}

export async function report(
  path: string,
  previous: ReportState | null,
  playerMatch: string,
): Promise<{ text: string; state: ReportState }> {
  const root = await parseSaveFile(path);

  // One pass for everything that needs the whole tree. The Python version calls
  // find_all(root, ...) once per record type, which re-walks all 39 MB each time.
  const factions: RecordNode[] = [];
  const characters: RecordNode[] = [];
  const regions: RecordNode[] = [];
  const calendars: RecordNode[] = [];
  const luaBlobs: string[] = [];
  walk(root, (node) => {
    if (isRecord(node)) {
      if (node._r === "FACTION") factions.push(node);
      else if (node._r === "CHARACTER") characters.push(node);
      else if (node._r === "REGION") regions.push(node);
      else if (node._r === "CAMPAIGN_CALENDAR") calendars.push(node);
    } else if (typeof node === "string" && node.startsWith("return {")) {
      luaBlobs.push(node);
    }
  });

  let turn: number | null = null;
  for (const calendar of calendars) {
    for (const date of findAll(calendar, "DATE")) {
      const values = children(date).filter(isInt);
      if (values.length) {
        turn = values[0];
        break;
      }
    }
    if (turn !== null) break;
  }

  const cqiToKey = new Map<number, string>();
  let player: RecordNode | null = null;
  let playerKey = "";
  for (const faction of factions) {
    // The faction key is a direct child; a deep search can surface a trait
    // string from some other faction and pick the wrong one.
    const key = children(faction).find(
      (child): child is string => typeof child === "string" && child.startsWith("troy_"),
    );
    const cqi = firstInt(faction);
    if (cqi !== null && key !== undefined) cqiToKey.set(cqi, key);
    if (player === null && key !== undefined && key.includes(playerMatch)) {
      player = faction;
      playerKey = key;
    }
  }
  if (player === null) throw new Error("player faction not found");

  const lines = [`═══ 第 ${turn} 回 ═══`];

  const resources = readResources(player);
  const parts: string[] = [];
  for (const key of RESOURCES) {
    if (!(key in resources)) continue;
    const value = resources[key];
    const old = previous?.resources?.[key];
    const delta = old === undefined ? "" : `(${signed(value - old)})`;
    parts.push(`${RESOURCE_LABEL[key]} ${value}${delta}`);
  }
  lines.push("資源: " + parts.join("  "));

  // MILITARY_FORCE's second primitive is the commanding character's id, which
  // is how a force name gets attached to a position on the map.
  const commanderOf = new Map<number, string>();
  lines.push("");
  for (const force of findAll(player, "MILITARY_FORCE")) {
    const label = firstStr(force);
    const forcePrims = prims(force);
    if (forcePrims.length > 1 && isInt(forcePrims[1])) {
      commanderOf.set(forcePrims[1], label ?? "");
    }
    // The general's own UNIT entry stores the horde's POPULATION in the slot every
    // other unit uses for its men count, so folding it into the total made
    // "12844人" mean 11536 tribespeople plus 1308 actual soldiers. Keep them
    // apart: the soldier count is what decides whether a fight is winnable.
    const units = findAll(force, "UNIT");
    let combat = 0;
    let men = 0;
    let population = 0;
    const levels: number[] = [];
    for (const unit of units) {
      const keyNodes = findAll(unit, "UNIT_RECORD_KEY");
      const key = keyNodes.length ? (firstStr(keyNodes[0]) ?? "") : "";
      const p = prims(unit);
      if (p.length < 7) continue;
      if (key.includes("_hero_")) {
        population = p[1] as number;
        continue;
      }
      combat += 1;
      men += p[1] as number;
      levels.push(p[6] as number);
    }
    const avg = levels.length ? levels.reduce((a, b) => a + b, 0) / levels.length : 0;
    const buildings = findAll(force, "MILITARY_FORCE_SLOT").filter((slot) =>
      (firstStr(slot) ?? "").startsWith("troy_amazons")
    );
    lines.push(
      `  ${label}: ${combat}/19單位 ${men}兵 平均L${fixed1(avg)} ` +
        `人口${population} 建築${buildings.length}棟`,
    );
  }

  const armyPositions: { who: string; at: Coord2 }[] = [];
  for (const character of characters) {
    const p = prims(character);
    if (p.length < 2 || p[1] !== "general") continue;
    const who = commanderOf.get(p[0] as number);
    if (who === undefined) continue;
    const coords = positions(character);
    if (coords.length) armyPositions.push({ who, at: coords[0] });
  }

  const nearest = (point: Coord2): { distance: number; who: string } | null => {
    let best: { distance: number; who: string } | null = null;
    for (const army of armyPositions) {
      const distance = Math.hypot(army.at.x - point.x, army.at.y - point.y);
      // Ties go to the lexicographically smaller label, matching Python's
      // min() over (distance, label) tuples.
      if (
        best === null || distance < best.distance ||
        (distance === best.distance && army.who < best.who)
      ) {
        best = { distance, who: army.who };
      }
    }
    return best;
  };

  const cooldowns = raidCooldowns(luaBlobs, playerKey);
  const ready: string[] = [];
  const soon: [number, string][] = [];
  for (const [key, value] of cooldowns) {
    if (value === 0) ready.push(name(key));
    else if (value > 0 && value <= 5) soon.push([value, name(key)]);
  }
  ready.sort();
  soon.sort(compareTuples);
  lines.push("");
  lines.push(`可劫掠 (${ready.length}): ` + (ready.length ? ready.join("、") : "無"));
  if (soon.length) {
    lines.push("即將解鎖: " + soon.map(([turns, label]) => `${label}(${turns}回合)`).join("、"));
  }

  // Settlements absent from the cooldown table have never been raided, so they
  // are at full loot value -- those are the ones worth walking to.
  const nearby: [number, string, string, string][] = [];
  for (const region of regions) {
    const key = prims(region).find((x): x is string => typeof x === "string");
    if (key === undefined) continue;
    const corners: Coord2[] = [];
    for (const los of findAll(region, "LINE_OF_SIGHT")) {
      for (const child of prims(los)) if (isCoord2(child)) corners.push(child);
    }
    if (!corners.length || !armyPositions.length) continue;
    const xs = corners.map((c) => c.x);
    const ys = corners.map((c) => c.y);
    const centre = {
      x: (Math.min(...xs) + Math.max(...xs)) / 2,
      y: (Math.min(...ys) + Math.max(...ys)) / 2,
    };
    const closest = nearest(centre)!;
    if (closest.distance > RAID_SCAN_RADIUS) continue;
    const cooldown = cooldowns.get(key);
    if (cooldown === undefined) {
      nearby.push([Math.round(closest.distance), closest.who, name(key), "未洗過"]);
    } else if (cooldown === 0) {
      nearby.push([Math.round(closest.distance), closest.who, name(key), "已回復"]);
    }
  }
  if (nearby.length) {
    nearby.sort(compareTuples);
    lines.push(`附近可洗 (≤${RAID_SCAN_RADIUS}):`);
    for (const [distance, who, label, state] of nearby.slice(0, 12)) {
      lines.push(`  ${who} 距離${String(distance).padStart(3)}  ${label}  ${state}`);
    }
  }

  const atWar = new Set<string>();
  const allies: string[] = [];
  const arrays = findAll(player, "DIPLOMACY_RELATIONSHIPS_ARRAY");
  if (arrays.length) {
    for (const rel of findAll(arrays[0], "OLD_DIPLOMACY_RELATIONSHIP")) {
      const p = prims(rel);
      const key = cqiToKey.get(p[0] as number);
      if (!key) continue;
      if (p[3] === "war") atWar.add(key);
      else if (p[3] === "military_allies") allies.push(name(key));
    }
  }

  const previousWars = new Set(previous?.wars ?? []);
  if (previousWars.size) {
    // Sorted for a stable report. The Python version iterates a set, so these
    // two lines come out in a different order on every run of it.
    const started = [...atWar].filter((k) => !previousWars.has(k)).map(name).sort();
    const ended = [...previousWars].filter((k) => !atWar.has(k)).map(name).sort();
    if (started.length) lines.push("⚔ 新開戰: " + started.join("、"));
    if (ended.length) lines.push("✓ 戰爭結束: " + ended.join("、"));
  }

  const threats = new Map<string, [number, string, string]>();
  for (const character of characters) {
    const p = prims(character);
    if (p.length < 2 || p[1] !== "general") continue;

    const strings: string[] = [];
    const collect = (node: EsfNode | undefined, depth = 0) => {
      if (typeof node === "string" && node) strings.push(node);
      if (isRecord(node) && depth < 5) {
        for (const child of children(node)) collect(child, depth + 1);
      }
    };
    collect(character);

    const enemy = strings.find((s) => atWar.has(s));
    if (enemy === undefined || !armyPositions.length) continue;
    const coords = positions(character);
    if (!coords.length) continue;
    const closest = nearest(coords[0])!;
    if (closest.distance <= THREAT_RADIUS) {
      // Python builds a set of (distance, enemy, who) tuples, so identical
      // triples collapse into one before being counted.
      const row: [number, string, string] = [Math.round(closest.distance), name(enemy), closest.who];
      threats.set(JSON.stringify(row), row);
    }
  }

  lines.push("");
  if (threats.size) {
    const counted = new Map<string, { who: string; enemy: string; distances: number[] }>();
    for (const [distance, enemy, who] of [...threats.values()].sort(compareTuples)) {
      const id = JSON.stringify([who, enemy]);
      const bucket = counted.get(id) ?? { who, enemy, distances: [] };
      bucket.distances.push(distance);
      counted.set(id, bucket);
    }
    lines.push(`附近敵軍 (≤${THREAT_RADIUS}):`);
    const groups = [...counted.values()].sort(
      (a, b) => Math.min(...a.distances) - Math.min(...b.distances),
    );
    for (const { who, enemy, distances } of groups) {
      const shown = [...distances].sort((a, b) => a - b).join("、");
      lines.push(`  ${who} ← ${enemy}: ${distances.length}支 距離 ${shown}`);
    }
  } else {
    lines.push(`附近敵軍 (≤${THREAT_RADIUS}): 無`);
  }

  lines.push(`交戰 ${atWar.size} 家 | 同盟: ${allies.length ? allies.join("、") : "無"}`);

  return {
    text: lines.join("\n"),
    state: {
      turn,
      resources,
      wars: [...atWar].sort(),
      file: path.split("/").pop()!,
    },
  };
}

function newestSave(saveDir: string, campaign: string | null): string | null {
  let best: { mtime: number; path: string } | null = null;
  for (const entry of Deno.readDirSync(saveDir)) {
    if (!entry.name.endsWith(".save")) continue;
    if (campaign && !entry.name.includes(campaign)) continue;
    const path = `${saveDir}/${entry.name}`;
    try {
      const mtime = Deno.statSync(path).mtime?.getTime() ?? 0;
      if (best === null || mtime > best.mtime) best = { mtime, path };
    } catch {
      continue;
    }
  }
  return best?.path ?? null;
}

/** The game writes saves incrementally; reading one mid-write gives garbage. */
async function stable(path: string, settleMs = 2000, tries = 8): Promise<boolean> {
  let last = -1;
  for (let i = 0; i < tries; i++) {
    let size: number;
    try {
      size = Deno.statSync(path).size;
    } catch {
      return false;
    }
    if (size === last && size > 0) return true;
    last = size;
    await new Promise((resolve) => setTimeout(resolve, settleMs));
  }
  return false;
}

interface Options {
  saveDir: string;
  campaign: string | null;
  faction: string;
  interval: number;
  once: boolean;
}

function parseArgs(args: string[]): Options {
  const options: Options = {
    saveDir: SAVE_DIR,
    campaign: null,
    faction: "penthesilea",
    interval: 20,
    once: false,
  };
  for (let i = 0; i < args.length; i++) {
    const [flag, inline] = args[i].split(/=(.*)/s);
    const value = () => inline ?? args[++i];
    if (flag === "--once") options.once = true;
    else if (flag === "--save-dir") options.saveDir = value();
    else if (flag === "--campaign") options.campaign = value();
    else if (flag === "--faction") options.faction = value();
    else if (flag === "--interval") options.interval = Number(value());
    else {
      console.error(`unknown argument: ${args[i]}`);
      Deno.exit(2);
    }
  }
  return options;
}

async function main(): Promise<number> {
  const options = parseArgs(Deno.args);
  LOC = await loadLoc();

  let previous: ReportState | null = null;
  try {
    previous = JSON.parse(await Deno.readTextFile(STATE)) as ReportState;
  } catch {
    previous = null;
  }
  let seen = previous?.file ?? null;

  while (true) {
    const path = newestSave(options.saveDir, options.campaign);
    const base = path?.split("/").pop();
    if (path && base !== seen && await stable(path)) {
      try {
        const { text, state } = await report(path, previous, options.faction);
        console.log(text + "\n");
        await Deno.writeTextFile(LOG, text + "\n\n", { append: true });
        await Deno.writeTextFile(STATE, JSON.stringify(state));
        previous = state;
        seen = state.file;
      } catch (error) {
        console.error(error instanceof Error ? (error.stack ?? error.message) : String(error));
        seen = base ?? null;
      }
    }
    if (options.once) return 0;
    await new Promise((resolve) => setTimeout(resolve, options.interval * 1000));
  }
}

if (import.meta.main) {
  Deno.exit(await main());
}
