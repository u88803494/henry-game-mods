/**
 * Reduce a batch of save files to one JSON line each, for building a campaign
 * history across every turn.
 *
 *     deno run -A history.ts --faction penthesilea save1.save save2.save ...
 *
 * One save per invocation is the unit of parallelism: a parse is CPU-bound and
 * takes ~2.5s, so `xargs -P 8` beats any in-process threading we could write,
 * and it keeps this file a straight script with no worker plumbing.
 */
import { children, findAll, isCoord2, isInt, parseSaveFile, walk } from "./esf.ts";
import type { Coord2, EsfNode, RecordNode } from "./esf.ts";
import { displayName, loadLoc } from "./loc.ts";

const RESOURCES = ["troy_food", "troy_wood", "troy_stones", "troy_bronze", "troy_gold"];

function prims(node: EsfNode | undefined): EsfNode[] {
  return children(node).filter((c) => !(c && typeof c === "object" && "_r" in c));
}
function firstStr(node: EsfNode | undefined, depth = 0, limit = 6): string | null {
  if (typeof node === "string" && node) return node;
  if (depth < limit && node && typeof node === "object" && "_r" in node) {
    for (const c of children(node)) {
      const f = firstStr(c, depth + 1, limit);
      if (f) return f;
    }
  }
  return null;
}
function firstInt(node: EsfNode | undefined, depth = 0, limit = 6): number | null {
  if (isInt(node)) return node;
  if (depth < limit && node && typeof node === "object" && "_r" in node) {
    for (const c of children(node)) {
      const f = firstInt(c, depth + 1, limit);
      if (f !== null) return f;
    }
  }
  return null;
}
function positions(node: EsfNode | undefined, depth = 0, limit = 8, out: Coord2[] = []): Coord2[] {
  if (isCoord2(node)) out.push(node);
  if (depth < limit && node && typeof node === "object" && "_r" in node) {
    for (const c of children(node)) positions(c, depth + 1, limit, out);
  }
  return out;
}

async function summarise(path: string, match: string) {
  const root = await parseSaveFile(path);
  const loc = await loadLoc();
  const nm = (k: string) => displayName(loc, k, k);

  // Exact-ish player lookup: take the FIRST faction whose own key matches, so a
  // same-named champion faction (troy_adi_trj_penthesilea_champion) can't win.
  const cqi = new Map<number, string>();
  let player: RecordNode | null = null;
  let playerKey = "";
  for (const f of findAll(root, "FACTION")) {
    const key = children(f).find((c): c is string => typeof c === "string" && c.startsWith("troy_"));
    const id = firstInt(f);
    if (id !== null && key) cqi.set(id, key);
    if (!player && key && key.includes(match)) { player = f; playerKey = key; }
  }
  if (!player) throw new Error(`player faction matching "${match}" not found`);

  let turn: number | null = null;
  for (const cal of findAll(root, "CAMPAIGN_CALENDAR")) {
    for (const date of findAll(cal, "DATE")) {
      const v = children(date).filter(isInt);
      if (v.length) { turn = v[0]; break; }
    }
    if (turn !== null) break;
  }

  const resources: Record<string, number> = {};
  for (const pool of findAll(player, "POOLED_RESOURCE")) {
    const seq = children(pool);
    for (let i = 0; i < seq.length - 2; i++) {
      const [k, v, fac] = [seq[i], seq[i + 1], seq[i + 2]];
      if (typeof k !== "string" || !isInt(v)) continue;
      if (!(fac && typeof fac === "object" && "_r" in fac && fac._r === "POOLED_RESOURCE_FACTOR")) continue;
      if (RESOURCES.includes(k) && !(k in resources)) resources[k] = v;
    }
  }

  // A settled faction's MILITARY_FORCE list includes every settlement garrison,
  // which the player never commands. Only a force whose second primitive is a
  // live "general" CHARACTER is a field army; counting the rest inflated Ithaca
  // from 4 real armies to 30.
  const generals = new Set<number>();
  for (const ch of findAll(root, "CHARACTER")) {
    const p = prims(ch);
    if (p.length >= 2 && p[1] === "general" && isInt(p[0])) generals.add(p[0]);
  }
  const commanderOf = new Map<number, string>();
  const armies = [];
  const garrisons = { count: 0, men: 0 };
  for (const force of findAll(player, "MILITARY_FORCE")) {
    const label = firstStr(force) ?? "";
    const fp = prims(force);
    if (fp.length > 1 && isInt(fp[1])) commanderOf.set(fp[1], label);
    let combat = 0, men = 0, population = 0;
    const levels: number[] = [];
    for (const unit of findAll(force, "UNIT")) {
      const kn = findAll(unit, "UNIT_RECORD_KEY");
      const key = kn.length ? (firstStr(kn[0]) ?? "") : "";
      const p = prims(unit);
      if (p.length < 7) continue;
      if (key.includes("_hero_")) { population = p[1] as number; continue; }
      combat++; men += p[1] as number; levels.push(p[6] as number);
    }
    const buildings = findAll(force, "MILITARY_FORCE_SLOT")
      .filter((s) => (firstStr(s) ?? "").startsWith("troy_")).length;
    if (!(fp.length > 1 && isInt(fp[1]) && generals.has(fp[1]))) {
      garrisons.count++;
      garrisons.men += men;
      continue;
    }
    armies.push({
      name: nm(label), combat, men, population, buildings,
      avgLevel: levels.length ? +(levels.reduce((a, b) => a + b, 0) / levels.length).toFixed(2) : 0,
    });
  }

  let wars = 0, allies: string[] = [];
  const arrays = findAll(player, "DIPLOMACY_RELATIONSHIPS_ARRAY");
  if (arrays.length) {
    for (const rel of findAll(arrays[0], "OLD_DIPLOMACY_RELATIONSHIP")) {
      const p = prims(rel);
      const key = isInt(p[0]) ? cqi.get(p[0]) : undefined;
      if (!key || p.length < 4) continue;
      if (p[3] === "war") wars++;
      else if (p[3] === "military_allies") allies.push(nm(key));
    }
  }

  // Leader position, for reconstructing the march route.
  let leader: Coord2 | null = null;
  for (const ch of findAll(root, "CHARACTER")) {
    const p = prims(ch);
    if (p.length < 2 || p[1] !== "general" || !isInt(p[0]) || !commanderOf.has(p[0])) continue;
    const c = positions(ch);
    if (c.length) { leader = c[0]; break; }
  }

  // How many settlements this faction has ever triggered a capture bonus on.
  let raided = 0;
  walk(root, (n) => {
    if (typeof n === "string" && n.startsWith("return {") && n.includes(playerKey)) {
      const m = n.match(new RegExp(`\\["${playerKey}"\\]=\\{([\\s\\S]*?)\\},\\}?`));
      if (m) raided = Math.max(raided, (m[1].match(/\["troy_main_[\w]+"\]=/g) ?? []).length);
    }
  });

  return {
    file: path.split("/").pop(), turn, faction: playerKey, factionName: nm(playerKey),
    resources, armies, garrisons, wars, allies, raidedSettlements: raided,
    leader: leader ? [+leader.x.toFixed(1), +leader.y.toFixed(1)] : null,
    soldiers: armies.reduce((a, b) => a + b.men, 0),
    population: armies.reduce((a, b) => a + b.population, 0),
  };
}

const args = [...Deno.args];
let match = "penthesilea";
const paths: string[] = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--faction") match = args[++i];
  else paths.push(args[i]);
}
for (const p of paths) {
  try {
    console.log(JSON.stringify(await summarise(p, match)));
  } catch (e) {
    console.error(`[skip] ${p}: ${e instanceof Error ? e.message : e}`);
  }
}
