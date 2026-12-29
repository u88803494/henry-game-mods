import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { backup } from "./backup.ts";
import { latestLogs, readEvents, readStats } from "./logs.ts";
import { zh } from "./names.ts";
import { BACKUP } from "./paths.ts";
import { type City, parseSave, type Save } from "./save.ts";
import { AGES, currentLine, currentStretch } from "./timeline.ts";

// 只列自己的資料。存檔和 Logs 裡也有對手的，列出來等於作弊。
const ME = 0;
const AGE_NAMES: Record<string, string> = { ANTIQUITY: "古典", EXPLORATION: "探索", MODERN: "近代" };

/** 目前這一場的存檔，從早排到晚。同一回合有好幾個就留最後存的。 */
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
  if (saves.length === 0) throw new Error(`${folder} 裡沒有可以讀的存檔`);
  return currentLine(saves);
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

  const me = save.players.find((p) => p.id === ME);
  const logs = latestLogs();
  const stats = logs ? currentStretch(readStats(logs)).filter((s) => s.player === ME) : [];
  const now = stats.at(-1);
  // Logs 只記得最近一次開遊戲，回合跟存檔差太多就不是同一段
  const fresh = now !== undefined && Math.abs(now.turn - save.turn) <= 1;
  if (fresh) {
    lines.push(
      "| 文明 | 回合 | 城市＋城鎮／上限 | 陸軍 | 海軍 | 金幣（每回合） | 科技 | 文化 | 生產 | 食物 | 幸福 | 影響力 |",
      "|---|---|---|---|---|---|---|---|---|---|---|---|",
      `| ${me ? zh(`LOC_${me.civ}_NAME`) : ""} | ${now.turn} | ${now.cities}＋${now.towns}／${now.settlementCap} | ${now.landUnits} | ${now.navalUnits} | ${now.gold}（${now.goldPerTurn}） | ${now.science} | ${now.culture} | ${now.production} | ${now.food} | ${now.happiness} | ${now.influence} |`,
      "",
    );
  } else {
    lines.push("沒有同一回合的 Logs，只有存檔裡的城市資料。", "");
  }

  const cities = save.cities
    .filter((c) => c.owner === ME)
    .sort((a, b) => b.population - a.population)
    .map((c) => `${zh(c.key)}${c.isTown ? "" : "（城市）"} ${c.population}`);
  lines.push(`城市和人口：${cities.join("、")}`);

  if (logs && fresh && me) {
    const events = currentStretch(readEvents(logs, zh(`LOC_${me.civ}_NAME`))).filter((e) => e.turn >= now.turn - 1);
    lines.push("", "最近兩回合的事件：", "", ...events.map((e) => `- 第 ${e.turn} 回合 ${e.text}`));
  }
  return lines;
}

/** 比較前後兩個存檔，寫出自己城市的變化。用座標認城市，因為名字會改、位置不會。 */
function describeChanges(before: Save, after: Save): string[] {
  const changes: string[] = [];
  const old = new Map(before.cities.map((c) => [place(c), c]));
  for (const city of after.cities) {
    const was = old.get(place(city));
    old.delete(place(city));
    if (city.owner !== ME && was?.owner !== ME) continue;
    const name = zh(city.key);
    if (!was) {
      changes.push(`${ownerName(after, city.owner)}多了${name}`);
      continue;
    }
    if (was.key !== city.key) changes.push(`${zh(was.key)}改名${name}`);
    if (was.owner !== city.owner) {
      changes.push(`${name}從${ownerName(before, was.owner)}變成${ownerName(after, city.owner)}的`);
    }
    if (was.isTown !== city.isTown && city.owner === ME) {
      changes.push(`${name}${city.isTown ? "變回城鎮" : "升成城市"}`);
    }
  }
  for (const gone of old.values()) if (gone.owner === ME) changes.push(`${zh(gone.key)}不見了`);
  return changes;
}

function describeTimeline(saves: Save[]): string[] {
  const lines = ["## 城市變化", "", "只能看出兩個存檔之間變了什麼，不一定是當回合發生的。", ""];
  for (let i = 1; i < saves.length; i++) {
    const changes = describeChanges(saves[i - 1], saves[i]);
    if (changes.length) lines.push(`- **${when(saves[i - 1])} → ${when(saves[i])}**：${changes.join("；")}`);
  }

  lines.push("", "## 每回合數值", "", "遊戲自己記在存檔裡的。存款是當回合收入入帳前的，所以比上面的金幣少。", "");
  lines.push("| 回合 | 科技 | 文化 | 存款（入帳前） |", "|---|---|---|---|");
  for (const age of AGES) {
    const last = saves.filter((s) => s.age === age).at(-1);
    if (!last) continue;
    const turns = Object.keys(last.history.SCIENCEPERTURN?.[ME] ?? {}).map(Number);
    const latest = Math.max(...turns);
    // 長的時代每 10 回合列一次，最近 10 回合全列
    for (const turn of turns.filter((t) => t % 10 === 0 || t > latest - 10)) {
      const cells = ["SCIENCEPERTURN", "CULTURE", "TOTALGOLD"].map((id) => Math.round(last.history[id]?.[ME]?.[turn] ?? 0));
      lines.push(`| ${AGE_NAMES[age]} ${turn} | ${cells.join(" | ")} |`);
    }
  }
  return lines;
}

try {
  backup();
} catch (error) {
  console.error(`這次沒備份成功，改用之前的備份：${(error as Error).message}`);
}
const saves = loadGame();
console.log([...describeNow(saves.at(-1)!), "", ...describeTimeline(saves)].join("\n"));
