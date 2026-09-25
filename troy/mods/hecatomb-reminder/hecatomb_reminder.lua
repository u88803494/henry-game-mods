--[[--------------------------------------------------------------------------
    hecatomb_reminder

    Nudges you when a hecatomb or prayer is affordable but unused.

    Availability is decided from resources and cooldown, NOT from the gods
    panel. The first version read the panel's action button state, which is
    exact -- but the button only exists while the panel is open, and nobody
    opens that panel during normal play. Both branches then failed silently
    and nothing was ever logged, so the mod appeared to work while never once
    reminding anyone. Cost and cooldown come from the game's own tables, so
    they hold whether or not anything is on screen.

    The panel check is kept as a refinement: when it happens to be open, its
    answer wins, because the game's own state beats our arithmetic.

    Every check writes one log line even when there is nothing to report.
    Silence has to mean "not running", never "running but undecided".

    Loaded by lib_mod_loader: any file under script/campaign/main_troy/mod/ is
    executed, then a function named after the file is called, so this file's
    name must stay in sync with the function at the bottom.
----------------------------------------------------------------------------]]

local PANEL = "gods_and_favor"
local HOLDER = "container_hecatomb_prayer"

local ACTIONS = {
    hecatomb = {holder = "hecatomb_holder", label = "百牲祭"},
    prayer   = {holder = "prayer_holder",   label = "祈禱"},
}

-- campaign_gods_actions -> resource_cost_pooled_resource_junctions.
-- A hecatomb is a flat 500 food; prayers scale with the target god's tier.
local HECATOMB_FOOD_COST = 500
local HECATOMB_COOLDOWN_TURNS = 5
local HECATOMB_FAVOUR_GAIN = 70

local PRAYER_COST = {
    [0] = {food = 400,  gold = 20},
    [1] = {food = 600,  gold = 30},
    [2] = {food = 800,  gold = 40},
    [3] = {food = 1000, gold = 50},
}

local SAVED_LAST_HECATOMB = "hecatomb_reminder_last_turn"

local GODS = {
    "aphrodite", "apollo", "ares", "artemis", "athena",
    "hephaestus", "hera", "poseidon", "zeus",
}

-- campaign_gods_attitude_tiers: tier_0 caps at 49, tier_1 at 299, tier_2 at 599.
local TIER_CAPS = {49, 299, 599}


local function log(text)
    local line = "[hecatomb_reminder] " .. tostring(text)
    out(line)
    if ModLog then ModLog(line) end
end


local function tier_of(attitude)
    for tier, cap in ipairs(TIER_CAPS) do
        if attitude <= cap then return tier - 1 end
    end
    return 3
end


local function pooled(faction, key)
    if faction and faction:has_pooled_resource(key) then
        return faction:pooled_resource(key):value()
    end
    return nil
end


--- Returns the action button, or false when the panel is closed.
--  find_uicomponent returns false (not nil) when any step of the path misses.
local function action_button(action)
    local root = core:get_ui_root()
    if not root then return false end
    return find_uicomponent(root, PANEL, HOLDER, ACTIONS[action].holder, "action_button")
end


--- true / false when the panel happens to be open, nil when it is not.
local function panel_says(action)
    local button = action_button(action)
    if not button then return nil end
    return button:CurrentState() == "active"
end


local function pulse(action, on)
    local button = action_button(action)
    if button then
        pulse_uicomponent(button, on, 2)
    end
end


--- Cooldown state. No stored turn means it has never fired, which counts as
--  ready rather than unknown -- otherwise a fresh campaign never reminds.
local function hecatomb_cooldown()
    local last = cm:get_saved_value(SAVED_LAST_HECATOMB)
    if not last then return true, "尚無紀錄" end
    local since = cm:turn_number() - last
    if since >= HECATOMB_COOLDOWN_TURNS then
        return true, string.format("上次 t%d，已過 %d 回", last, since)
    end
    return false, string.format("冷卻中，還要 %d 回", HECATOMB_COOLDOWN_TURNS - since)
end


--- Gods whose prayer is affordable right now, cheapest tier first.
local function affordable_prayers(faction, food, gold)
    local out_list = {}
    for _, god in ipairs(GODS) do
        local favour = pooled(faction, "troy_god_attitude_" .. god)
        if favour then
            local cost = PRAYER_COST[tier_of(favour)]
            if food >= cost.food and gold >= cost.gold then
                out_list[#out_list + 1] = {god = god, favour = favour, tier = tier_of(favour)}
            end
        end
    end
    table.sort(out_list, function(a, b) return a.favour > b.favour end)
    return out_list
end


local function favour_summary(faction)
    local parts, zeros = {}, {}
    for _, god in ipairs(GODS) do
        local favour = pooled(faction, "troy_god_attitude_" .. god)
        if favour and favour > 0 then
            parts[#parts + 1] = string.format("%s=%d(t%d)", god, favour, tier_of(favour))
        elseif favour then
            zeros[#zeros + 1] = god
        end
    end
    local text = table.concat(parts, " ")
    if #zeros > 0 then
        text = text .. "  其餘 0: " .. table.concat(zeros, ",")
    end
    return text
end


--- One check. `at_end_turn` makes it pulse the button as well as log.
local function check(at_end_turn)
    local faction = cm:get_faction(cm:get_local_faction())
    if not faction then
        log("找不到玩家陣營，略過")
        return
    end

    local food = pooled(faction, "troy_food") or 0
    local gold = pooled(faction, "troy_gold") or 0
    local when = at_end_turn and "回合結束" or "回合開始"

    -- Hecatomb: cooldown AND cost, unless the panel is open to say otherwise.
    local cd_ready, cd_note = hecatomb_cooldown()
    local can_pay = food >= HECATOMB_FOOD_COST
    local hecatomb_ready = cd_ready and can_pay
    local from_panel = panel_says("hecatomb")
    if from_panel ~= nil then hecatomb_ready = from_panel end

    local prayers = affordable_prayers(faction, food, gold)

    -- Always one status line, so silence can only mean "not running".
    log(string.format(
        "t%d %s | 食物 %d 黃金 %d | 百牲祭 %s (%s%s) | 可祈禱的神 %d 位",
        cm:turn_number(), when, food, gold,
        hecatomb_ready and "可舉辦" or "尚不可",
        cd_note,
        can_pay and "" or string.format("，食物不足 %d", HECATOMB_FOOD_COST),
        #prayers))

    if not hecatomb_ready and #prayers == 0 then
        if at_end_turn then pulse("hecatomb", false) end
        return
    end

    local pending = {}
    if hecatomb_ready then
        pending[#pending + 1] = string.format("%s（+%d 好感）",
            ACTIONS.hecatomb.label, HECATOMB_FAVOUR_GAIN)
        if at_end_turn then pulse("hecatomb", true) end
    end
    if #prayers > 0 then
        local best = prayers[1]
        pending[#pending + 1] = string.format("%s（最高好感：%s %d）",
            ACTIONS.prayer.label, best.god, best.favour)
        if at_end_turn then pulse("prayer", true) end
    end

    log("尚未使用：" .. table.concat(pending, "、"))
    log("好感 " .. favour_summary(faction))
end


function hecatomb_reminder()
    log("loaded")

    local function is_player(context)
        return context:faction():name() == cm:get_local_faction()
    end

    core:add_listener(
        "hecatomb_reminder_turn_start",
        "FactionTurnStart",
        is_player,
        function() check(false) end,
        true
    )

    -- Fires the moment the end-turn button is pressed, which is when the
    -- game's own end-turn warnings appear. None of the 247 shipped Lua files
    -- listen to this event, so there is nothing to collide with.
    core:add_listener(
        "hecatomb_reminder_end_turn",
        "FactionAboutToEndTurn",
        is_player,
        function() check(true) end,
        true
    )

    core:add_listener(
        "hecatomb_reminder_performed",
        "FactionInitiatesHecatomb",
        is_player,
        function()
            cm:set_saved_value(SAVED_LAST_HECATOMB, cm:turn_number())
            pulse("hecatomb", false)
            log(string.format("百牲祭已舉行（t%d），冷卻 %d 回合",
                cm:turn_number(), HECATOMB_COOLDOWN_TURNS))
        end,
        true
    )
end
