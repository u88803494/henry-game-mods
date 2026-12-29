// Puts Traditional Chinese into an installed copy of "Unit List" by Vinay
// (tested with 1.5.0.2). The mod's licence forbids redistributing it, so only
// the replacements live here. Run again after updating the mod.
import { readFileSync, writeFileSync } from "node:fs";

const modDir = process.argv[2];
if (!modDir) throw new Error("usage: node translate.mts <path to Civ7_UnitList_Mod>");

// Each fragment keeps its surrounding markup or quotes, so that identifiers and
// comparisons elsewhere in the code are left alone.
const files: Record<string, [string, string][]> = {
  "ui/unit-list-panel/unit-list-panel.js": [
    ["<span>ARMY &amp; UNIT ROSTER</span>", "<span>軍隊與單位清單</span>"],
    [">Ctrl+U to Toggle | ESC to Close (Hold to Drag)<", ">Cmd+U 開關｜ESC 關閉（按住可拖曳）<"],
    ['placeholder="Search units, types, or commanders..."', 'placeholder="搜尋單位、類型或指揮官…"'],
    [">Sort: Default</button>", ">排序：預設</button>"],
    [">All Units <", ">全部單位 <"],
    [">Military <", ">軍事 <"],
    [">Civilian <", ">平民 <"],
    [">Needs Orders <", ">待命令 <"],
    [">Upgradable <", ">可升級 <"],
    [">All Military <", ">全部軍事 <"],
    [">Armies & Commanders <", ">軍隊與指揮官 <"],
    [">Land <", ">陸軍 <"],
    [">Naval <", ">海軍 <"],
    [">Air <", ">空軍 <"],
    [">All Civilians <", ">全部平民 <"],
    [">Merchants <", ">商人 <"],
    [">Religious <", ">宗教 <"],
    [">Settlers & Builders <", ">開拓者與建造者 <"],
    [">Unit</h3>", ">單位</h3>"],
    [">Single-click:<", ">點一下：<"],
    [">Preview unit<", ">預覽單位<"],
    [">Double-click:<", ">點兩下：<"],
    [">Select in-game &amp; focus camera<", ">在遊戲中選取並移到該處<"],
    [">UNITS IN ARMY</div>", ">軍隊內的單位</div>"],
    ["label: 'Sort: Default'", "label: '排序：預設'"],
    ["label: 'Sort: Needs Orders First'", "label: '排序：待命令優先'"],
    ["label: 'Sort: Health (Damaged First)'", "label: '排序：受傷優先'"],
    ["label: 'Sort: Name (A-Z)'", "label: '排序：名稱'"],
    ["label: 'Sort: Custom Name (A-Z)'", "label: '排序：自訂名稱'"],
    ['"Army commander cannot upgrade now (requires friendly territory/gold)."', '"指揮官目前無法升級（需要在己方領土並有足夠金幣）。"'],
    ["`Upgrades to ${", "`升級為 ${"],
    ["text: 'Embarked'", "text: '已上船'"],
    ["text: 'Moving'", "text: '移動中'"],
    ["text: 'Moving with Army'", "text: '隨軍隊移動'"],
    ["text: 'Ready to Deploy'", "text: '可部署'"],
    ["text: 'In Army (Done)'", "text: '在軍隊中（已行動）'"],
    ["text: 'In Army'", "text: '在軍隊中'"],
    ["text: 'Healing'", "text: '治療中'"],
    ["text: 'Alert'", "text: '警戒'"],
    ["text: 'Fortified'", "text: '駐紮'"],
    ["text: 'Sleeping'", "text: '休眠'"],
    ["text: 'Intercepting'", "text: '攔截中'"],
    ["text: 'Automated'", "text: '自動'"],
    ["text: 'Done'", "text: '已行動'"],
    ["text: 'Needs Orders'", "text: '待命令'"],
    ["'Army is in transit'", "'軍隊移動中'"],
    ["'Commander has 0 MP this turn'", "'指揮官本回合沒有移動力'"],
    ["'Cannot deploy directly into water'", "'不能直接部署到水域'"],
    [">No units match active filters.<", ">沒有符合篩選的單位。<"],
    ["} Units</span>", "} 個單位</span>"],
    ["'Ready to upgrade!'", "'可以升級！'"],
    ["'Upgradeable (needs territory/gold)'", "'可升級（需要領土或金幣）'"],
    [">Reason: ${", ">原因：${"],
    ["'Upgrade Army' : 'Upgrade Unit'", "'升級軍隊' : '升級單位'"],
    [">NON-UPGRADABLE<", ">無法升級<"],
    [">Health:<", ">生命值：<"],
    [">Movement:<", ">移動力：<"],
    [" MP</span>", " 移動力</span>"],
    [">Hex Location:<", ">格子座標：<"],
    [">Status:<", ">狀態：<"],
    ["`UNITS IN ARMY (", "`軍隊內的單位 ("],
    [" MP</div>", " 移動力</div>"],
    ["'Army is empty'", "'軍隊裡沒有單位'"],
    ["'UNITS IN ARMY'", "'軍隊內的單位'"],
    [">Independent Unit<br>", ">獨立單位<br>"],
    [">(Not attached to a Commander)<", ">（未隸屬任何指揮官）<"],
  ],
  "ui/sub-system-dock/unit-list-sub-system-dock.js": [
    ['"Army & Unit Roster (Ctrl+U)"', '"軍隊與單位清單 (Cmd+U)"'],
  ],
  "text/en_us/ModuleText.xml": [
    [">Unit List &amp; Selection Manager<", ">單位清單<"],
    [
      ">Adds a unit roster panel in Civilization VII allowing unit overview, filtering, and instant click-to-select with camera focusing.<",
      ">加入單位清單面板：總覽、篩選單位，點選後移到該處。<",
    ],
    [">Army &amp; Unit Roster (U)<", ">軍隊與單位清單 (Cmd+U)<"],
  ],
};

for (const [file, pairs] of Object.entries(files)) {
  const path = `${modDir}/${file}`;
  let source = readFileSync(path, "utf8");
  const missing: string[] = [];
  for (const [from, to] of pairs) {
    if (!source.includes(from)) missing.push(from);
    source = source.replaceAll(from, to);
  }
  writeFileSync(path, source);
  console.log(`${file}: ${pairs.length - missing.length}/${pairs.length}`);
  for (const from of missing) console.log(`  not found: ${from}`);
}
