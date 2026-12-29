import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, utimesSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { BACKUP, GAME_DATA } from "./paths.ts";

/**
 * 把存檔和 Logs 抄一份出來，已經抄過的會跳過。
 *
 * - 自動存檔會被下一場蓋掉，所以備份檔名加上存檔時間。
 * - Logs 每次開遊戲都會清空重寫，所以每次開遊戲各放一個資料夾。
 */
export function backup(): { saves: number; logs: number } {
  let saves = 0;
  const saveRoot = join(GAME_DATA, "Saves/Single");
  for (const file of readdirSync(saveRoot, { recursive: true }) as string[]) {
    if (!file.endsWith(".Civ7Save")) continue;
    const from = join(saveRoot, file);
    const name = `${stamp(statSync(from).mtime)} ${basename(file)}`;
    if (copyIfChanged(from, join(BACKUP, "saves", name))) saves++;
  }

  let logs = 0;
  const logRoot = join(GAME_DATA, "Logs");
  // Startup.log 只在開遊戲時寫一次，拿它的時間當「這次開遊戲」的名字
  const launch = stamp(statSync(join(logRoot, "Startup.log")).mtime);
  // 只抄 .csv：.log 裡有登入權杖和本機路徑，不要抄
  const files = readdirSync(logRoot).filter((file) => file.endsWith(".csv"));
  const folder = logFolder(logRoot, files, join(BACKUP, "logs", launch));
  for (const file of files) if (copyIfChanged(join(logRoot, file), join(folder, file))) logs++;
  return { saves, logs };
}

/**
 * Logs 平常只會往後加。內容接不上之前的備份，就是遊戲清空重寫了，
 * 這時換一個新資料夾（名字後面加 -02、-03…），不蓋掉舊的。
 */
function logFolder(logRoot: string, files: string[], base: string): string {
  let folder = base;
  for (let i = 2; existsSync(folder); i++) {
    const next = `${base}-${String(i).padStart(2, "0")}`;
    const continues = files.every((file) => {
      const copy = join(folder, file);
      if (!existsSync(copy)) return true;
      const old = readFileSync(copy);
      return readFileSync(join(logRoot, file)).subarray(0, old.length).equals(old);
    });
    if (continues && !existsSync(next)) return folder;
    folder = next;
  }
  return folder;
}

function copyIfChanged(from: string, to: string): boolean {
  const source = statSync(from);
  if (existsSync(to)) {
    const copy = statSync(to);
    if (copy.size === source.size && Math.abs(copy.mtimeMs - source.mtimeMs) < 1000) return false;
  }
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
  utimesSync(to, source.atime, source.mtime); // 保留原本的時間，之後靠它排先後
  return true;
}

/** 2026-12-29 09.59.33（本機時間） */
function stamp(date: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  const day = [date.getFullYear(), two(date.getMonth() + 1), two(date.getDate())].join("-");
  return `${day} ${[date.getHours(), date.getMinutes(), date.getSeconds()].map(two).join(".")}`;
}

// 直接執行這個檔案才印結果，被 report.ts 引用時不印
if (process.argv[1] === import.meta.filename) {
  const { saves, logs } = backup();
  console.log(`新增或更新：存檔 ${saves} 個、Logs ${logs} 個 → ${BACKUP}`);
}
