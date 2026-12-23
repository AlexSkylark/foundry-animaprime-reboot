/**
 * What a chat card says to one user, as plain values for templates/chat/card.hbs. No Foundry and no DOM in here.
 *
 * @typedef {object} Reader
 * @property {(key: string, values?: object) => string} say  Localizes a key and fills in its values.
 * @property {boolean} isGM
 * @property {(named: { unit: string, name: string }) => string} nameOf  The name this reader may know a being by.
 *
 * @typedef {object} DieView
 * @property {string} kind
 * @property {string} face    For dice that were not rolled, how many: "×3".
 * @property {string} result  "none", "success", "strike", "charge", "positive", "negative" or "voided"
 * @property {string} label   The same in words.
 *
 * @typedef {object} RollView
 * @property {string} target   Empty when the roll is at nobody.
 * @property {DieView[]} dice
 * @property {string[]} facts
 * @property {string[]} results
 */
import { mayReroll } from "../rules/rerolls.mjs";
import { resolveSkillCheck } from "../rules/skill.mjs";

const KEY = "ANIMAPRIME.Card.";

/** @returns {{ facts: string[], rolls: RollView[], results: string[] }} */
const VIEWS = {
  skill(system, { say }) {
    const { successes } = resolveSkillCheck(system.faces, system.difficulty);
    const dice = system.faces.map((face) => die({ kind: "ability", face, success: face >= system.difficulty }, say));
    const facts = [say(`${KEY}Difficulty`, { difficulty: say(`${KEY}SkillDifficulty.${system.difficulty}`) })];
    if (system.help) facts.push(say(`${KEY}Help`));
    facts.push(say(`${KEY}Successes`, { successes }));
    return { facts, rolls: [{ dice, results: [say(`${KEY}SkillOutcome.${system.outcome}`)] }] };
  },

  luck({ face, outcome }, { say }) {
    const dice = [die({ kind: "luck", face, success: outcome }, say)];
    return { rolls: [{ dice, results: [say(`${KEY}LuckOutcome.${outcome}`)] }] };
  },

  maneuver(system, { say, nameOf }) {
    const [{ dice, strike, charge, bonusStrike, ownerThreatDelta }] = system.outcomes;
    const facts = [];
    if (system.style !== "regular") facts.push(say(`${KEY}Style`, { style: say(`${KEY}StyleName.${system.style}`) }));
    if (bonusStrike) facts.push(say(`${KEY}BonusStrike`, { count: bonusStrike }));
    const results = [];
    if (system.skipped) {
      results.push(say(`${KEY}Skipped.owner`));
    } else {
      if (strike) results.push(say(`${KEY}GainStrike`, { count: strike }));
      if (charge) results.push(say(`${KEY}GainCharge`, { count: charge }));
      if (!strike && !charge) results.push(say(`${KEY}GainNothing`));
      if (ownerThreatDelta) results.push(say(`${KEY}OwnThreat.${ownerThreatDelta > 0 ? "more" : "less"}`));
    }
    if (system.target) {
      const effect = system.style === "methodical" && system.target.hampering ? "hampering" : system.style;
      const { skipped } = system.target;
      results.push(
        say(KEY + (skipped ? `Skipped.${skipped}` : `StyleEffect.${effect}`), { target: nameOf(system.target) }),
      );
    }
    const views = dice.map(({ source, face, gain, cancelledBy }) =>
      die({ kind: source, face, success: gain, voidedBy: cancelledBy }, say),
    );
    return { facts, rolls: [{ dice: views, results }] };
  },

  strike(system, reader) {
    const { say, nameOf } = reader;
    const rolls = system.outcomes.map((outcome, i) => {
      const { secret, damage, skipped } = system.targets[i];
      const name = nameOf(system.targets[i]);
      const facts = [say(`${KEY}Successes`, outcome)];
      if (outcome.modifier) facts.push(say(`${KEY}Modifier`, outcome));
      if (outcome.scaleBonus) facts.push(say(`${KEY}ScaleBonus`, outcome));
      if (damage !== undefined) facts.push(say(`${KEY}Damage${damage ? "Chosen" : "None"}`, { damage }));
      const results = [
        skipped
          ? say(`${KEY}Skipped.${skipped}`, { target: name })
          : strikeResult(outcome, name, secret && !reader.isGM, say),
      ];
      return { target: name, dice: diceOf(outcome, say), facts, results };
    });
    return { rolls };
  },

  achievement(system, { say, nameOf }) {
    const [outcome] = system.outcomes;
    const { hampering, skipped } = system.target;
    const name = nameOf(system.target);
    const facts = [say(`${KEY}Successes`, outcome)];
    if (outcome.modifier) facts.push(say(`${KEY}Modifier`, outcome));
    const count = Math.abs(outcome.progressDelta);
    let result = hampering ? "Hampered" : "Progress";
    if (skipped) result = `Skipped.${skipped}`;
    else if (outcome.completed) result = "Completed";
    else if (!count) result = hampering ? "NotHampered" : "NoProgress";
    const results = [say(`${KEY}${result}`, { target: name, count })];
    return { rolls: [{ target: name, dice: diceOf(outcome, say), facts, results }] };
  },

  action: (system, { nameOf }) => ({ results: [], facts: [], targets: system.targets.map((target) => nameOf(target)) }),

  condition(system, { say }) {
    const rolls = system.conditions.map(({ id, face, ended, threatGain }) => ({
      target: say(`ANIMAPRIME.Condition.${id}`),
      dice: face === null ? [] : [die({ kind: "condition", face, success: ended }, say)],
      results: [ended ? say(`${KEY}ConditionEnded`) : say(`${KEY}ConditionThreat`, { count: threatGain })],
    }));
    return { rolls };
  },
};

/** A card that was opened and not rolled: nothing but whom it is aimed at. */
const unrolled = ({ aimed }, { nameOf }) => ({ rolls: [], targets: aimed.map(nameOf) });

/** What scripts said and rolled, as a part of its own below the rolls. @returns {RollView[]} */
function scriptView({ notes = [], scriptDice = [], targets, target, aimed }, { say, nameOf }) {
  if (!notes.length && !scriptDice.length) return [];
  const beings = aimed?.length ? aimed : (targets ?? [target]);
  const results = notes.map(({ text, target: place }) => {
    // Without values, so that a brace in it stays as the GM wrote it. The template escapes it.
    const words = say(text);
    const being = place === null ? null : beings[place];
    return being ? `${nameOf(being)}: ${words}` : words;
  });
  const dice = scriptDice.flatMap(({ sides, faces }) => faces.map((face) => scriptDie(face, sides, say)));
  return [{ target: "", dice, facts: [], results }];
}

const scriptDie = (face, sides, say) => ({
  ...{ kind: "script", face: String(face), result: "none" },
  label: say(`${KEY}ScriptDie`, { sides, face }),
});

/**
 * With more than one wound, their number and the successes give the defense to whoever divides. A player reads
 * "several" while it is secret.
 */
function strikeResult({ hit, missed, wounds, threatGain }, target, isSecret, say) {
  if (hit && wounds > 1) return say(`${KEY}${isSecret ? "HitSeveral" : "HitMany"}`, { target, count: wounds });
  if (hit) return say(`${KEY}Hit`, { target });
  if (missed) return say(`${KEY}Missed`, { target });
  return threatGain ? say(`${KEY}Threat`, { target, count: threatGain }) : say(`${KEY}Held`, { target });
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

/** @param {{ kind: string, face: number|null, success: any, voidedBy?: string|null }} die  @returns {DieView} */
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
  // Without its unit or its item nobody can choose any more.
  if (state === "choosing" && isGM && !(owner && hasItem)) return ["end"];
  if (state === "choosing") return owner && isOwner ? ["choose"] : [];
  if (state !== "pending" || !(owner ? isOwner : isGM)) return [];
  if (type === "action") return ["retract"];
  return owner && mayReroll(owner) ? ["reroll", "commit"] : ["commit"];
}

/**
 * @param {string} type    Of the message.
 * @param {object} system  Its data model.
 * @param {{ description?: string, effect?: string, additionalEffect?: string }|null} texts  Of the card played, if it is
 *   still there.
 * @param {Reader} reader
 * @param {string[]} [actions]  From `cardActions`.
 */
export function cardContext(type, system, texts, reader, actions = []) {
  const { say } = reader;
  const { description, effect, additionalEffect } = texts ?? {};
  const state = type === "action" && system.state === "pending" ? "armed" : system.state;
  const view = system.given ? unrolled(system, reader) : VIEWS[type](system, reader);
  return {
    type,
    kind: say(type === "action" ? `TYPES.Item.${system.actionType}` : `TYPES.ChatMessage.${type}`),
    name: system.name || (type === "skill" ? say(`${KEY}Untrained`) : ""),
    img: system.img,
    // As the GM wrote them. The template escapes them.
    texts: [description, effect, additionalEffect].filter(Boolean),
    boost: system.boost ? say(`${KEY}Boosted`, system.boost) : "",
    rerolled: system.rerolls ? say(`${KEY}Rerolled`, { count: system.rerolls }) : "",
    // Committed is the usual end and needs no word.
    state: state === "committed" ? "" : say(`${KEY}State.${state}`, { charge: system.charge }),
    stateId: system.state,
    actions: actions.map((id) => ({ id, label: say(`${KEY}Action.${id}`) })),
    ...view,
    rolls: [...(view.rolls ?? []), ...scriptView(system, reader)],
  };
}
