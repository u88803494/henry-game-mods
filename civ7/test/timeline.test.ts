import assert from "node:assert/strict";
import { test } from "node:test";
import type { Save } from "../src/save.ts";
import { currentLine, currentStretch } from "../src/timeline.ts";

const save = (age: string, turn: number, rival = "LEADER_CONFUCIUS"): Save => ({
  age,
  turn,
  players: [{ id: 1, leader: rival, civ: "CIVILIZATION_HAN" }],
  cities: [],
  history: {},
});
const turns = (saves: Save[]) => currentLine(saves).map((s) => `${s.age} ${s.turn}`);

test("正常玩下去，換時代也接得上", () => {
  assert.deepEqual(turns([save("ANTIQUITY", 80), save("ANTIQUITY", 81), save("EXPLORATION", 1)]), [
    "ANTIQUITY 80",
    "ANTIQUITY 81",
    "EXPLORATION 1",
  ]);
});

test("讀舊檔重玩，放棄的回合不算", () => {
  const saves = [save("ANTIQUITY", 60), save("ANTIQUITY", 81), save("EXPLORATION", 11), save("ANTIQUITY", 62)];
  assert.deepEqual(turns(saves), ["ANTIQUITY 60", "ANTIQUITY 62"]);
});

test("對手不同的另一場不會混進來", () => {
  assert.deepEqual(turns([save("ANTIQUITY", 1, "LEADER_AMINA"), save("ANTIQUITY", 5)]), ["ANTIQUITY 5"]);
});

test("Logs 換時代後只看新時代的回合", () => {
  const rows = [80, 81, 81, 1, 1, 2].map((turn) => ({ turn }));
  assert.deepEqual(currentStretch(rows).map((r) => r.turn), [1, 1, 2]);
});

test("Logs 沒有倒退就全留", () => {
  const rows = [8, 9, 9, 10].map((turn) => ({ turn }));
  assert.equal(currentStretch(rows).length, 4);
});
