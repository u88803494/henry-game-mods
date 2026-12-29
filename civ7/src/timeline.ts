import type { Save } from "./save.ts";

export const AGES = ["ANTIQUITY", "EXPLORATION", "MODERN"];

/**
 * 從所有存檔（照存檔時間排好）挑出目前這一場、目前這條線。
 *
 * 讀舊檔重玩時，後來放棄的回合要拿掉，不然「現在」會是已經不算數的那個。
 * 所以每放進一個存檔，就丟掉先前同回合和更後面的。
 */
export function currentLine(saves: Save[]): Save[] {
  // 存檔裡沒找到「哪一場」的編號，先用對手名單分辨
  const game = (save: Save) => save.players.map((p) => p.leader).join();
  const position = (save: Save) => AGES.indexOf(save.age) * 1000 + save.turn;

  const latest = saves.at(-1);
  let line: Save[] = [];
  for (const save of saves) {
    if (game(save) !== game(latest!)) continue;
    line = [...line.filter((earlier) => position(earlier) < position(save)), save];
  }
  return line;
}

/** Logs 的回合只會往前。突然變小就是換時代或讀了舊檔，只留最後一段。 */
export function currentStretch<T extends { turn: number }>(rows: T[]): T[] {
  const start = rows.findLastIndex((row, i) => i > 0 && row.turn < rows[i - 1].turn);
  return start === -1 ? rows : rows.slice(start);
}
