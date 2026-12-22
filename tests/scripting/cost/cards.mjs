/**
 * The cards of docs/recommended-cost.md: the shipped ones (5.1), the examples (5.2) and the effects of the catalogue (2.8)
 * that blocks can say. `cost` is what the document says. A `costing` stands for what it leaves to the GM.
 */
import { convertLegacyScripts } from "../../../src/scripting/convert.mjs";
import * as t from "../helpers.mjs";

const { compare, condition, count, forEach, forEachUnit, has, math, n, need, pick, pool, repeat, script, stat } = t;
const { when, changeRoll, rollDice, roundNumber, faces, total, unitCount } = t;

const lose = (who, name, amount = 1) => pool(who, "remove", amount, name);
const gain = (who, name, amount = 1) => pool(who, "add", amount, name);
const inflict = (id) => condition("target", "add", id);
const hit = { type: "roll", result: "hit" };
const completed = { type: "roll", result: "completed" };
const not = (test) => ({ type: "not", test });
const all = (...tests) => ({ type: "all", tests });
const any = (...tests) => ({ type: "any", tests });
const rolled = (result) => ({ type: "roll", result });
const isType = (who, actorType) => ({ type: "isType", who, actorType });
const isAtLeast = (who, name, amount) => compare(stat(who, name), "atLeast", n(amount));
const upTo = (most, value) => pick("smaller", n(most), value);
const targetsAtMost = (most) => need(compare(count, "atMost", n(most)));
const oneTarget = need(compare(count, "equal", n(1)));
const bonus = (amount) => changeRoll("dice", amount);

const strike = (roll, slots, more) => ({
  type: "strike",
  system: { roll, sdl: 3, targets: 1, range: "short", ...more },
  script: script(slots),
});
const achievement = (roll, slots) => ({ type: "achievement", system: { roll, sdl: 3 }, script: script(slots) });
const maneuver = (roll, slots, gains = [0, 0, 1, 1, 1, 2]) => ({
  type: "maneuver",
  system: { roll, gain: Object.fromEntries(gains.map((face, i) => [`r${i + 1}`, face])) },
  script: script(slots),
});
const card = (type, slots, system = {}) => ({ type, system, script: script(slots) });
const power = (after, ...requirements) => card("power", { requirements, after });
const extra = (after, ...requirements) => card("extra", { requirements, after });
const reaction = (after, ...requirements) => card("reaction", { requirements, after });
const boost = (before, actionTypes = ["strike"], after = []) => card("boost", { before, after }, { actionTypes });
const byHand = (it, costing) => ({ ...it, costing });
const correct = (...corrected) => ({ corrected });

/* 5.1 Shipped cards whose effect is only text get the script they should have. The others are converted. */
export const SHIPPED_SCRIPTS = {
  "Attack Support": reaction([gain("target", "edge")], oneTarget, need({ type: "isOnSide", who: "target" })),
  "Defensive Maneuvers": power([
    repeat(2, when(isAtLeast("self", "strike", 1), [lose("self", "strike"), lose("self", "threat")])),
  ]),
  Ramming: strike("2d", { after: [gain("self", "threat")] }),
  "Supercharge Engine": boost([forEach(bonus(2))]),
};
export const scriptOfShipped = ({ name, type, system }) =>
  SHIPPED_SCRIPTS[name]?.script ?? convertLegacyScripts({ type, ...system }).script;

/* 5.2 */
export const EXAMPLES = {
  "Take the Heat": [
    0,
    reaction(
      [repeat(2, when(isAtLeast("target", "threat", 1), [lose("target", "threat"), gain("self", "threat")]))],
      oneTarget,
    ),
  ],
  "Grit Your Teeth": [
    3,
    power([lose("self", "wounds"), { type: "note", text: "Back." }], need(isAtLeast("self", "wounds", 1))),
  ],
  "Turn the Tables, moving 3": [4, byHand(swap(), moving(3))],
  "Turn the Tables, moving 4": [6, byHand(swap(), moving(4))],
  "Study the Mechanism": [2, study("2d")],
  Afterburner: [1, boost([forEach(bonus(3)), gain("self", "threat", 2)])],
  Brace: [
    2,
    reaction(
      [when(compare(count, "equal", n(1)), [gain("target", "guard", 2)], [gain("self", "guard", 2)])],
      targetsAtMost(1),
    ),
  ],
  Unleash: [8, unleash()],
  "Unleash, once per fight": [5, unleash({ useLimit: { times: 1, per: "fight" } })],
  "Tribute or Wrath": [
    2,
    power(
      [repeat(2, when(isAtLeast("target", "strike", 1), [lose("target", "strike")], [gain("target", "threat")]))],
      oneTarget,
    ),
  ],
  "Pack Tactics": [2, strike("1d", { before: [bonus(upTo(3, unitCount("allies")))] }, { sdl: 2 })],
  "Bristling Hide": [1, reaction([gain("target", "threat")])],
};

function swap() {
  const [self, target] = [stat("self", "threat"), stat("target", "threat")];
  return power(
    [
      pool("target", "set", math(target, "add", self), "threat"),
      pool("self", "set", math(target, "subtract", self), "threat"),
      pool("target", "set", math(target, "subtract", self), "threat"),
    ],
    oneTarget,
    need(compare(self, "more", target)),
  );
}
function moving(amount) {
  return correct({ line: "target.threat", amount }, { line: "self.threat", amount: -amount });
}
function study(roll) {
  const progress = rolled("progress");
  return achievement(roll, { after: [when(compare(progress, "atLeast", n(1)), [gain("self", "strike", progress)])] });
}
function unleash(more) {
  const slots = {
    requirements: [need(has("self", "immobilized"))],
    before: [condition("self", "remove", "immobilized"), forEach(bonus(3))],
  };
  // The system cannot know that only the user's own card gives the condition.
  return byHand(
    strike("3d+1", slots, { targets: 99, ...more }),
    correct({ line: "needs.self.immobilized", often: "ownCondition" }),
  );
}

/* 2.8 */
const seldom = (line) => correct({ line, often: "seldom" });
const nearMiss = (...harm) =>
  strike("1d", { after: [when(all(not(hit), compare(rolled("successes"), "atLeast", n(2))), harm)] });
const HARMS = ["burning", "bleeding", "poisoned"];
const cleanseSelf = HARMS.map((id) => condition("self", "remove", id));
const harms = HARMS.map((id) => has("target", id));

export const CATALOGUE = {
  "A1 Momentum": [
    0,
    maneuver("5d", { after: [when(compare(rolled("strike"), "atLeast", n(3)), [gain("self", "charge")])] }),
  ],
  "A1 Harrying": [0, maneuver("4d", { requirements: [targetsAtMost(2)], after: [forEach(gain("target", "threat"))] })],
  "A1 Catch Your Breath": [
    0,
    maneuver("3d", {
      after: [when(compare(stat("self", "focus"), "less", stat("self", "focusMax")), [gain("self", "focus")])],
    }),
  ],
  "A1 Gather Power": [0, maneuver("6d", { after: [gain("self", "threat")] }, [0, 0, 0, 2, 2, 2])],
  "A2 Burn the Reserve": [
    0,
    extra([lose("self", "strike", 2), gain("self", "charge")], need(isAtLeast("self", "strike", 2))),
  ],
  "A2 Feint of Weakness": [0, power([gain("self", "strike", 5), gain("self", "threat", 2)])],
  "A2 Overclock": [
    2,
    power([
      pool("self", "set", math(stat("self", "focusMax"), "add", n(2)), "focus"),
      condition("self", "add", "hexed"),
    ]),
  ],
  "A2 Emergency Reserves": [
    0,
    power([gain("self", "charge", 3)], need(compare(stat("self", "charge"), "atMost", n(2)))),
  ],
  "A2 Recalibrate": [3, power([gain("self", "rerolls")])],
  "A3 Hand-off": [0, reaction([lose("self", "strike", 2), gain("target", "strike", 2)], oneTarget)],
  "A3 Feed the Engine": [
    0,
    extra([lose("self", "charge", 2), gain("target", "charge", 2)], oneTarget, need(isType("target", "vehicle"))),
  ],
  "A3 Fetch and Carry": [
    0,
    maneuver("5d", {
      after: ["strike", "charge"].flatMap((id) => [gain("target", id, rolled(id)), lose("self", id, rolled(id))]),
    }),
  ],
  "A4 Rally": [2, power([forEach(gain("target", "strike"), lose("target", "threat"))], targetsAtMost(3))],
  "A4 Cheer": [
    0,
    power(
      [forEach(when(compare(stat("target", "focus"), "less", stat("target", "focusMax")), [gain("target", "focus")]))],
      targetsAtMost(2),
    ),
  ],
  "A4 Command": [1, power([gain("target", "strike", 3), inflict("supported")], oneTarget)],
  "A4 Orders!": [1, power([forEach(gain("target", "strike", 2))], targetsAtMost(3))],
  "A5 Building Rage, builds": [1, strike("1d", { after: [gain("self", "counter")] })],
  "A5 Building Rage, spends": [
    0,
    strike("1d", { before: [bonus(upTo(4, stat("self", "counter"))), pool("self", "set", 0, "counter")] }),
  ],
  "B1 Hunter's Strike": [1, strike("1d", { before: [when(has("target", "marked"), [bonus(2)])] })],
  "B1 Executioner": [2, strike("1d", { before: [when(isAtLeast("target", "wounds", 1), [bonus(2)])] })],
  "B1 Tank Buster": [1, strike("1d", { before: [when(isType("target", "vehicle"), [bonus(2)])] })],
  "B2 Unload": [
    0,
    strike("1d", { before: [repeat(4, when(isAtLeast("self", "charge", 1), [lose("self", "charge"), bonus(1)]))] }),
  ],
  "B2 Second Gear": [1, boost([bonus(2)], ["maneuver"])],
  "B3 Rending Strike": [2, nearMiss(inflict("bleeding"))],
  "B3 Nip at the Heels": [1, nearMiss(lose("target", "strike"))],
  "B3 Fuel Leak": [2, nearMiss(lose("target", "charge", 2))],
  "B3 Shield Strip": [1, nearMiss(condition("target", "remove", "shielded"))],
  "B4 Relentless": [2, strike("1d", { after: [when(hit, [gain("target", "threat", 2)])] })],
  "B4 Twin Wound": [
    7,
    byHand(
      strike("1d", {
        before: [
          when(has("target", "marked"), [changeRoll("extraWounds", 1), condition("target", "remove", "marked")]),
        ],
      }),
      correct({ line: "target.cleanse", as: "drawback" }),
    ),
  ],
  "B5 Chain Kill": [1, strike("1d", { after: [forEach(when(hit, [gain("self", "strike")]))] })],
  "B5 Breakthrough": [
    3,
    achievement("1d", { after: [when(completed, [gain("self", "strike", 2), gain("self", "charge")])] }),
  ],
  "B5 Double or Nothing": [
    1,
    strike("1d", { after: [when(hit, [gain("self", "strike", 3)], [gain("self", "threat", 2)])] }),
  ],
  "B6 Opportunist": [2, strike("3d+1", { requirements: [need(t.lookAt("target", "vulnerable"))] }, { sdl: 2 })],
  "B6 Opportunist at 3d+2": [
    4,
    strike(
      "3d+2",
      {
        requirements: [
          need(
            compare(
              math(stat("target", "threat"), "multiply", n(5)),
              "more",
              math(stat("target", "defense"), "multiply", n(3)),
            ),
          ),
        ],
      },
      { sdl: 2 },
    ),
  ],
  "B7 Piercing, resistance": [1, strike("1d", { before: [changeRoll("ignoredResistance", 99)] })],
  "B7 Piercing, weakness": [2, strike("1d", { before: [changeRoll("abilityFactor", 2)] })],
  "B8 Critical": [
    1,
    byHand(
      strike("1d", { after: [when(compare(faces(6), "atLeast", n(2)), [inflict("dazed")])] }),
      seldom("target.dazed"),
    ),
  ],
  "B9 Open the Line": [2, reaction([gain("target", "edge", 2)], oneTarget)],
  "C1 Mark of Doom": [4, power([inflict("doomed")], oneTarget)],
  "C1 Mark the Prey": [1, extra([inflict("marked")], oneTarget)],
  "C1 Ignite": [2, power([inflict("burning")], oneTarget)],
  "C1 Spread the Sickness": [
    3,
    power([when(has("target", "poisoned"), [forEach(inflict("poisoned"))])], targetsAtMost(3)),
  ],
  "C1 Unguarded": [4, power([inflict("unguarded")], oneTarget)],
  "C1 Flash": [2, byHand(power([inflict("dazed"), inflict("weakened")], oneTarget), { ticked: ["oneTurn"] })],
  "C2 Cash In": [
    3,
    byHand(
      strike("1d", { before: [when(has("target", "marked"), [bonus(4), condition("target", "remove", "marked")])] }),
      correct({ line: "target.cleanse", as: "drawback" }),
    ),
  ],
  "C2 Detonate": [
    1,
    byHand(
      extra([
        when(any(...harms), [...HARMS.map((id) => condition("target", "remove", id)), gain("target", "threat", 2)]),
      ]),
      // Of the three, it usually finds one.
      correct({ line: "target.cleanse", as: "drawback", amount: 1 }),
    ),
  ],
  "C2 Drop Guard": [
    0,
    strike("1d", {
      requirements: [need(has("self", "shielded"))],
      before: [condition("self", "remove", "shielded"), bonus(3)],
    }),
  ],
  // Two different ones of the three. They work for the user, so giving them up is a drawback.
  "C2 Critical Mass": [
    0,
    byHand(
      power(
        [
          when(any(all(harms[0], harms[1]), all(harms[0], harms[2]), all(harms[1], harms[2])), [
            ...HARMS.map((id) => condition("target", "remove", id)),
            inflict("doomed"),
          ]),
        ],
        oneTarget,
      ),
      correct({ line: "target.cleanse", as: "drawback", amount: 2 }),
    ),
  ],
  "C3 Return to Sender": [6, returning(HARMS)],
  "C3 Return to Sender, one condition": [2, returning(["burning"])],
  "C3 Pass the Threat": [
    2,
    power([lose("self", "threat", 2), gain("target", "threat", 2)], need(isAtLeast("self", "threat", 2))),
  ],
  "C4 Burn Bright": [0, power(["empowered", "quickened", "doomed"].map((id) => condition("self", "add", id)))],
  "C4 Stance": [2, power(["empowered", "quickened"].map((id) => condition("self", "add", id)))],
  "C5 Silence by Convention": [1, power([inflict("diseased")], oneTarget)],
  "C5 Silence, by hand": [
    4,
    byHand(power([], oneTarget), { added: [{ effect: "other", amount: 4, note: "silenced" }] }),
  ],
  "C6 Purge": [
    3,
    power(
      ["burning", "bleeding", "hexed"].map((id) => condition("target", "remove", id)),
      oneTarget,
    ),
  ],
  "C6 Shake It Off": [2, extra([...cleanseSelf, lose("self", "strike")])],
  "C6 Shrug Off": [2, power([...cleanseSelf, lose("self", "threat", 2)])],
  "C7 Mounting Dread": [3, reaction([forEachUnit("enemies", gain("unit", "threat"))])],
  "C7 Regeneration": [1, reaction([lose("self", "threat")])],
  "C7 Withering": [1, reaction([lose("target", "strike")])],
  "C8 Slow Fuse": [4, byHand(power([gain("target", "threat", 4)], oneTarget), { ticked: ["later"] })],
  "D1 Parry": [0, reaction([lose("self", "strike"), lose("self", "threat")], need(isAtLeast("self", "strike", 1)))],
  "D3 Disarm, power": [2, power([lose("target", "strike", 2), gain("self", "strike")], oneTarget)],
  "D3 Disarm, extra": [4, extra([lose("target", "strike", 2), gain("self", "strike")], oneTarget)],
  "D3 Roar": [4, power([forEach(lose("target", "strike"), gain("target", "threat"))], targetsAtMost(3))],
  "D3 Tax the Caster": [3, power([inflict("hexed"), lose("target", "charge")], oneTarget)],
  "D6 Break Concentration": [
    2,
    byHand(reaction([{ type: "disarmBoost", who: "target" }], oneTarget), { moment: "sometimes" }),
  ],
  "D7 Knock Senseless": [6, byHand(power([], oneTarget), { added: [{ effect: "lostTurn" }] })],
  "E1 Bloodied Fury": [1, strike("1d", { before: [bonus(upTo(3, stat("self", "wounds")))] })],
  "E1 Cornered": [
    2,
    byHand(
      boost([
        when(compare(math(stat("self", "woundsMax"), "subtract", stat("self", "wounds")), "atMost", n(1)), [
          forEach(bonus(3)),
        ]),
      ]),
      seldom("roll.dice"),
    ),
  ],
  "E2 Wrath as first read": [4, wrath([lose("self", "threat", 2)])],
  "E2 Wrath": [3, byHand(wrath([lose("self", "threat", 2)]), seldom("needs.self.threat"))],
  "E2 Wrath without the shedding": [1, byHand(wrath([]), seldom("needs.self.threat"))],
  "E3 Avenge": [2, byHand(reaction([gain("self", "strike", 3), gain("self", "focus")]), { moment: "rarely" })],
  "E4 Blood Price": [
    0,
    power(
      [gain("self", "wounds"), gain("self", "charge", 4)],
      need(compare(math(stat("self", "woundsMax"), "subtract", stat("self", "wounds")), "more", n(1))),
    ),
  ],
  "E4 Sacrificial Lunge": [
    0,
    power([pool("self", "set", stat("self", "woundsMax"), "wounds"), gain("target", "threat", 3)]),
  ],
  "E5 Gambler's Die": [
    1,
    extra([
      rollDice(1, 6),
      {
        type: "if",
        branches: [
          { test: compare(total, "atMost", n(2)), blocks: [pool("self", "set", 0, "strike")] },
          { test: compare(total, "atMost", n(5)), blocks: [gain("self", "strike", 2)] },
        ],
        else: [gain("self", "strike", 4)],
      },
    ]),
  ],
  "E6 Mend": [4, power([lose("target", "wounds")], oneTarget)],
  "E6 Back on Your Feet": [6, byHand(power([], oneTarget), { added: [{ effect: "revive" }] })],
  "E6 Devour": [
    1,
    byHand(
      power([gain("target", "wounds"), lose("self", "wounds")], oneTarget),
      correct({ line: "target.wounds", as: "drawback" }),
    ),
  ],
  "E6 Ward": [3, byHand(power([lose("target", "wounds")], oneTarget), { ticked: ["later"] })],
  "F1 Rising Tempo": [2, strike("1d", { before: [bonus(upTo(3, math(roundNumber, "subtract", n(1))))] })],
  "F1 Enrage Timer": [
    1,
    byHand(strike("1d", { before: [when(compare(roundNumber, "atLeast", n(5)), [bonus(2)])] }), seldom("roll.dice")),
  ],
  "F2 Swarm": [2, strike("1d", { before: [bonus(upTo(3, unitCount("allies")))] })],
  "F2 Underdog": [
    2,
    strike("1d", {
      before: [bonus(upTo(3, pick("larger", n(0), math(unitCount("enemies"), "subtract", unitCount("allies")))))],
    }),
  ],
  "F3 Gather the Storm": [0, power([condition("self", "add", "immobilized")], need(not(has("self", "immobilized"))))],
  "F4 Baton Pass": [3, byHand(power([], oneTarget), { added: [{ effect: "extraTurn" }] })],
  "G2 Tall Poppies": [
    3,
    power([forEach(when(isAtLeast("target", "strike", 4), [gain("target", "threat", 2)]))], targetsAtMost(3)),
  ],
  "G3 Dilemma, its cheaper branch": [2, power([lose("target", "strike", 2)], oneTarget)],
  "H1 Ritual": [2, power([gain("target", "progress", 2)], oneTarget, need(isType("target", "goal")))],
  "H1 Sabotage": [2, power([lose("target", "progress", 2)], oneTarget, need(isType("target", "goal")))],
  "H1 Buy Time": [3, power([gain("target", "countdown")], oneTarget, need(isType("target", "goal")))],
  "H2 Never Zero": [
    1,
    achievement("1d", {
      after: [when(all(compare(rolled("progress"), "equal", n(0)), not(completed)), [gain("target", "progress")])],
    }),
  ],
  "H3 Study the Mechanism on 1d": [1, study("1d")],
  "H4 Weak Point": [
    5,
    achievement("1d", { after: [when(completed, [forEachUnit("enemies", condition("unit", "remove", "shielded"))])] }),
  ],
};

function returning(ids) {
  return power(
    ids.map((id) => when(has("self", id), [condition("self", "remove", id), inflict(id)])),
    oneTarget,
  );
}
function wrath(after) {
  return strike("2d+1", { requirements: [need(isAtLeast("self", "threat", 4))], after }, { sdl: 4 });
}
