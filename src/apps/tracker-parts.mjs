/**
 * What the combat tracker shows, as plain data: a function for each part and each kind of row. No Foundry and no DOM in
 * here; words come through `say(key, data)`.
 *
 * What a player must not know ends here at the latest. Hidden units and goals are not among the entries at all, and the row
 * of an enemy holds words instead of its numbers, but for the wounds it has suffered (rules-spec §8, Q69).
 *
 * @typedef {(key: string, data?: object) => string} Say
 *
 * @typedef {{ left: number, extra: number, lost: number, more: number }} Turns  Of a unit in this round: those it may still
 *   take besides one in progress, how many of those a card gave it, those it will lose, and actions that the turn in
 *   progress has beyond the usual one.
 *
 * @typedef {object} UnitEntry  A unit of the fight that the reader may know of.
 * @property {string} id          Of the combatant that stands for the unit.
 * @property {string} name        Of its token.
 * @property {string} img
 * @property {import("../rules/sides.mjs").Side} side
 * @property {boolean} isAlly
 * @property {boolean} isOwner    The reader may take, end and cancel its turn.
 * @property {boolean} isOnScene  Its token is on the scene that is looked at.
 * @property {string[]} states    Keys of `ANIMAPRIME.Tracker.State`.
 * @property {Turns|null} [turns]  Null before the fight and for who takes no part.
 * @property {number[]} places    Of each turn it took in this round, the one in progress included: how many came before it. Not for
 *   the page of a player, as a number left out would tell of a hidden unit.
 * @property {boolean} isHidden   It takes no turn. Only the GM and its owner know.
 * @property {boolean} isMarked   A GM has marked it as knocked out, whatever its wounds.
 * @property {number} wounds      Taken.
 * @property {number} maxWounds
 * @property {number} threat
 * @property {number} defense     With conditions.
 * @property {number} scale       Power scale.
 * @property {{ id: string, icon: string, time?: import("./lasting.mjs").Time|null }[]} conditions  Icons as paths.
 *
 * @typedef {object} GoalEntry
 * @property {string} id          Uuid of its token.
 * @property {string} name
 * @property {import("../rules/sides.mjs").Side} side
 * @property {object} system      Of the goal (src/data/actor-models.mjs).
 *
 * @typedef {object} Reader
 * @property {boolean} isGM
 * @property {boolean} canPing
 *
 * @typedef {object} FightView
 * @property {string} name
 * @property {number} round       0 until it begins.
 * @property {boolean} canGoBack     There is a turn of this round to undo.
 * @property {boolean} canGoForward  There is one that was undone.
 * @property {boolean} canRedo       It is one of the reader's, who is a player.
 */
import { hasAllWounds } from "../rules/fallen.mjs";
import { threatReadout } from "../rules/readouts.mjs";
import { hasSecretDefense } from "../rules/sides.mjs";
import { counted, timeText } from "./components.mjs";

const KEY = "ANIMAPRIME.Tracker.";

/** By name and sign, not by colour alone. */
const SIGNS = { friendly: "shield", hostile: "sword" };

const isSecretTo = ({ isGM }, { side }) => hasSecretDefense(side) && !isGM;

/**
 * Whether the reader knows that the unit has a turn ahead in this round, or it had none yet. Those have a place in the list of
 * their team. That an enemy will have another turn, a player learns when it may take it.
 */
const isWaiting = (reader, unit) =>
  !unit.places.length || unit.states.includes("free") || (!isSecretTo(reader, unit) && unit.turns.left > 0);

/** @param {string} action  A method of the fight. */
const stepButton = (say, action, { isMain = false, label = action } = {}) => ({
  action,
  name: action,
  isMain,
  label: say(`${KEY}Step.${label}`),
});

const isFree = ({ states }) => states.includes("free");

/** Marks the heading of units one of which may go, in words. */
const choice = (units, say) => (units.some(isFree) ? say(`${KEY}Chooses`) : "");

/** Who stands in the list of a side, as far as the reader sees it: a key of `Now.Choosing`. */
function teamOf(side, units, reader) {
  const own = units.filter((unit) => unit.side === side && isWaiting(reader, unit));
  if (side === "hostile" || !own.some(({ isAlly }) => isAlly)) return side;
  return own.every(({ isAlly }) => isAlly) ? "allies" : "mixed";
}

/** Choosing among fights is the GM's, and so is what is done with a fight as a whole. */
export function headerPart(fight, fights, { isGM }, say) {
  return {
    name: fight?.name ?? "",
    round: fight?.round ? say(`${KEY}Round`, { round: fight.round }) : "",
    fights: isGM ? fights : [],
    isGM,
    hasMenu: isGM && fight !== null,
  };
}

/**
 * What has to be done for the fight to go on. While a unit acts, or a side chooses, there are only the buttons for it, if the
 * reader has any: the row and the heading show who it is, and `spoken` says it to who does not see the page.
 *
 * A player reads the same words when a unit acts that they do not see, when only such units may go, and when nobody can act
 * any more: which of these it is would tell that there is somebody.
 *
 * During a fight a player has it below the lists (`isBelow`). There, as for the GM, it keeps its place when it is empty
 * (`isKept`), or what is above or below it would move under the pointer. Who has no unit never has a button in it.
 */
export function nowPart(fight, units, reader, say) {
  const { isGM } = reader;
  const isBelow = !isGM && fight?.round > 0;
  const isKept = isGM || (isBelow && units.some(({ isOwner }) => isOwner));
  const now = (text, buttons = [], spoken = "") => ({ text, buttons, spoken, isBelow, isKept });
  if (!fight) return now(say(`${KEY}Now.NoFight`));
  if (!fight.round)
    return now(say(`${KEY}Now.NotBegun`), isGM ? [stepButton(say, "startCombat", { isMain: true })] : []);

  const acting = units.find(({ states }) => states.includes("acting"));
  if (acting) {
    const buttons = acting.isOwner
      ? [stepButton(say, "nextTurn", { isMain: true }), stepButton(say, "previousTurn")]
      : [];
    return now("", buttons, say(`${KEY}Now.Acting`, { name: acting.name }));
  }
  const redo = !isGM && fight.canRedo ? [stepButton(say, "goForward", { label: "Redo" })] : [];
  const side = units.find(isFree)?.side;
  if (side) return now("", redo, say(`${KEY}Now.Choosing.${teamOf(side, units, reader)}`));
  if (!isGM) return now(say(`${KEY}Now.Waiting`), redo);
  return now("", [stepButton(say, "nextRound", { isMain: true })], say(`${KEY}Now.Over`));
}

/** Whose colour a unit has. An ally of the adversaries is one of them. */
const tintOf = ({ side, isAlly }) => (side === "friendly" && isAlly ? "allies" : side);

/** The heading of the units of a side. When allies are all there is, it is their own lower heading, without a sign. */
export function bandPart(side, units, reader, say) {
  const tint = teamOf(side, units, reader) === "allies" ? "allies" : side;
  const own = units.filter((unit) => unit.side === side && (tint !== "friendly" || !unit.isAlly));
  const sign = tint === "allies" ? "" : SIGNS[side];
  return { tint, sign, name: say(`${KEY}Team.${tint}`), note: choice(own, say) };
}

/** The heading of the turns taken. For the GM, who can go back and forward by a turn, it stays when there are none. */
export function queuePart(fight, { isGM }, say) {
  const step = (action, arrow, isOpen) => ({ ...stepButton(say, action), arrow, isDisabled: !isOpen });
  const steps = () => [step("goBack", "left", fight.canGoBack), step("goForward", "right", fight.canGoForward)];
  return { name: say(`${KEY}Queue`), steps: isGM && fight?.round ? steps() : [] };
}

/** The GM's steps that are not about one turn. */
export function footerPart(fight, units, { isGM }, say) {
  if (!isGM || !fight?.round) return { buttons: [] };
  // When everybody has acted, the button for it stands at the top.
  const isOver = !units.some(({ states }) => states.includes("free") || states.includes("acting"));
  return { buttons: [stepButton(say, "endCombat"), ...(isOver ? [] : [stepButton(say, "nextRound")])] };
}

/**
 * Up to so many wounds are circles: as many as the sheet draws, of the GM, who sees those not taken too, what has room. Full is a
 * line with the button and, for the GM, the longest word.
 */
const MOST_WOUNDS = { player: 9, gm: 6, full: 4 };

/** Beside more there is no room for scale and turns. */
const FEW_WOUNDS = 3;

/** Whose circles are drawn. For a player nothing may depend on how many wounds the unit can take. */
const woundsFor = ({ isGM }, { wounds, maxWounds }) => (isGM ? maxWounds : wounds);

/** The wounds as the circles of the sheet, or beyond the most as a number, since one circle beside it would look like one wound. */
function circlesOf(unit, { isGM, isFull }) {
  const { wounds, maxWounds } = unit;
  const all = woundsFor({ isGM }, unit);
  const isMany = all > MOST_WOUNDS[isFull ? "full" : isGM ? "gm" : "player"];
  return {
    circles: Array.from({ length: isMany ? 0 : all }, (_, i) => ({ isTaken: i < wounds })),
    total: isMany ? String(wounds) : "",
    // In grey: what it is out of, or that there are none.
    quiet: isMany && isGM ? `/${maxWounds}` : all ? "" : "0",
  };
}

/**
 * The wounds a unit has suffered, and its threat (rules-spec Q69). The GM reads with them how many wounds it can take, its
 * defense, and in a word how exposed it is. A player finds the first in the tooltip. Of an enemy a player reads the word
 * instead of its threat; what it can take and its defense are secret.
 */
function numbersOf(unit, { word, band }, { isGM, isSecret, canTake }, say) {
  const { threat, defense, wounds, maxWounds } = unit;
  const suffered = isSecret
    ? say(`${KEY}Wounds`, { count: wounds })
    : say("ANIMAPRIME.Component.Wounds.Count", { wounds, max: maxWounds });
  const isFull = canTake && (isSecret || (isGM && band === "fatalOpening"));
  const dice = isGM ? say(`${KEY}ThreatOf`, { threat, defense }) : say(`${KEY}Threat`, { count: threat });
  return {
    wounds: { label: suffered, ...circlesOf(unit, { isGM, isFull }) },
    threat: isSecret
      ? { label: say(`${KEY}Exposure`, { word }), value: "", of: "", word }
      : {
          label: `${dice} · ${word}`,
          value: String(threat),
          of: isGM ? String(defense) : "",
          word: isGM && band ? word : "",
        },
  };
}

/** What Foundry's tracker has for one combatant. */
function controlsOf({ id, isHidden, isMarked, isOnScene }, { isGM, canPing }, say) {
  const control = (action, icon, word, isPressed = null) => {
    return { action, icon, isPressed, name: `${action}.${id}`, label: say(`${KEY}Control.${word}`) };
  };
  return [
    isGM && control("toggleHidden", "eye-slash", isHidden ? "Show" : "Hide", isHidden),
    isGM && control("toggleDefeated", "skull", isMarked ? "Unmark" : "Mark", isMarked),
    isOnScene && canPing && control("pingCombatant", "bullseye-arrow", "Ping"),
    // The GM gets there by a click on the row, which does nothing for who may not control the token.
    isOnScene && !isGM && control("panToCombatant", "arrows-to-eye", "PanTo"),
  ].filter(Boolean);
}

/** What there is room for, and all of it for the tooltip and the spoken name. */
const brief = (value, label) => ({ value, label });

/** Several of them in one, or null. */
function joined(briefs) {
  const all = (key) => briefs.map((one) => one[key]).join(" · ");
  return briefs.length ? brief(all("value"), all("label")) : null;
}

/**
 * What is out of the ordinary with the turns of a unit, as keys and counts. What cards give and take is played openly. How many turns
 * an enemy has by itself is a number of the enemy, so the count of those left is not for players.
 */
function turnNotes({ states, turns }, isSecret) {
  if (!turns) return [];
  const { left, extra, lost, more } = turns;
  const isActing = states.includes("acting");
  return [
    ["left", !isSecret && !isActing && left > 1 && left],
    ["after", !isSecret && isActing && left],
    ["extra", extra],
    ["more", more],
    ["lost", lost],
  ].filter(([, count]) => count);
}

const SIGN_OF = { extra: "+", more: "+", lost: "−" };

/** Scale and turns in the room of a few letters: the scale, and the first of what is told of the turns with its icon. */
const shortened = (scaled, [first]) => ({
  value: [scaled?.value, first?.sign].filter(Boolean).join(" · "),
  icon: first?.icon,
});

/** So many icons stand beside a name. Of more, the last place says how many. */
const MOST_ICONS = 3;

/** In words, with the time it still lasts, of an enemy too (rules-spec Q67). */
function conditionView({ id, icon, time }, say) {
  const name = say(`ANIMAPRIME.Condition.${id}`);
  return { icon, name: time ? `${name}. ${timeText(time, say)}` : name };
}

/** Who it is, and how much threat it has, unless it is out of the fight. */
function headOf(unit) {
  const { id, name, img, states, threat, defense } = unit;
  const isFallen = states.includes("fallen");
  return { id, name, img, isFallen, band: isFallen ? "" : threatReadout(threat, defense).key, tint: tintOf(unit) };
}

/** One line for a turn of a unit whose own row stands elsewhere: one that it took, or as its 0th those ahead of it. */
function turnRow(unit, nth, say) {
  const word = (kind, state) => say(`${KEY}${kind}.${state}`);
  return {
    ...{ key: `${unit.id}#${nth}`, isShort: true, ...headOf(unit) },
    ...(nth ? { spare: word("State", "acted") } : { standing: brief(word("Short", "again"), word("State", "again")) }),
  };
}

/**
 * @param {UnitEntry} unit
 * @param {Reader} reader
 * @param {Say} say
 */
export function unitRow(unit, reader, say) {
  const { name, isOwner, scale, conditions } = unit;
  const isSecret = isSecretTo(reader, unit);
  const states = unit.states.map((state) => (isSecret && state === "again" ? "acted" : state));
  const head = headOf(unit);
  const { isFallen, band } = head;
  const canTake = isOwner && states.includes("free");
  const signed = scale > 0 ? `+${scale}` : `−${-scale}`;
  const scaled =
    scale && !isSecret
      ? brief(say(`${KEY}Short.scale`, { scale: signed }), say("ANIMAPRIME.Sheet.Scale", { scale: signed }))
      : null;
  const turns = turnNotes(unit, isSecret).map(([key, count]) => ({
    ...brief(counted(`${KEY}Short.${key}`, count, say), say(`${KEY}Turns.${key}`, { count })),
    // Where the words have no room.
    sign: (SIGN_OF[key] ?? "") + count,
    icon: key === "more" ? "bolt" : "rotate-right",
  }));
  const context = [...(scaled ? [scaled] : []), ...turns];
  // In the second line scale and turns have the room that the button, the circles, and numbers or word leave.
  const isAbove =
    canTake ||
    woundsFor(reader, unit) > FEW_WOUNDS ||
    (context.length > 1 && (reader.isGM || isSecret)) ||
    (reader.isGM && band === "fatalOpening");
  // Beside the scale there is no room for a word then: the place of the unit says that it acts again.
  const isFull = Boolean(isAbove && scaled);
  // The button says that the unit may act.
  const told = states.filter((state) => state !== "free" || !canTake);
  // The ground of the row tells who acts, and its place who has acted, so the name has the room of the word.
  const isSpare = (state) => ["acting", "acted"].includes(state) || (state === "again" && isFull);
  const words = told.map((state) => ({ state, label: say(`${KEY}State.${state}`) }));
  const spare = words.filter(({ state }) => isSpare(state));
  const standing = words
    .filter(({ state }) => !isSpare(state))
    .map(({ state, label }) => brief(say(`${KEY}Short.${state}`), label));
  const icons = conditions.map((one) => conditionView(one, say));
  const most = isFull && turns.length ? 2 : MOST_ICONS;
  const rest = icons.length > most ? icons.splice(most - 1) : [];
  return {
    ...head,
    isActing: states.includes("acting"),
    // The wounds of a fallen enemy are all it can take, and that is secret.
    numbers:
      isSecret && (isFallen || hasAllWounds(unit))
        ? null
        : numbersOf(
            unit,
            { word: say(`ANIMAPRIME.Component.Threat.${threatReadout(unit.threat, unit.defense).key}`), band },
            { isGM: reader.isGM, isSecret, canTake },
            say,
          ),
    // With what has no room beside it, for the tooltip.
    above:
      isAbove && context.length
        ? { ...joined([...context, ...(isFull ? spare : [])]), ...shortened(scaled, turns) }
        : null,
    below: !isAbove && context.length ? { ...joined(context), notes: context } : null,
    standing: joined(standing),
    // Only spoken.
    spare: (!isFull && joined(spare)?.label) || "",
    conditions: icons,
    more: rest.length ? brief(`+${rest.length}`, rest.map((one) => one.name).join(" · ")) : null,
    controls: controlsOf(unit, reader, say),
    // Beside the numbers and the word of the GM there is only room for a sign.
    take: canTake ? { label: reader.isGM ? "" : say(`${KEY}Short.take`), spoken: say(`${KEY}TakeAs`, { name }) } : null,
  };
}

/**
 * @param {GoalEntry} goal
 * @param {Reader} reader
 * @param {Say} say
 */
export function goalRow(goal, reader, say) {
  const { id, name, side, system } = goal;
  const { progressDice, difficulty, progressPercent, completed, completions, looming, loomingTurns } = system;
  const progress = isSecretTo(reader, goal) ? `${progressPercent}%` : `${progressDice} / ${difficulty}`;
  const isCounting = !completed && loomingTurns > 0;
  const word = (key) => brief(say(`${KEY}Goal.${key}`), say(`${KEY}Goal.${key}`));
  const notes = [
    completed && word("Completed"),
    looming && !completed && !isCounting && word("Looming"),
    completions > 0 && brief(`×${completions}`, say(`${KEY}Goal.Times`, { count: completions })),
  ].filter(Boolean);
  return {
    ...{ id, name, isGoal: true, isShort: true, isDone: completed },
    sign: SIGNS[side],
    team: say(`${KEY}Team.${side}`),
    progress: completed ? null : brief(progress, say(`${KEY}Goal.Progress`, { progress })),
    countdown: isCounting ? brief(String(loomingTurns), say(`${KEY}Goal.RoundsLeft`, { count: loomingTurns })) : null,
    standing: joined(notes),
  };
}

/**
 * The turns of the round, in the order in which they were taken. The row of a unit stands at its last one, unless it may take
 * another: then that is in the list of its team, where its button is.
 */
function queueOf(units, reader, rowOf, say) {
  const turns = units.flatMap((unit) => {
    const isElsewhere = isWaiting(reader, unit) && !unit.states.includes("acting");
    return unit.places.map((place, i, { length }) => {
      const isOwnRow = i === length - 1 && !isElsewhere;
      return { place, row: isOwnRow ? rowOf(unit) : turnRow(unit, i + 1, say) };
    });
  });
  return turns.sort((a, b) => a.place - b.place).map(({ row }) => row);
}

/**
 * The rows of each list, in their order, each with a `key` that stays the same. A unit that takes its turn goes from the list of
 * its team to the queue, and stands in both while it has turns left.
 * @param {UnitEntry[]} units
 * @param {GoalEntry[]} goals
 * @param {Reader} reader
 * @param {Say} say
 */
export function lists(units, goals, reader, say) {
  const rowOf = (unit) => ({ key: unit.id, ...unitRow(unit, reader, say) });
  const waiting = units.filter((unit) => isWaiting(reader, unit));
  const rowsOf = (chosen) =>
    chosen.map((unit) => (unit.states.includes("acting") ? turnRow(unit, 0, say) : rowOf(unit)));
  const friends = waiting.filter(({ side }) => side === "friendly");
  const allies = friends.filter(({ isAlly }) => isAlly);
  const main = friends.filter(({ isAlly }) => !isAlly);
  const heading = {
    ...{ key: "allies", divider: say(`${KEY}Team.allies`), order: say(`${KEY}AfterPlayers`) },
    note: choice(allies, say),
  };
  return {
    turns: queueOf(units, reader, rowOf, say),
    friendly: [...rowsOf(main), ...(main.length && allies.length ? [heading] : []), ...rowsOf(allies)],
    hostile: rowsOf(waiting.filter(({ side }) => side === "hostile")),
    goals: goals.map((goal) => ({ key: goal.id, ...goalRow(goal, reader, say) })),
  };
}
