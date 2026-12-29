import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { BACKUP } from "./paths.ts";

/** Player_Stats.csv 的一列：某個玩家在某回合的狀況 */
export type Stats = {
  turn: number;
  player: number;
  cities: number;
  towns: number;
  settlementCap: number;
  landUnits: number;
  navalUnits: number;
  gold: number;
  goldPerTurn: number;
  science: number;
  culture: number;
  production: number;
  food: number;
  happiness: number;
  influence: number;
};

/** 最近一次開遊戲的 Logs 資料夾 */
export function latestLogs(): string | undefined {
  const root = join(BACKUP, "logs");
  if (!existsSync(root)) return undefined;
  const last = readdirSync(root).filter((name) => statSync(join(root, name)).isDirectory()).sort().at(-1);
  return last && join(root, last);
}

export function readStats(folder: string): Stats[] {
  // 遊戲可能正寫到一半，欄位不齊的那列不要
  return readRows(folder, "Player_Stats.csv").filter((row) => row.length >= 21).map((row) => {
    const n = row.map(Number);
    return {
      turn: n[0], player: n[1], cities: n[2], towns: n[3], settlementCap: n[4],
      landUnits: n[9], navalUnits: n[10], gold: n[13], science: n[14], culture: n[15],
      goldPerTurn: n[16], production: n[17], food: n[18], happiness: n[19], influence: n[20],
    };
  });
}

/** 蓋房子、採資源這類每回合一堆的事件不列 */
const ROUTINE = /CONSTRUCT_BUILDING|GATHER_RESOURCE|POPULATION_HEIGHT|FIND_RIVER|POLICY_SLOTS|TRADITION_|TRAIN_UNIT/;

/** 只讀某個文明（繁中名稱）的事件 */
export function readEvents(folder: string, civ: string): { turn: number; text: string }[] {
  return readRows(folder, "Game_Gossip.csv")
    .filter((row) => row[2] === civ && !ROUTINE.test(row[5]))
    .map((row) => ({ row, details: row.slice(6).filter(Boolean) }))
    .filter(({ details }) => details.length > 0) // 有些事件遊戲沒寫內容，列了也看不出什麼
    .map(({ row, details }) => ({
      turn: Number(row[0]),
      text: `${row[5].replace("GOSSIP_", "")} ${details.join("、")}`,
    }));
}

function readRows(folder: string, file: string): string[][] {
  const path = join(folder, file);
  if (!existsSync(path)) return [];
  const [, ...lines] = readFileSync(path, "utf8").split(/\r?\n/).filter(Boolean);
  return lines.map((line) => line.split(",").map((cell) => cell.trim()));
}
