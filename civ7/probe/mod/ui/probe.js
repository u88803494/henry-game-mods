// Read-only probe: prints what the local player can already see in the game's
// own UI to UI.log, for a play-along assistant. It changes nothing in the game,
// and must never log hidden information about other players.
// @ts-ignore: game module, resolved by the game at load time
import { getQuestTracker } from "/base-standard/ui/quest-tracker/quest-tracker.js";
// @ts-ignore: game module
import { GetTownFocusItems, GetProductionItems, GetUniqueQuartersForPlayer } from "/base-standard/ui/production-chooser/production-chooser-helpers.js";

                          
                           
                               
                            
                        
                          
                         
                          
                          
                                                   
                                                       
                                                            
                                                  
                                                        
                                                      
                               
                            
                              

const log = (section        , data         )       => {
  console.error(`[henry-probe] ${section} ${JSON.stringify(data)}`);
};

const text = (key                    )         => (key ? Locale.compose(key) : "");

function triumphs(player     )       {
  GameInfo.Legacies.forEach((def     ) => {
    if (!player.Legacies.isValidLegacy(def.LegacyType)) return;
    const progress = player.Legacies.getProgress(def.LegacyType);
    log("triumph", {
      name: text(def.Name),
      major: !!def.MajorLegacy,
      done: !!player.Legacies.isTriggered(def.LegacyType),
      progress: progress?.progress?.map((p     ) => `${p.current}/${p.total}`) ?? [],
    });
  });
}

function trade(player     )       {
  const names = Object.entries(TradeRouteStatus);
  const routes = player.Trade.projectPossibleTradeRoutes() ?? [];
  log("trade-count", routes.length);
  for (const route of routes) {
    const city = Cities.get(route.targetCityId);
    log("trade", {
      city: text(city?.name),
      sea: route.domain !== (globalThis       ).DomainType.DOMAIN_LAND,
      status: (route.status ?? []).map((s        ) => names.find(([, v]) => v === s)?.[0] ?? s),
    });
  }
}

function commanders(player     )       {
  const unitName = (unit     )         => text(GameInfo.Units.lookup(unit.type)?.Name);
  for (const id of player.Units.getUnitIds()) {
    const unit = Units.get(id);
    if (!unit?.isCommanderUnit) continue;
    const members = Armies.get(unit.armyId)?.getUnitIds() ?? [];
    log("commander", {
      name: unitName(unit),
      at: unit.location,
      units: members.map((m     ) => Units.get(m)).filter(Boolean).map(unitName),
    });
  }
}

// Befriending independent powers. Only powers the local player has met (or is
// already befriending) are listed, and unmet leaders stay unnamed.
function befriend(player     )       {
  const me = GameContext.localPlayerID;
  const metLeader = (id        )         =>
    id === me ? "me" : player.Diplomacy.hasMet(id) ? text(Players.get(id)?.name) : "unmet";

  for (const id of Players.getAliveIds()) {
    const other = Players.get(id);
    if (!other?.isMinor && !other?.isIndependent) continue;
    const events = (Game.Diplomacy.getPlayerEvents(id) ?? []).filter(
      (e     ) => e.actionType === DiplomacyActionTypes.DIPLOMACY_ACTION_GIVE_INFLUENCE_TOKEN,
    );
    const mine = events.find((e     ) => e.initialPlayer === me);
    if (!mine && !player.Diplomacy.hasMet(id)) continue;

    const progress = (e     ) => ({
      leader: metLeader(e.initialPlayer),
      progress: `${e.progressScore}/${e.completionScore}`,
      turnsLeft: Game.Diplomacy.getCompletionData(e.uniqueID)?.turnsToCompletion,
    });
    // Same filter and ordering as the game's befriend screen, which shows
    // only one competitor.
    const rival = events
      .filter((e     ) => e.initialPlayer !== me)
      .sort((e     ) => e.progressScore)
      .at(-1);
    const suzerain = other.Influence?.hasSuzerain ? other.Influence.getSuzerain() : undefined;
    if (!mine && !rival && suzerain === undefined) continue;

    log("befriend", {
      power: text(other.civilizationFullName),
      suzerain: suzerain === undefined ? null : metLeader(suzerain),
      mine: mine ? { ...progress(mine), support: mine.support } : null,
      rival: rival ? progress(rival) : null,
    });
  }
}

const YIELDS = ["FOOD", "PRODUCTION", "GOLD", "SCIENCE", "CULTURE", "HAPPINESS", "DIPLOMACY"];

const productionName = (hash        )         =>
  text(
    (GameInfo.Units.lookup(hash) ?? GameInfo.Constructibles.lookup(hash) ?? GameInfo.Projects.lookup(hash))?.Name,
  );

function cities(player     )       {
  for (const city of player.Cities.getCities()) {
    const queue = city.BuildQueue;
    const producing = queue?.currentProductionTypeHash;
    log("city", {
      name: text(city.name),
      town: !!city.isTown,
      at: city.location,
      population: city.population,
      placePopulation: !!city.Growth?.isReadyToPlacePopulation,
      turnsToGrow: city.Growth?.turnsUntilGrowth,
      producing: producing && producing !== -1 ? productionName(producing) : null,
      turnsLeft: queue?.currentTurnsLeft,
      // The whole build queue in order, first item included. Turns are whatever
      // the queue reports per item, as in the game's own queue list.
      queue: (queue?.getQueue() ?? []).map((item     ) => {
        const def =
          item.orderType === OrderTypes.ORDER_CONSTRUCT ? GameInfo.Constructibles.lookup(item.constructibleType)
          : item.orderType === OrderTypes.ORDER_TRAIN || item.orderType === OrderTypes.ORDER_FOOD_TRAIN
            ? GameInfo.Units.lookup(item.unitType)
            : GameInfo.Projects.lookup(item.projectType);
        const turns = queue.getTurnsLeft(item.type);
        return { name: text(def?.Name), turns: turns >= 0 ? turns : null };
      }),
      yields: Object.fromEntries(
        YIELDS.map((y) => [y.toLowerCase(), city.Yields.getNetYield(YieldTypes[`YIELD_${y}`])]),
      ),
      netHappiness: city.Happiness?.netHappinessPerTurn,
    });
  }
}

// The focus preview numbers come from the Enhanced Town Focus Info mod, so they
// match its panel. Stays null if that mod is missing.
let buildFocusModel                                                   = null;

function towns(player     )       {
  for (const city of player.Cities.getCities()) {
    if (!city.isTown) continue;
    const current = city.Growth?.growthType === GrowthTypes.PROJECT ? city.Growth?.projectType : null;
    const upgradeCost = city.Gold?.getTownUpgradeCost() ?? -1;
    log("town", {
      name: text(city.name),
      focus: current === null ? text("LOC_UI_FOOD_CHOOSER_FOCUS_GROWTH") : text(GameInfo.Projects.lookup(current)?.Name),
      convertToCityGold: upgradeCost >= 0 ? upgradeCost : null,
    });
    for (const item of GetTownFocusItems(city.id)) {
      const type = GameInfo.Projects.lookup(item.projectType)?.ProjectType;
      const model = type && buildFocusModel ? buildFocusModel(city, type) : null;
      log("town-focus", {
        town: text(city.name),
        option: text(item.name),
        preview: model
          ? (model.header ?? []).map((y     ) => ({ yield: y.yieldType, value: y.value }))
          : null,
      });
    }
  }
}

// What each settlement can produce or buy now: the enabled entries of the
// game's own production panel.
function builds(player     )       {
  const quarters = GetUniqueQuartersForPlayer(player.id);
  const gold = player.Treasury?.goldBalance ?? 0;
  for (const city of player.Cities.getCities()) {
    const items = (purchase         )        =>
      Object.entries(GetProductionItems(city, [], gold, purchase, false, quarters)                         )
        .flatMap(([category, list]) => list.map((item) => ({ ...item, category })))
        .filter((item) => !item.disabled);
    if (!city.isTown) {
      for (const item of items(false)) {
        log("can-build", {
          at: text(city.name),
          kind: item.category,
          name: text(item.name),
          turns: item.turns >= 0 ? item.turns : null,
        });
      }
    }
    for (const item of items(true)) {
      log("can-buy", { at: text(city.name), kind: item.category, name: text(item.name), gold: item.cost });
    }
  }
}

                                     
                                                  
                                  
                                      
                                    
                                                      

// Compass direction from a city centre. Odd rows sit half a tile to the east and
// y grows northwards; the map wraps east to west.
const COMPASS = ["東", "東偏北", "東北", "北", "西北", "西偏北", "西", "西偏南", "西南", "南", "東南", "東偏南"];
function direction(from     , to     )         {
  const width = GameplayMap.getGridWidth();
  let dx = to.x + (to.y & 1) / 2 - (from.x + (from.y & 1) / 2);
  if (dx > width / 2) dx -= width;
  if (dx < -width / 2) dx += width;
  const degrees = (Math.atan2((to.y - from.y) * Math.sqrt(3) / 2, dx) * 180) / Math.PI;
  return COMPASS[(Math.round(degrees / 30) + 12) % 12];
}

// The numbers the map shows on each tile while placing a building, for every
// building or wonder the settlement can build or buy now. Same totals as the
// game's building placement manager, computed without touching its state.
function placements(player     )       {
  const quarters = GetUniqueQuartersForPlayer(player.id);
  const gold = player.Treasury?.goldBalance ?? 0;
  const compass                         = {
    EAST: "東", NORTHEAST: "東北", NORTHWEST: "西北", WEST: "西", SOUTHWEST: "西南", SOUTHEAST: "東南",
  };
  for (const city of player.Cities.getCities()) {
    const wanted = new Map                 ();
    for (const purchase of city.isTown ? [true] : [false, true]) {
      const groups = GetProductionItems(city, [], gold, purchase, false, quarters)                         ;
      for (const item of Object.values(groups).flat()) {
        if (!item.disabled && !wanted.has(item.type)) wanted.set(item.type, purchase);
      }
    }
    let all      = null;
    for (const [type, purchase] of wanted) {
      const def = GameInfo.Constructibles.lookup(type);
      if (!def || !["BUILDING", "WONDER"].includes(def.ConstructibleClass)) continue;
      const args = { ConstructibleType: def.$index };
      const result = purchase
        ? Game.CityCommands.canStart(city.id, CityCommandTypes.PURCHASE, args, false)
        : Game.CityOperations.canStart(city.id, CityOperationTypes.BUILD, args, false);
      all ??= city.Yields.calculateAllBuildingsPlacements();
      const data = all?.buildings.find((b     ) => b.constructibleType === def.$hash);
      if (!data) continue;
      const built           = Array.from(result.Plots ?? []);
      const expand           = Array.from(result.ExpandUrbanPlots ?? []);
      const added = city.Constructibles.getMaintenance(def.ConstructibleType);
      const plots = [];
      for (const plot of data.placements) {
        const isNew = expand.includes(plot.plotID);
        if (!isNew && !built.includes(plot.plotID)) continue;
        const old = GameInfo.Constructibles.find((c     ) => c.$index === plot.overbuiltConstructibleID);
        const saved = old ? city.Constructibles.getMaintenance(old.ConstructibleType) : [];
        const changes           = Array.from(plot.yieldChanges                    );
        const yields                         = {};
        GameInfo.Yields.forEach((y     , i        ) => {
          const value = (changes[i] ?? 0) + (saved[i] ?? 0) - (added[i] ?? 0);
          if (value !== 0) yields[y.YieldType.replace("YIELD_", "").toLowerCase()] = value;
        });
        const at = GameplayMap.getLocationFromIndex(plot.plotID);
        const distance = GameplayMap.getPlotDistance(city.location.x, city.location.y, at.x, at.y);
        const dir = distance === 0 ? "城中心" : direction(city.location, at);
        if (distance === 1) {
          const api = GameplayMap.getDirectionToPlot(city.location, at);
          const name = Object.entries(compass).find(([k]) => DirectionTypes[`DIRECTION_${k}`] === api)?.[1];
          if (name !== dir) log("failed", { section: "direction", computed: dir, game: name ?? null });
        }
        plots.push({
          dir,
          distance,
          at,
          slot: isNew ? "新都會區" : old ? "覆蓋舊建築" : "空建築槽",
          replaces: old ? text(old.Name) : null,
          existing: MapConstructibles.getConstructibles(at.x, at.y)
            .map((id     ) => text(GameInfo.Constructibles.lookup(Constructibles.getByComponentID(id)?.type)?.Name)),
          yields,
        });
      }
      log("placement", { city: text(city.name), name: text(def.Name), by: purchase ? "buy" : "build", plots });
    }
  }
}

// Techs and civics that can be chosen now.
function research(player     )       {
  for (const [kind, source] of [
    ["tech", player.Techs],
    ["civic", player.Culture],
  ]         ) {
    for (const nodeType of source?.getAllAvailableNodeTypes() ?? []) {
      log("research", {
        kind,
        name: text(GameInfo.ProgressionTreeNodes.lookup(nodeType)?.Name),
        turns: source.getTurnsForNode(nodeType),
      });
    }
  }
}

function progress(player     )       {
  const me = GameContext.localPlayerID;
  log("empire", {
    gold: player.Treasury?.goldBalance,
    influence: player.DiplomacyTreasury?.diplomacyBalance,
    perTurn: Object.fromEntries(
      YIELDS.map((y) => [y.toLowerCase(), player.Stats.getNetYield(YieldTypes[`YIELD_${y}`])]),
    ),
    settlements: `${player.Stats.numSettlements}/${player.Stats.settlementCap}`,
  });
  for (const [kind, source, tree] of [
    ["tech", player.Techs, player.Techs?.getTreeType()],
    ["civic", player.Culture, player.Culture?.getActiveTree()],
  ]         ) {
    const state = Game.ProgressionTrees.getTree(me, tree);
    const node = state && state.activeNodeIndex >= 0 ? state.nodes[state.activeNodeIndex] : undefined;
    log(kind, {
      name: node ? text(GameInfo.ProgressionTreeNodes.lookup(node.nodeType)?.Name) : null,
      turnsLeft: node ? source.getTurnsLeft() : null,
    });
  }
}

function policies(player     )       {
  const culture = player.Culture;
  const card = (hash        ) => {
    const def = GameInfo.Traditions.lookup(hash);
    if (!def) return null;
    // Yield preview computed by the Policy Yield Previews mod, if installed.
    let preview = null;
    try {
      const result = (globalThis       ).LfYieldsPreview?.previewPolicyYields({ TraditionType: def.TraditionType });
      if (result?.isValid !== false) preview = result?.yields ?? null;
    } catch {}
    return { name: text(def.Name), effect: text(def.Description), preview };
  };
  for (const kind of ["POLICY", "TRADITION", "CRISIS"]) {
    const slot = CultureSlotTypes[`${kind}_CULTURE_SLOT`];
    log("slots", {
      kind: kind.toLowerCase(),
      total: culture.getNumCultureSlots(slot),
      active: culture.getActiveTraditions(slot).map(card).filter(Boolean),
      available: culture
        .getUnlockedTraditions(slot)
        .filter((hash        ) => !culture.isTraditionActive(hash))
        .map(card)
        .filter(Boolean),
    });
  }
}

// Own units, plus other players' units that are on a plot currently in view and
// that the game itself reports as visible (not hidden or stealthed).
function units(player     )       {
  const me = GameContext.localPlayerID;
  const own = player.Cities.getCities();
  const nearest = (at     ) => {
    let best      = null;
    for (const city of own) {
      const distance = GameplayMap.getPlotDistance(at.x, at.y, city.location.x, city.location.y);
      if (!best || distance < best.distance) best = { city: text(city.name), cityAt: city.location, distance };
    }
    return best;
  };
  for (const id of Players.getAliveIds()) {
    const owner = Players.get(id);
    for (const unitId of owner?.Units?.getUnitIds() ?? []) {
      const unit = Units.get(unitId);
      if (!unit?.location || !unit.isOnMap) continue;
      const at = unit.location;
      if (id !== me) {
        if (GameplayMap.getRevealedState(me, at.x, at.y) !== RevealedStates.VISIBLE) continue;
        if (!Visibility.isVisible(me, unit.id)) continue;
      }
      const met = id === me || player.Diplomacy.hasMet(id);
      log(id === me ? "unit" : "seen-unit", {
        ...(id === me ? {} : {
          owner: met ? text(owner.civilizationFullName) : "unmet",
          atWar: !!player.Diplomacy.isAtWarWith(id),
        }),
        name: text(GameInfo.Units.lookup(unit.type)?.Name),
        at,
        health: unit.Health ? `${unit.Health.maxDamage - unit.Health.damage}/${unit.Health.maxDamage}` : null,
        near: nearest(at),
      });
    }
  }
}

function diplomacy(player     )       {
  const me = GameContext.localPlayerID;
  for (const id of Players.getAliveIds()) {
    const other = Players.get(id);
    if (id === me || !other?.isMajor || !player.Diplomacy.hasMet(id)) continue;
    log("leader", {
      name: text(other.name),
      civ: text(other.civilizationFullName),
      relationship: text(other.Diplomacy?.getRelationshipLevelName(me)),
      atWar: !!player.Diplomacy.isAtWarWith(id),
      tradeRoutes: `${player.Trade.countPlayerTradeRoutesTo(id)}/${player.Trade.getTradeCapacityFromPlayer(id)}`,
    });
  }
  // Only actions the local player started: actions by others may be secret.
  for (const event of Game.Diplomacy.getPlayerEvents(me) ?? []) {
    if (event.initialPlayer !== me) continue;
    const target = Players.get(event.targetPlayer);
    log("action", {
      type: event.actionTypeName,
      target: target && player.Diplomacy.hasMet(event.targetPlayer) ? text(target.civilizationFullName) : null,
      turnsLeft: Game.Diplomacy.getCompletionData(event.uniqueID)?.turnsToCompletion,
    });
  }
}

function notifications()       {
  for (const id of Game.Notifications.getIdsForPlayer(GameContext.localPlayerID) ?? []) {
    log("notification", {
      summary: text(Game.Notifications.getSummary(id)),
      message: text(Game.Notifications.getMessage(id)),
    });
  }
}

// The journal panel on the right: same items and same filter as the game's
// quest list (victory quests appear only while in progress).
function journal()       {
  const tracker = getQuestTracker();
  const items = Array.from(tracker.getItems()                 ).filter(
    (item) => !item.victory || tracker.isQuestVictoryInProgress(item.id),
  );
  log("journal-count", items.length);
  for (const item of items) {
    const params = item.getDescriptionLocParams?.() ?? [];
    log("journal", {
      title: item.title,
      text: item.description ? Locale.compose(item.description, ...params) : "",
      progress: item.progress ?? null,
      goal: item.goal ?? null,
      turnsLeft: item.endTurn !== undefined && item.endTurn !== -1 ? item.endTurn - Game.turn : null,
      pinnedTriumph: item.system === "triumph",
    });
  }
}

// The conditions under which the options screen shows the UI auto scale rows.
function display()       {
  const ui = (globalThis       ).UI;
  const user = (globalThis       ).Configuration.getUser();
  log("display", {
    supportsHIDPI: ui.supportsHIDPI(),
    canSetAutoScaling: ui.canSetAutoScaling(),
    autoScale: user.uiAutoScale,
    window: `${(globalThis       ).innerWidth}x${(globalThis       ).innerHeight}`,
    resolutions: (globalThis       ).GraphicsOptions.getSupportedOptions()
      .resolutions.map((r     ) => `${r.i}x${r.j}`),
  });
}

function run(reason        )       {
  const player = Players.get(GameContext.localPlayerID);
  log("begin", { reason, turn: Game.turn });
  // Each section is isolated so that one wrong API does not hide the others.
  for (const [name, section] of Object.entries({
    triumphs, trade, commanders, befriend, cities, towns, builds, research, progress, policies, units, diplomacy, notifications, journal, display,
  })) {
    try {
      section(player);
    } catch (error) {
      log("failed", { section: name, error: String(error) });
    }
  }
  // Skipped at turn end: it is the slowest section and nothing gets placed then.
  if (reason !== "turn-end") {
    try {
      placements(player);
    } catch (error) {
      log("failed", { section: "placements", error: String(error) });
    }
  }
  log("end", { reason });
}

engine.whenReady.then(async () => {
  try {
    const path = "/EnhancedTownFocusInfoMod/ui/etfi-town-focus/focus-models.js";
    buildFocusModel = (await import(path)).buildFocusModel;
  } catch (error) {
    log("failed", { section: "town-focus-preview", error: String(error) });
  }
  run("ready");
  engine.on("LocalPlayerTurnBegin", () => run("turn"));
  engine.on("LocalPlayerTurnEnd", () => run("turn-end"));
});
