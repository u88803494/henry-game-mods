// Strip types from probe.ts into the .js file the game loads.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";

const here = import.meta.dirname;
mkdirSync(`${here}/mod/ui`, { recursive: true });
const js = stripTypeScriptTypes(readFileSync(`${here}/probe.ts`, "utf8"));
writeFileSync(`${here}/mod/ui/probe.js`, js);
console.log("built mod/ui/probe.js");
