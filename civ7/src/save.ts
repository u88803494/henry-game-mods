import { readFileSync } from "node:fs";
import { inflateSave } from "./inflate.ts";

export type City = {
  /** 遊戲內部的名字，例如 LOC_CITY_NAME_PERSIA1。沒看過自己改名的城市，可能直接是文字 */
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
  return check({
    age: readAge(header),
    turn: readTurn(header),
    players: readPlayers(header),
    cities: readCities(body),
    history: readHistory(body),
  });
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
    // 選隨機的玩家先寫 RANDOM，後面才是真正的文明；城邦和空位用的假文明不算
    const civ = findAll(header, uint32(CIV_KEY))
      .filter((civAt) => civAt > at && civAt < (starts[i + 1] ?? header.length))
      .map((civAt) => readHeaderText(header, civAt))
      .find((text) => /^CIVILIZATION_(?!LEVEL_|PLACEHOLDER_|NONE$)/.test(text));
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

/** 每筆城市紀錄都有這 20 bytes，後面依序是 x、y、-1，再來是城名。 */
const CITY_MARK = Buffer.from("36c07f9800040000d209ea5e0204000008000000", "hex");

function readCities(body: Buffer): City[] {
  return findAll(body, CITY_MARK).map((mark) => {
    const name = mark + 45;
    const end = name + body.readUInt32LE(name - 4);
    return {
      key: body.toString("utf8", name, end),
      x: body.readInt32LE(name - 25),
      y: body.readInt32LE(name - 21),
      owner: body.readInt32LE(name - 289),
      population: body.readInt32LE(end + 28),
      isTown: body.readInt32LE(end + 4) === 0,
    };
  });
}

/** 資料集分兩種：1 是每回合一個數值，2 是那回合發生幾次。這裡只要 1。 */
const PER_TURN = 1;

/** 每個資料集緊接著下一個，接不上就代表讀歪了。數值以 1/256 為單位。 */
function readHistory(body: Buffer): History {
  const history: History = {};
  const prefix = "REPLAYDATASET_";
  let at = body.indexOf(prefix);
  while (at !== -1) {
    const idEnd = at + body.readUInt32LE(at - 4);
    const id = body.toString("latin1", at + prefix.length, idEnd);
    const info = idEnd + 4 + body.readUInt32LE(idEnd); // 跳過顯示用的標題
    const kind = body[info + 5];
    const start = info + 13;
    const end = start + body.readUInt32LE(info + 9) * 12;
    const next = body.indexOf(prefix, start);
    if (end > body.length || (next !== -1 && next !== end + 4)) throw new Error(`歷史數值 ${id} 的長度不對`);

    if (kind === PER_TURN) {
      const series: Record<number, Record<number, number>> = {};
      for (let pos = start; pos < end; pos += 12) {
        const player = body.readUInt32LE(pos);
        const turn = body.readUInt32LE(pos + 4);
        (series[player] ??= {})[turn] = body.readInt32LE(pos + 8) / 256;
      }
      history[id] = series;
    }
    at = next;
  }
  return history;
}

/** 遊戲更新改了格式時，寧可報錯，也不要印出少了城市的戰報 */
function check(save: Save): Save {
  for (const id of ["SCIENCEPERTURN", "CULTURE", "TOTALGOLD"]) {
    if (!save.history[id]) throw new Error(`找不到歷史數值 ${id}，遊戲可能改了存檔格式`);
  }
  // 第 1 回合還沒建城，沒有城市是正常的
  if (save.turn > 1 && save.cities.length === 0) throw new Error("一座城市都沒讀到，遊戲可能改了存檔格式");
  return save;
}

function uint32(value: number): Buffer {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(value);
  return bytes;
}
