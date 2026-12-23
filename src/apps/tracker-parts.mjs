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
 * @property {boolean} canResume  The turn that ended last can be taken up again.
 */
import { hasAllWounds } from "../rules/fallen.mjs";
import { threatReadout } from "../rules/readouts.mjs";
import { hasSecretDefense } from "../rules/sides.mjs";
import { counted, timeText } from "./components.mjs";

const KEY = "ANIMAPRIME.Tracker.";

/** By name and sign, not by colour alone. */
const SIGNS = { friendly: "shield", hostile: "sword" };

const isSecretTo = ({ isGM }, { side }) => hasSecretDefense(side) && !isGM;

/** @param {string} action  A method of the fight. */
const stepButton = (say, action, { isMain = false, label = action } = {}) => ({
  action,
  name: action,
  isMain,
  label: say(`${KEY}Step.${label}`),
});

/** The side of which the reader sees somebody who may go. */
const sideToGo = (units) => units.find(({ states }) => states.includes("free"))?.side ?? null;

/** Who makes up a side, as far as the reader sees it: a key of `Now.Choosing`. */
function teamOf(side, units) {
  const own = units.filter((unit) => unit.side === side);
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
 * Who acts now, or who has to do something for the fight to go on.
 *
 * A player reads the same words when a unit acts that they do not see, when only such units may go, and when nobody can act
 * any more: which of these it is would tell that there is somebody.
 */
export function nowPart(fight, units, { isGM }, say) {
  // Of the line only `text` may be cut.
  const now = (text, buttons = [], sign = "", [before, after] = ["", ""]) => ({ before, text, after, buttons, sign });
  if (!fight) return now(say(`${KEY}Now.NoFight`));
  if (!fight.round)
    return now(say(`${KEY}Now.NotBegun`), isGM ? [stepButton(say, "startCombat", { isMain: true })] : []);

  const acting = units.find(({ states }) => states.includes("acting"));
  if (acting) {
    const buttons = acting.isOwner
      ? [stepButton(say, "nextTurn", { isMain: true }), stepButton(say, "previousTurn")]
      : [];
    // What happens stays whole beside a long name.
    return now(acting.name, buttons, SIGNS[acting.side], say(`${KEY}Now.Acting`, { name: "\n" }).split("\n"));
  }
  const resume = isGM && fight.canResume ? [stepButton(say, "previousTurn", { label: "Resume" })] : [];
  const side = sideToGo(units);
  if (side) return now(say(`${KEY}Now.Choosing.${teamOf(side, units)}`), resume, SIGNS[side]);
  if (!isGM) return now(say(`${KEY}Now.Waiting`));
  return now(say(`${KEY}Now.Over`), [stepButton(say, "nextRound", { isMain: true }), ...resume]);
}

/** Whose colour a unit has. An ally of the adversaries is one of them. */
const tintOf = ({ side, isAlly }) => (side === "friendly" && isAlly ? "allies" : side);

/** The band above the units of a side. Allies have a heading of their own, unless they are all there is. */
export function bandPart(side, units, say) {
  const isChoosing = sideToGo(units) === side;
  const tint = teamOf(side, units) === "allies" ? "allies" : side;
  return { tint, sign: SIGNS[side], name: say(`${KEY}Team.${tint}`), note: isChoosing ? say(`${KEY}Chooses`) : "" };
}

/** The GM's steps that are not about one turn. */
export function footerPart(fight, units, { isGM }, say) {
  if (!isGM || !fight?.round) return { buttons: [] };
  // When everybody has acted, the button for it stands at the top.
  const isOver = !units.some(({ states }) => states.includes("free") || states.includes("acting"));
  return { buttons: [stepButton(say, "endCombat"), ...(isOver ? [] : [stepButton(say, "nextRound")])] };
}

/**
 * The wounds a unit has suffered, and its threat (rules-spec Q69). The GM reads with them how many wounds it can take, its
 * defense, and in a word how exposed it is. A player finds the first in the tooltip. Of an enemy a player reads the word
 * instead of its threat; what it can take and its defense are secret.
 */
function numbersOf({ threat, defense, wounds, maxWounds }, { word, band }, { isGM, isSecret }, say) {
  const suffered = isSecret
    ? say(`${KEY}Wounds`, { count: wounds })
    : say("ANIMAPRIME.Component.Wounds.Count", { wounds, max: maxWounds });
  const dice = isGM ? say(`${KEY}ThreatOf`, { threat, defense }) : say(`${KEY}Threat`, { count: threat });
  return {
    wounds: { label: suffered, value: String(wounds), of: isGM ? String(maxWounds) : "" },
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

/**
 * @param {UnitEntry} unit
 * @param {Reader} reader
 * @param {Say} say
 */
export function unitRow(unit, reader, say) {
  const { id, name, img, isOwner, scale, conditions } = unit;
  const isSecret = isSecretTo(reader, unit);
  // That an enemy will have another turn, a player learns when it may take it.
  const states = unit.states.map((state) => (isSecret && state === "again" ? "acted" : state));
  const isFallen = states.includes("fallen");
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
  const threat = threatReadout(unit.threat, unit.defense);
  // The name has the colour of the threat, unless the unit is out of the fight.
  const band = isFallen ? "" : threat.key;
  // In the second line scale and turns have the room that the button or the numbers of the GM leave.
  const isAbove = canTake || (reader.isGM && (band === "fatalOpening" || context.length > 1));
  const isFull = isAbove && scaled && turns.length > 0;
  // The button says that the unit may act.
  const told = states.filter((state) => state !== "free" || !canTake);
  // The ground of the row and the line on top tell who acts, so the name has the room of the word. Beside another word, or
  // scale and turns, the picture has to tell alone who has acted.
  const isSpare = (state) =>
    state === "acting" || (state === "acted" && (isFull || told.length > 1)) || (state === "again" && isFull);
  const inWords = (chosen) => chosen.map((state) => brief(say(`${KEY}Short.${state}`), say(`${KEY}State.${state}`)));
  const spare = inWords(told.filter(isSpare));
  const icons = conditions.map((one) => conditionView(one, say));
  const most = isFull ? 2 : MOST_ICONS;
  const rest = icons.length > most ? icons.splice(most - 1) : [];
  return {
    ...{ id, name, img, isFallen, band, tint: tintOf(unit) },
    isActing: states.includes("acting"),
    hasActed: states.includes("acted"),
    // The wounds of a fallen enemy are all it can take, and that is secret.
    numbers:
      isSecret && (isFallen || hasAllWounds(unit))
        ? null
        : numbersOf(
            unit,
            { word: say(`ANIMAPRIME.Component.Threat.${threat.key}`), band },
            { isGM: reader.isGM, isSecret },
            say,
          ),
    // With what has no room beside it, for the tooltip.
    above:
      isAbove && context.length
        ? { ...joined([...context, ...(isFull ? spare : [])]), ...shortened(scaled, turns) }
        : null,
    below: !isAbove && context.length ? { ...joined(context), notes: context } : null,
    standing: joined(inWords(told.filter((state) => !isSpare(state)))),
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
    ...{ id, name, isGoal: true, hasActed: completed },
    sign: SIGNS[side],
    team: say(`${KEY}Team.${side}`),
    progress: completed ? null : brief(progress, say(`${KEY}Goal.Progress`, { progress })),
    countdown: isCounting ? brief(String(loomingTurns), say(`${KEY}Goal.RoundsLeft`, { count: loomingTurns })) : null,
    standing: joined(notes),
  };
}

/**
 * The rows of each list, in their order, each with a `key` that stays the same.
 * @param {UnitEntry[]} units
 * @param {GoalEntry[]} goals
 * @param {Reader} reader
 * @param {Say} say
 */
export function lists(units, goals, reader, say) {
  const rowsOf = (chosen) => chosen.map((unit) => ({ key: unit.id, ...unitRow(unit, reader, say) }));
  const friends = units.filter(({ side }) => side === "friendly");
  const allies = friends.filter(({ isAlly }) => isAlly);
  const main = friends.filter(({ isAlly }) => !isAlly);
  const heading = { key: "allies", divider: say(`${KEY}Team.allies`), order: say(`${KEY}AfterPlayers`) };
  return {
    friendly: [...rowsOf(main), ...(main.length && allies.length ? [heading] : []), ...rowsOf(allies)],
    hostile: rowsOf(units.filter(({ side }) => side === "hostile")),
    goals: goals.map((goal) => ({ key: goal.id, ...goalRow(goal, reader, say) })),
  };
}
