import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { GAME_RESOURCES } from "./paths.ts";

let names: Map<string, string> | undefined;

/** 內部名字換成遊戲裡的繁中名，例如 LOC_CITY_NAME_PERSIA1 → 帕爾薩。查不到就原樣還回去。 */
export function zh(key: string): string {
  names ??= loadNames();
  return names.get(key) ?? key;
}

function loadNames(): Map<string, string> {
  const found = new Map<string, string>();
  if (!existsSync(GAME_RESOURCES)) return found;
  for (const file of readdirSync(GAME_RESOURCES, { recursive: true }) as string[]) {
    if (!file.endsWith("zh_Hant_HK_Text.xml")) continue;
    const xml = readFileSync(join(GAME_RESOURCES, file), "utf8");
    for (const [, tag, text] of xml.matchAll(/Tag="(LOC_[A-Z0-9_]+_NAME(?:_[A-Z0-9_]+)?)"[^>]*>\s*<Text>([^<]*)<\/Text>/g)) {
      found.set(tag, text);
    }
  }
  return found;
}
