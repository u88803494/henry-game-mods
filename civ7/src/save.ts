import { readFileSync } from "node:fs";
import { inflateSave } from "./inflate.ts";

export type City = {
  /** 遊戲內部的名字，例如 LOC_CITY_NAME_PERSIA1 */
  key: string;
  x: number;
  y: number;
  /** 目前擁有者的玩家編號，0 是你自己 */
  owner: number;
  population: number;
  isTown: boolean;
};

export type Player = { id: number; leader: string; civ: string };

/** 遊戲自己記的歷史曲線，例如每回合科技。series[玩家編號][回合] = 數值 */
export type History = Record<string, Record<number, Record<number, number>>>;

export type Save = {
  age: string;
  turn: number;
  players: Player[];
  cities: City[];
  history: History;
};

export function parseSave(path: string): Save {
  const file = readFileSync(path);
  const body = inflateSave(file);
  // 壓縮資料前面有一段沒壓縮的檔頭，放回合、時代、玩家
  const header = file.subarray(0, file.indexOf(Buffer.from([0, 0, 1, 0, 0x78, 0x9c])));
  return {
    age: readAge(header),
    turn: readTurn(header),
    players: readPlayers(header),
    cities: readCities(body),
    history: readHistory(body),
  };
}

function readAge(header: Buffer): string {
  const age = /LOC_AGE_([A-Z]+)_NAME/.exec(header.toString("latin1"))?.[1];
  if (!age) throw new Error("檔頭找不到時代");
  return age;
}

const TURN_KEY = 0xbde62c9d;

function readTurn(header: Buffer): number {
  const at = header.indexOf(uint32(TURN_KEY));
  if (at === -1) throw new Error("檔頭找不到回合");
  return header.readUInt32LE(at + 20);
}

const LEADER_KEY = 0xc18cfb0f;
const CIV_KEY = 0xde409776;

/** 每個玩家一段：先是玩家編號，接著領袖，再接著文明 */
function readPlayers(header: Buffer): Player[] {
  const starts = findAll(header, uint32(LEADER_KEY)).filter((at) => readHeaderText(header, at).startsWith("LEADER_"));
  const all = starts.map((at, i) => {
    // 換時代後同一段會先出現一個 RANDOM，後面那個才是真正的文明
    const civ = findAll(header, uint32(CIV_KEY))
      .filter((civAt) => civAt > at && civAt < (starts[i + 1] ?? header.length))
      .map((civAt) => readHeaderText(header, civAt))
      .find((text) => text.startsWith("CIVILIZATION_") && !text.startsWith("CIVILIZATION_LEVEL_"));
    return { id: header.readUInt32LE(at - 4), leader: readHeaderText(header, at), civ: civ ?? "UNKNOWN" };
  });

  // 同一個玩家可能出現兩段，留有寫文明的那段
  const players = new Map<number, Player>();
  for (const player of all) {
    const known = players.get(player.id);
    if (!known || known.civ === "UNKNOWN") players.set(player.id, player);
  }
  return [...players.values()].sort((a, b) => a.id - b.id);
}

function findAll(data: Buffer, pattern: Buffer): number[] {
  const found: number[] = [];
  for (let at = data.indexOf(pattern); at !== -1; at = data.indexOf(pattern, at + 1)) found.push(at);
  return found;
}

function readHeaderText(header: Buffer, keyAt: number): string {
  const length = header.readUInt16LE(keyAt + 12);
  return header.toString("latin1", keyAt + 20, keyAt + 20 + length).replace(/\0.*$/s, "");
}

/**
 * 城市紀錄沒有目錄可查，所以從城名找起：
 * 城名前面固定有三個彼此對得上的數字，三個都符合才算城市。
 */
function readCities(body: Buffer): City[] {
  const cities: City[] = [];
  for (let name = body.indexOf("LOC_"); name !== -1; name = body.indexOf("LOC_", name + 1)) {
    if (name < 400) continue;
    const length = body.readUInt32LE(name - 4);
    const isCityRecord =
      length >= 8 &&
      length <= 80 &&
      body.readUInt32LE(name - 8) === 1 &&
      body.readUInt32LE(name - 12) === length + 12 &&
      body.readInt32LE(name - 17) === -1;
    if (!isCityRecord) continue;

    const key = body.toString("latin1", name, name + length);
    if (!/^[A-Z0-9_]+$/.test(key)) continue;
    const end = name + length;
    cities.push({
      key,
      x: body.readInt32LE(name - 25),
      y: body.readInt32LE(name - 21),
      owner: body.readInt32LE(name - 289),
      population: body.readInt32LE(end + 28),
      isTown: body.readInt32LE(end + 4) === 0,
    });
  }
  return cities;
}

/** 只讀「每回合一個數值」的曲線，數值以 1/256 為單位 */
function readHistory(body: Buffer): History {
  const history: History = {};
  const prefix = "REPLAYDATASET_";
  for (let at = body.indexOf(prefix); at !== -1; at = body.indexOf(prefix, at + 1)) {
    const idLength = body.readUInt32LE(at - 4);
    if (idLength < prefix.length || idLength > 80) continue;
    const id = body.toString("latin1", at + prefix.length, at + idLength);
    let pos = at + idLength;
    pos += 4 + body.readUInt32LE(pos); // 跳過顯示用的標題
    const count = body.readUInt32LE(pos + 9);
    pos += 13;

    const series: Record<number, Record<number, number>> = {};
    for (let i = 0; i < count; i++, pos += 12) {
      const player = body.readUInt32LE(pos);
      const turn = body.readUInt32LE(pos + 4);
      (series[player] ??= {})[turn] = body.readInt32LE(pos + 8) / 256;
    }
    history[id] = series;
  }
  return history;
}

function uint32(value: number): Buffer {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(value);
  return bytes;
}
