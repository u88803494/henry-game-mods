import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { backup } from "./backup.ts";
import { latestLogs, readEvents, readStats } from "./logs.ts";
import { zh } from "./names.ts";
import { BACKUP } from "./paths.ts";
import { type City, parseSave, type Save } from "./save.ts";

const ME = 0;
const AGES = ["ANTIQUITY", "EXPLORATION", "MODERN"];
const AGE_NAMES: Record<string, string> = { ANTIQUITY: "古典", EXPLORATION: "探索", MODERN: "近代" };

/** 目前這一場的所有存檔，從早排到晚。同一回合有好幾個就留最後存的。 */
function loadGame(): Save[] {
  const folder = join(BACKUP, "saves");
  const saves = readdirSync(folder)
    .filter((name) => name.endsWith(".Civ7Save"))
    .map((name) => join(folder, name))
    .sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs)
    .flatMap((path) => {
      try {
        return [parseSave(path)];
      } catch (error) {
        console.error(`跳過 ${path}：${(error as Error).message}`);
        return [];
      }
    });
  const latest = saves.at(-1);
  if (!latest) throw new Error(`${folder} 裡沒有可以讀的存檔`);

  // 存檔裡沒找到「哪一場」的編號，先用對手名單分辨
  const game = (save: Save) => save.players.map((p) => p.leader).join();
  const byTurn = new Map<string, Save>();
  for (const save of saves) if (game(save) === game(latest)) byTurn.set(`${save.age} ${save.turn}`, save);
  return [...byTurn.values()].sort((a, b) => AGES.indexOf(a.age) - AGES.indexOf(b.age) || a.turn - b.turn);
}

const when = (save: Save) => `${AGE_NAMES[save.age] ?? save.age} ${save.turn}`;
const place = (city: City) => `${city.x},${city.y}`;

function ownerName(save: Save, id: number): string {
  if (id === ME) return "我";
  const player = save.players.find((p) => p.id === id);
  return player ? zh(`LOC_${player.leader}_NAME`) : "獨立勢力";
}

function describeNow(save: Save): string[] {
  const lines = [`## 現在：${when(save)}`, ""];

  const logs = latestLogs();
  const stats = logs ? readStats(logs) : [];
  const turn = Math.max(...stats.map((s) => s.turn));
  // Logs 只記得最近一次開遊戲，回合跟存檔差太多就不是同一段
  const fresh = stats.length > 0 && Math.abs(turn - save.turn) <= 1;
  if (fresh) {
    lines.push(
      "Logs 裡每家最新的一筆。對手要等你按下一回合才會更新，所以常常晚一回合。",
      "",
      "| 玩家 | 文明 | 回合 | 城市＋城鎮／上限 | 陸軍 | 海軍 | 金幣（每回合） | 科技 | 文化 | 生產 | 食物 | 幸福 | 影響力 |",
      "|---|---|---|---|---|---|---|---|---|---|---|---|---|",
    );
    const newest = new Map(stats.sort((a, b) => a.turn - b.turn).map((s) => [s.player, s]));
    for (const s of [...newest.values()].sort((a, b) => a.player - b.player)) {
      const player = save.players.find((p) => p.id === s.player);
      if (!player) continue;
      lines.push(
        `| ${ownerName(save, s.player)} | ${zh(`LOC_${player.civ}_NAME`)} | ${s.turn} | ${s.cities}＋${s.towns}／${s.settlementCap} | ${s.landUnits} | ${s.navalUnits} | ${s.gold}（${s.goldPerTurn}） | ${s.science} | ${s.culture} | ${s.production} | ${s.food} | ${s.happiness} | ${s.influence} |`,
      );
    }
    lines.push("");
  } else {
    lines.push("沒有同一回合的 Logs，只有存檔裡的城市資料。", "");
  }

  for (const owner of [...new Set(save.cities.map((c) => c.owner))].sort((a, b) => a - b)) {
    const list = save.cities
      .filter((c) => c.owner === owner)
      .sort((a, b) => b.population - a.population)
      .map((c) => `${zh(c.key)}${c.isTown ? "" : "（城市）"} ${c.population}`);
    lines.push(`- ${ownerName(save, owner)}：${list.join("、")}`);
  }

  if (logs && fresh) {
    const events = readEvents(logs).filter((e) => e.turn >= turn - 1);
    lines.push("", "最近兩回合的事件：", "", ...events.map((e) => `- 第 ${e.turn} 回合 ${e.text}`));
  }
  return lines;
}

/** 比較前後兩個存檔，寫出城市的變化。用座標認城市，因為名字會改、位置不會。 */
function describeChanges(before: Save, after: Save): string[] {
  const changes: string[] = [];
  const old = new Map(before.cities.map((c) => [place(c), c]));
  for (const city of after.cities) {
    const was = old.get(place(city));
    old.delete(place(city));
    const name = zh(city.key);
    if (!was) {
      changes.push(`${ownerName(after, city.owner)}多了${name}`);
      continue;
    }
    if (was.owner !== city.owner) {
      changes.push(`${name}從${ownerName(before, was.owner)}變成${ownerName(after, city.owner)}的`);
    }
    if (was.isTown !== city.isTown && city.owner === ME) {
      changes.push(`${name}${city.isTown ? "變回城鎮" : "升成城市"}`);
    }
  }
  for (const gone of old.values()) changes.push(`${zh(gone.key)}（${ownerName(before, gone.owner)}）不見了`);
  return changes;
}

function describeTimeline(saves: Save[]): string[] {
  const lines = ["## 城市變化", "", "只能看出兩個存檔之間變了什麼，不一定是當回合發生的。", ""];
  for (let i = 1; i < saves.length; i++) {
    const changes = describeChanges(saves[i - 1], saves[i]);
    if (changes.length) lines.push(`- **${when(saves[i - 1])} → ${when(saves[i])}**：${changes.join("；")}`);
  }

  lines.push("", "## 每回合數值", "", "遊戲自己記在存檔裡的，格式是「我／對手裡最高的」。", "");
  lines.push("| 回合 | 科技 | 文化 | 存款 |", "|---|---|---|---|");
  for (const age of AGES) {
    const last = saves.filter((s) => s.age === age).at(-1);
    if (!last) continue;
    const turns = Object.keys(last.history.SCIENCEPERTURN?.[ME] ?? {}).map(Number);
    const latest = Math.max(...turns);
    // 長的時代每 10 回合列一次，最近 10 回合全列
    for (const turn of turns.filter((t) => t % 10 === 0 || t > latest - 10)) {
      const cells = ["SCIENCEPERTURN", "CULTURE", "TOTALGOLD"].map((id) => {
        const rivals = last.players.filter((p) => p.id !== ME).map((p) => last.history[id]?.[p.id]?.[turn] ?? 0);
        return `${Math.round(last.history[id]?.[ME]?.[turn] ?? 0)}／${Math.round(Math.max(0, ...rivals))}`;
      });
      lines.push(`| ${AGE_NAMES[age]} ${turn} | ${cells.join(" | ")} |`);
    }
  }
  return lines;
}

backup();
const saves = loadGame();
console.log([...describeNow(saves.at(-1)!), "", ...describeTimeline(saves)].join("\n"));
