import { homedir } from "node:os";
import { join } from "node:path";

/** 遊戲自己寫存檔和 Logs 的地方。只讀，不改。 */
export const GAME_DATA = join(
  homedir(),
  "Library/Containers/com.2k.civ7aa/Data/Library/Application Support/Civilization VII",
);

/** 遊戲本體，城市和文明的中文名從這裡讀 */
export const GAME_RESOURCES = "/Applications/CivilizationVII.app/Contents/Resources";

/** 備份放這裡，不進 git。要換地方就設 CIV7_DATA。 */
export const BACKUP = process.env.CIV7_DATA ?? join(homedir(), "Developer/Personal/civ7-data");
