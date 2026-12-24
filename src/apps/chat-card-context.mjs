/**
 * What a chat card says to one user, as plain values for the partial `ap-chat-frame`. No Foundry and no DOM in here.
 *
 * What the reader may not know is left out here: of an enemy a player gets neither the number of wounds nor anything else
 * that would give its defense away. That power scale changed a strike is told to everyone (G38).
 *
 * @typedef {object} Reader
 * @property {(key: string, values?: object) => string} say  Localizes a key and fills in its values.
 * @property {boolean} isGM
 * @property {(named: { unit: string, name: string }) => string} nameOf  The name this reader may know a being by.
 */
import { assetPath, rollPicture } from "../config/constants.mjs";
import { CONDITIONS } from "../rules/conditions.mjs";
import { mayReroll } from "../rules/rerolls.mjs";
import { resolveSkillCheck } from "../rules/skill.mjs";
import { diceOfThreat } from "../rules/strike.mjs";
import { chatFrame, conditionChip, counted, diceLegend, dieView, listed } from "./components.mjs";

const KEY = "ANIMAPRIME.Card.";
/** From this many targets on, the others show only name and result until they are opened (G8). */
const SHOWN_TARGETS = 3;

const resultOf = (tone, text) => ({ tone, text });
/** "4 successes · Hit". None are not counted: the words after it say so. */
const withSuccesses = (count, text, say) =>
  count > 0 ? say(`${KEY}Joined`, { left: counted(KEY + "Successes", count, say), right: text }) : text;

/** Each gives the sections of a card, and what else its frame says. */
const VIEWS = {
  skill(system, { say }) {
    const { successes } = resolveSkillCheck(system.faces, system.difficulty);
    const dice = system.faces.map((face) => die({ kind: "ability", face, success: face >= system.difficulty }, say));
    const words = say(`${KEY}SkillOutcome.${system.outcome}`);
    return {
      note: say(`${KEY}SkillDifficulty.${system.difficulty}`),
      sections: [
        {
          dice,
          facts: system.help ? [say(`${KEY}Help`)] : [],
          result: resultOf(system.outcome, withSuccesses(successes, words, say)),
        },
      ],
    };
  },

  luck({ face, outcome }, { say }) {
    const isGood = outcome === "positive";
    const dice = [die({ kind: "luck", face, success: isGood ? "positive" : "negative" }, say)];
    return {
      sections: [{ dice, result: resultOf(isGood ? "success" : "failure", say(`${KEY}LuckOutcome.${outcome}`)) }],
    };
  },

  maneuver(system, { say, nameOf }) {
    const [{ dice, strike, charge, bonusStrike, ownerThreatDelta }] = system.outcomes;
    const facts = lostDice(
      dice.map(({ cancelledBy }) => cancelledBy),
      say,
    );
    if (bonusStrike) facts.push(counted(KEY + "BonusStrike", bonusStrike, say));
    if (ownerThreatDelta && !system.skipped)
      facts.push(say(`${KEY}OwnThreat.${ownerThreatDelta > 0 ? "more" : "less"}`));
    if (system.target) {
      const { skipped, hampering } = system.target;
      const effect = system.style === "methodical" && hampering ? "hampering" : system.style;
      facts.push(
        say(KEY + (skipped ? `Skipped.${skipped}` : `StyleEffect.${effect}`), { target: nameOf(system.target) }),
      );
    }
    const gains = [
      ...(strike ? [counted(KEY + "GainStrike", strike, say)] : []),
      ...(charge ? [counted(KEY + "GainCharge", charge, say)] : []),
    ];
    let result = resultOf("failure", say(`${KEY}GainNothing`));
    if (system.skipped) result = resultOf("cancelled", say(`${KEY}Skipped.owner`));
    else if (gains.length)
      result = resultOf(
        "success",
        gains.reduce((left, right) => say(`${KEY}Joined`, { left, right })),
      );
    const views = dice.map(({ source, face, gain, cancelledBy }) =>
      die({ kind: source, face, success: gain, voidedBy: cancelledBy }, say),
    );
    const given = ["strike", "charge"].filter((gain) => views.some((view) => view.result === gain));
    const legend = given.map((sign) => ({ sign, text: say(`${KEY}Gives.${sign}`) }));
    return {
      note: system.style === "regular" ? "" : say(`${KEY}Style`, { style: say(`${KEY}StyleName.${system.style}`) }),
      sections: [{ dice: views, legend, facts, result }],
    };
  },

  strike(system, { say, nameOf, isGM }) {
    const sections = system.outcomes.map((outcome, i) => {
      const target = system.targets[i];
      const facts = factsOf(outcome, say);
      if (outcome.scaleBonus) facts.push(say(`${KEY}ScaleBonus`, outcome));
      if (target.damage !== undefined)
        facts.push(say(`${KEY}Damage${target.damage ? "Chosen" : "None"}`, { damage: target.damage }));
      const result = skippedResult(target, nameOf, say) ?? strikeResult(outcome, target.secret && !isGM, say);
      const dice = diceOf({ dice: target.skipped ? outcome.dice : withThreat(outcome, target.scale) }, say);
      return { title: nameOf(target), dice, facts, result };
    });
    return { sections: sections.map((section, i) => ({ ...section, isFolded: i >= SHOWN_TARGETS })) };
  },

  achievement({ target, outcomes: [outcome] }, { say, nameOf }) {
    const { completed, progressDelta, total } = outcome;
    const count = Math.abs(progressDelta);
    let [tone, words] = ["failure", say(`${KEY}${target.hampering ? "NotHampered" : "NoProgress"}`)];
    if (completed) [tone, words] = ["success", say(`${KEY}Completed`)];
    else if (count) [tone, words] = ["partial", say(`${KEY}${target.hampering ? "Hampered" : "Progress"}`, { count })];
    const result = skippedResult(target, nameOf, say) ?? resultOf(tone, withSuccesses(total, words, say));
    return { sections: [{ title: nameOf(target), dice: diceOf(outcome, say), facts: factsOf(outcome, say), result }] };
  },

  action: ({ targets }, reader) => ({ sections: [], aimed: aimedAt(targets, reader) }),

  condition({ conditions }, { say }) {
    const sections = conditions.map(({ id, face, ended, threatGain }) => ({
      // The strength is the unit's; the threat it gave is told in the result.
      chip: conditionChip({ id, icon: iconOf(id) }, say),
      dice: face === null ? [] : [die({ kind: "condition", face, success: ended }, say)],
      result: ended
        ? resultOf("success", say(`${KEY}ConditionEnded`))
        : resultOf("partial", say(`${KEY}ConditionThreat`, { count: threatGain })),
    }));
    return { sections };
  },
};

const iconOf = (id) => assetPath(`icons/${CONDITIONS.find((one) => one.id === id)?.icon}`);

/** Whom a card without a roll is aimed at, in one line. */
function aimedAt(beings, { say, nameOf }) {
  if (!beings.length) return "";
  return say(`${KEY}Aimed.${beings.length === 1 ? "one" : "other"}`, { names: listed(beings.map(nameOf), say) });
}

/** What scripts said and rolled, as a part of its own below the rolls. */
function scriptSections({ notes = [], scriptDice = [], targets, target, aimed }, { say, nameOf }) {
  if (!notes.length && !scriptDice.length) return [];
  const beings = aimed?.length ? aimed : (targets ?? [target]);
  const lines = notes.map(({ text, target: place }) => {
    // Without values, so that a brace in it stays as the GM wrote it. The template escapes it.
    const words = say(text);
    const being = place === null ? null : beings[place];
    return being ? `${nameOf(being)}: ${words}` : words;
  });
  const dice = scriptDice.flatMap(({ sides, faces }) =>
    faces.map((face) => ({
      ...{ kind: "script", face: String(face), result: "none" },
      label: say(`${KEY}ScriptDie`, { sides, face }),
    })),
  );
  const legend = scriptDice.map(({ sides, faces }) => ({
    text: say(`${KEY}ScriptDice`, { count: faces.length, sides }),
  }));
  return [{ notes: lines, dice, legend }];
}

/** @returns {object|null} what is said when the commit gave this being nothing */
const skippedResult = ({ skipped, ...being }, nameOf, say) =>
  skipped ? resultOf("cancelled", say(`${KEY}Skipped.${skipped}`, { target: nameOf(being) })) : null;

/**
 * With more than one wound, their number and the successes give the defense to whoever divides. A player reads
 * "several" while it is secret.
 */
function strikeResult({ hit, wounds, threatGain, missed, total }, isSecret, say) {
  let [tone, words] = ["failure", say(`${KEY}${missed ? "Missed" : "Held"}`)];
  if (hit) {
    const key = wounds > 1 ? (isSecret ? "HitSeveral" : "HitMany") : "Hit";
    [tone, words] = ["success", say(`${KEY}${key}`, { count: wounds })];
  } else if (!missed && threatGain) [tone, words] = ["partial", say(`${KEY}Threat`, { count: threatGain })];
  return resultOf(tone, withSuccesses(total, words, say));
}

/** What keeps dice from counting, in words with how many: the die alone would tell it by its look only. */
function lostDice(reasons, say) {
  const counts = new Map();
  for (const reason of reasons) if (reason) counts.set(reason, (counts.get(reason) ?? 0) + 1);
  return [...counts].map(([reason, count]) => counted(`${KEY}Lost.${reason}`, count, say));
}

function factsOf({ dice, modifier }, say) {
  const facts = lostDice(
    dice.map(({ voidedBy }) => voidedBy),
    say,
  );
  if (modifier) facts.push(say(`${KEY}Modifier`, { modifier }));
  return facts;
}

/** The dice of a strike. When it does not hit, each success tells whether it gives threat. */
function withThreat(outcome, scale) {
  if (outcome.hit) return outcome.dice;
  const giving = diceOfThreat(outcome, scale);
  return outcome.dice.map((one) => (one.success ? { ...one, success: giving.has(one) ? "threat" : "noThreat" } : one));
}

/** The dice rolled, one by one, then those that were not, one entry for each kind and reason. */
function diceOf({ dice }, say) {
  const views = dice.filter(({ face }) => face !== null).map((one) => die(one, say));
  const unrolled = new Map();
  for (const one of dice.slice(views.length)) {
    const id = `${one.kind} ${one.voidedBy}`;
    unrolled.set(id, { ...one, count: (unrolled.get(id)?.count ?? 0) + 1 });
  }
  return [...views, ...[...unrolled.values()].map((one) => die(one, say))];
}

/** One die as `dieView` takes it. @param {{ kind: string, face: number|null, success: any, voidedBy?: string|null }} die */
function die({ kind, face, success, voidedBy = null, count }, say) {
  const name = say(`${KEY}Die.${kind}`) + (count > 1 ? ` ×${count}` : "");
  const result = voidedBy ? "voided" : typeof success === "string" ? success : success ? "success" : "none";
  const words = voidedBy ? say(`${KEY}VoidedBy.${voidedBy}`) : say(`${KEY}DieResult.${result}`);
  return {
    kind,
    face: face === null ? `×${count}` : String(face),
    result,
    label: say(`${KEY}DieLabel`, { name, words }),
  };
}

/** The dice as they are drawn, with what their signs mean. */
function dressed({ dice = [], legend = [], ...section }, look, say) {
  return {
    ...section,
    dice: dice.map((one) => dieView({ ...one, ...look })),
    legend: [
      ...diceLegend(
        dice.filter(({ kind }) => kind !== "script"),
        say,
      ),
      ...legend,
    ],
  };
}

/** Whether nobody can choose for a card any more, without its unit or its item. @param {object} card  As below. */
export const isStuck = ({ state, owner, hasItem = true }) => state === "choosing" && !(owner && hasItem);

/**
 * What this user may do with a card. Buttons only: the GM's client checks it again.
 * @param {object} card
 * @param {string} [card.type]   Of the message. Without a roll only an armed boost waits.
 * @param {string} card.state
 * @param {{ type: string, reroll: number }|null} card.owner  The unit that acted, null when it is gone.
 * @param {boolean} card.isOwner  The user owns it, as every GM does.
 * @param {boolean} card.isGM
 * @param {boolean} [card.hasItem]  The item it was made with is still there.
 * @returns {("choose"|"end"|"retract"|"reroll"|"commit")[]}
 */
export function cardActions({ type, state, owner, isOwner, isGM, hasItem = true }) {
  if (isStuck({ state, owner, hasItem })) return isGM ? ["end"] : [];
  if (state === "choosing") return isOwner ? ["choose"] : [];
  if (state !== "pending" || !(owner ? isOwner : isGM)) return [];
  if (type === "action") return ["retract"];
  return owner && mayReroll(owner) ? ["reroll", "commit"] : ["commit"];
}

/** The step forward is gold (G28). */
const MAIN_ACTIONS = ["choose", "commit"];

/** What the card waits for, and its buttons. Buttons also stand on a card that does not wait. */
function footOf(type, { state, charge }, { actions = [], rerollsLeft = 0, isStuck = false }, say) {
  const isWaiting = state === "choosing" || state === "pending";
  if (!isWaiting && !actions.length) return null;
  const words = type === "action" && state === "pending" ? "armed" : isStuck ? "stuck" : state;
  return {
    text: isWaiting ? say(`${KEY}State.${words}`, { charge }) : "",
    actions: actions.map((id) => ({
      action: `card.${id}`,
      label: say(`${KEY}Action.${id}`, { left: rerollsLeft }),
      isMain: MAIN_ACTIONS.includes(id),
    })),
  };
}

/**
 * @param {string} type    Of the message.
 * @param {object} system  Its data model.
 * @param {{ description?: string, effect?: string, additionalEffect?: string }|null} texts  Of the card played, if it is
 *   still there.
 * @param {Reader} reader
 * @param {{ actions?: string[], rerollsLeft?: number, isStuck?: boolean }} [may]  From `cardActions` and `isStuck`.
 */
export function cardContext(type, system, texts, reader, may = {}) {
  const { say } = reader;
  const { description, effect, additionalEffect } = texts ?? {};
  const isCancelled = system.state === "cancelled";
  const isUnrolled = Boolean(system.given);
  let [view, problem] = [{ sections: [], aimed: "" }, null];
  try {
    view = isUnrolled ? { sections: [], aimed: aimedAt(system.aimed, reader) } : VIEWS[type](system, reader);
  } catch (error) {
    // A record that does not add up. The rest of the card is still true.
    problem = error;
    view.sections = [{ facts: [say(`${KEY}Broken`)] }];
  }
  const sections = [...view.sections, ...scriptSections(system, reader)].map((section) =>
    dressed(section, { type, isCancelled }, say),
  );
  if (isCancelled) {
    // Nothing of it came true, so no bar says what would have.
    for (const section of sections) section.result = null;
    sections.push({ result: resultOf("cancelled", say(`${KEY}State.cancelled`)) });
  }
  const kind = say(type === "action" ? `TYPES.Item.${system.actionType}` : `TYPES.ChatMessage.${type}`);
  const name =
    system.name || (type === "skill" ? say(system.unit === null ? "ANIMAPRIME.FreeRoll.Name" : `${KEY}Untrained`) : "");
  // As the GM wrote them. The template escapes them.
  const cardTexts = [description, effect, additionalEffect].filter(Boolean);
  const details = [
    ...(system.fired ? [say(`${KEY}Fired.${system.fired}`)] : []),
    ...(system.once ? [say("ANIMAPRIME.Once.OnCard")] : []),
    ...(system.boost ? [say(`${KEY}Boosted`, system.boost)] : []),
    ...(system.rerolls ? [say(`${KEY}Rerolled`, { count: system.rerolls })] : []),
  ];
  return {
    ...chatFrame({
      type,
      state: system.state,
      kind: name ? kind : "",
      name: name || kind,
      img: rollPicture(type, system.img),
      note: view.note ?? "",
      details,
      texts: cardTexts,
      // Beside a roll the texts are only looked up.
      textsLabel: cardTexts.length && type !== "action" && !isUnrolled ? say(`${KEY}Text`) : "",
      aimed: view.aimed ?? "",
      sections,
      waiting: footOf(type, system, may, say),
      isCancelled,
    }),
    problem,
  };
}
