import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cardActions, cardContext } from "../../src/apps/chat-card-context.mjs";
import { ACTION_TYPES } from "../../src/config/constants.mjs";
import {
  readAchievement,
  readManeuver,
  readStrike,
  recordAchievement,
  recordManeuver,
  recordStrike,
} from "../../src/data/roll-record.mjs";
import { CONDITIONS } from "../../src/rules/conditions.mjs";
import { MANEUVER_DICE, MANEUVER_STYLES, maneuverPool } from "../../src/rules/maneuver.mjs";
import { DIE_KINDS, VOID_REASONS, achievementPool, strikePool } from "../../src/rules/strike.mjs";

const file = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const languages = { en: JSON.parse(file("lang/en.json")), "pt-BR": JSON.parse(file("lang/pt-BR.json")) };

/** Throws for a key without text and for a value the text asks for and does not get. */
const sayIn = (language) => (key, values) => {
  const found = key.split(".").reduce((node, part) => node?.[part], languages[language]);
  if (typeof found !== "string") throw new Error(`No text in ${language}: ${key}`);
  return found.replace(/\{(\w+)\}/g, (_, name) => {
    if (values?.[name] === undefined) throw new Error(`No ${name} for ${key}`);
    return values[name];
  });
};
const nameOf = ({ name }) => name || "Unknown";
const show = (type, system, { isGM = false, language = "en", texts = null } = {}) =>
  cardContext(type, system, texts, { say: sayIn(language), isGM, nameOf });

const card = { state: "pending", name: "Laser", img: "laser.webp", rerolls: 0, boost: null };
const target = { unit: "Scene.a.Token.b", name: "Drone", secret: true };

function strikeCard({ defense = 4, secret = true, scale = 1, faces = [6, 6, 6, 6], damage, ...pool }) {
  const roll = { ...target, secret, scale, damage, pool: strikePool({ abilityDice: 4, ...pool }), faces };
  const targets = [recordStrike(roll, defense)];
  return { ...card, targets, outcomes: targets.map(readStrike) };
}
function achievementCard(difficulty, faces, hampering = false) {
  const pool = achievementPool({ abilityDice: faces.length, hampering });
  const record = recordAchievement({ ...target, pool, faces, hampering }, difficulty);
  return { ...card, target: record, outcomes: [readAchievement(record)] };
}
function maneuverCard({ style = "regular", hampering = false, faces = [1, 3, 6], dazed = 0 } = {}) {
  const pool = { rolled: maneuverPool(faces.length).rolled };
  const record = recordManeuver({ pool, faces, gain: { 1: 0, 2: 0, 3: 1, 4: 1, 5: 1, 6: 2 }, style, dazed });
  const aimed = ["cunning", "methodical", "supportive"].includes(style);
  return { ...card, ...record, target: aimed ? { ...target, hampering } : null, outcomes: [readManeuver(record)] };
}
const resultsOf = (view) => view.rolls.flatMap(({ results }) => results);

describe("what was not applied", () => {
  const skip = (system, skipped) => ({ ...system, target: { ...system.target, skipped } });

  it("is said in place of what the roll would have done, and the dice stay", () => {
    const hit = strikeCard({ defense: 1 });
    const system = { ...hit, targets: [{ ...hit.targets[0], skipped: "gone" }] };
    for (const isGM of [true, false]) {
      const view = show("strike", system, { isGM });
      expect(resultsOf(view)).toEqual(["Drone is no longer there: nothing was applied."]);
      expect(view.rolls[0].dice).toHaveLength(4);
    }
    const completed = ["Drone was completed in the meantime: nothing was applied."];
    expect(resultsOf(show("achievement", skip(achievementCard(1, [6]), "completed")))).toEqual(completed);
  });

  it("of a maneuver may be the part of its target or of its owner", () => {
    const system = maneuverCard({ style: "methodical" });
    expect(resultsOf(show("maneuver", skip(system, "completed")))).toEqual([
      ...["Strike dice: +1", "Charge dice: +1", "Drone was completed in the meantime: nothing was applied."],
    ]);
    expect(resultsOf(show("maneuver", { ...system, skipped: "gone" }))).toEqual([
      ...["The unit that rolled is no longer there: it gained nothing.", "Drone: +1 progress"],
    ]);
    const defensive = maneuverCard({ style: "defensive" });
    expect(resultsOf(show("maneuver", { ...defensive, skipped: "gone" }))).toHaveLength(1);
  });
});

describe("a strike", () => {
  it("does not tell a player how many wounds, while the defense is secret", () => {
    const system = strikeCard({ scale: 2, defense: 3 });
    expect(resultsOf(show("strike", system))).toEqual(["Obliterating hit! Drone takes several wounds."]);
    expect(resultsOf(show("strike", system, { isGM: true }))).toEqual(["Obliterating hit! Drone takes 2 wounds."]);
    expect(resultsOf(show("strike", { ...system, ...strikeCard({ scale: 2, defense: 3, secret: false }) }))).toEqual([
      "Obliterating hit! Drone takes 2 wounds.",
    ]);
  });

  it("shows a player the same whatever the defense, when the kind of outcome is the same", () => {
    const seen = (options) => JSON.stringify(show("strike", strikeCard(options)));
    expect(seen({ defense: 4 })).toBe(seen({ defense: 9 }));
    expect(seen({ defense: 1, scale: 2 })).toBe(seen({ defense: 3, scale: 2 }));
  });

  it.each([
    [{ defense: 3 }, "Critical hit! Drone takes a wound."],
    [{ defense: 4, faces: [6, 6, 1, 1] }, "Drone gains 2 threat."],
    [{ defense: 4, faces: [1, 1, 1, 1] }, "The strike misses Drone."],
    [{ abilityDice: 1, bonusDice: 3, faces: [1, 6, 1, 1] }, "Drone withstands the strike."],
  ])("%j", (options, result) => {
    expect(resultsOf(show("strike", strikeCard(options)))).toEqual([result]);
  });

  it("shows every die rolled, and counts those that were not", () => {
    const system = strikeCard({ strikeDice: 3, threatDice: 2, resistance: 1, guardDice: 4, faces: [6, 6, 1, 1] });
    expect(show("strike", system).rolls[0].dice).toEqual([
      { kind: "ability", face: "6", result: "success", label: "Ability die: success" },
      { kind: "ability", face: "6", result: "success", label: "Ability die: success" },
      { kind: "ability", face: "1", result: "none", label: "Ability die: nothing" },
      { kind: "ability", face: "1", result: "none", label: "Ability die: nothing" },
      { kind: "strike", face: "×3", result: "voided", label: "Strike die ×3: not rolled, guard dice" },
      { kind: "threat", face: "×1", result: "voided", label: "Threat die: not rolled, guard dice" },
      { kind: "threat", face: "×1", result: "voided", label: "Threat die: not rolled, resisted" },
    ]);
  });
});

it("shows few elements however many dice were not rolled", () => {
  const everything = { strikeDice: 5, focusDice: 2, threatDice: 9, bonusDice: 9, empowered: 9 };
  const system = strikeCard({
    ...everything,
    edgeDice: 999_999,
    resistance: 20,
    guardDice: 1_000_013,
    faces: [6, 6, 1, 1],
  });
  expect(show("strike", system).rolls[0].dice.length).toBeLessThan(20);
});

describe("any card", () => {
  it("keeps its name and picture when the item is gone, and passes the item's texts on as they were written", () => {
    expect(show("strike", strikeCard({}))).toMatchObject({ name: "Laser", img: "laser.webp", texts: [] });
    const texts = { description: "<b>x</b>", effect: "", additionalEffect: "y" };
    expect(show("strike", strikeCard({}), { texts }).texts).toEqual(["<b>x</b>", "y"]);
  });

  it("says that it waits or was cancelled, not that it was committed", () => {
    const stateOf = (state) => show("strike", { ...strikeCard({}), state }).state;
    expect([stateOf("pending"), stateOf("cancelled")].every(Boolean)).toBe(true);
    expect(stateOf("committed")).toBe("");
    // Without a roll only a boost waits, and it is paid already.
    const boost = { ...card, actionType: "boost", targets: [], state: "pending" };
    expect(show("action", boost)).toMatchObject({ state: expect.stringMatching(/^Armed/), stateId: "pending" });
  });
});

/** Every branch of every card. */
const cards = [
  ...[4, 9].flatMap((defense) => [strikeCard({ defense }), strikeCard({ defense, scale: 2 })]),
  ...[1, 1 / 2].map((scale) => strikeCard({ defense: 9, scale })),
  strikeCard({ faces: [1, 1, 1, 1] }),
  strikeCard({ secret: false, scale: 4, defense: 2 }),
  { ...strikeCard({}), state: "cancelled", rerolls: 2, boost: { name: "Overload" } },
  strikeCard({ abilityDice: 0, bonusDice: 1, faces: [6] }),
].map((system) => ["strike", system]);
cards.push(
  ...[1, 2, 3, 4, 5, 6]
    .flatMap((face) => ["failure", "partial", "success", "critical"].map((o) => [face, o]))
    .map(([face, outcome], i) => [
      "skill",
      { ...card, name: i ? "Pilot" : "", faces: [face], difficulty: 3 + ((i >> 2) % 4), help: i % 2 === 0, outcome },
    ]),
  ...MANEUVER_STYLES.map((style) => ["maneuver", maneuverCard({ style })]),
  ["luck", { state: "committed", face: 3, outcome: "negative" }],
  ["luck", { state: "committed", face: 4, outcome: "positive" }],
  ["maneuver", maneuverCard({ style: "methodical", hampering: true })],
  ["maneuver", maneuverCard({ faces: [1] })],
  ["maneuver", maneuverCard({ dazed: 1 })],
  ["achievement", achievementCard(1, [6])],
  ...["gone", "completed", "fallen"].map((skipped) => {
    const system = achievementCard(1, [6]);
    return ["achievement", { ...system, target: { ...system.target, skipped } }];
  }),
  ["maneuver", { ...maneuverCard(), skipped: "gone" }],
  ["achievement", achievementCard(5, [6])],
  ["achievement", achievementCard(5, [1])],
  ["achievement", achievementCard(5, [6], true)],
  ["achievement", achievementCard(5, [1], true)],
  ...ACTION_TYPES.map((actionType) => ["action", { ...card, actionType, targets: [target] }]),
  [
    "condition",
    {
      state: "committed",
      conditions: CONDITIONS.flatMap(({ id }) => [
        { id, face: null, ended: false, threatGain: 1 },
        { id, face: 6, ended: true, threatGain: 0 },
      ]),
    },
  ],
);

describe("what else a card tells", () => {
  it("a damage type that was chosen, for the target it was chosen for", () => {
    const facts = (damage) => show("strike", strikeCard({ damage })).rolls[0].facts.slice(1);
    expect([facts("ice"), facts(""), facts(undefined)]).toEqual([
      ["Damage type chosen: ice"],
      ["Damage type chosen: none"],
      [],
    ]);
  });

  it("the outcome of luck, in words and not by the die alone", () => {
    const { kind, name, rolls } = show("luck", { state: "committed", face: 4, outcome: "positive" });
    expect({ kind, name }).toEqual({ kind: "Luck roll", name: "" });
    const label = "Luck die: positive";
    expect(rolls).toEqual([{ dice: [{ kind: "luck", face: "4", result: "positive", label }], results: ["Positive"] }]);
  });

  it("the name each reader may know, wherever a card names a being", () => {
    const hidden = { ...target, name: "" };
    const strike = strikeCard({});
    const power = { ...card, actionType: "power", targets: [hidden] };
    const views = [
      show("strike", { ...strike, targets: strike.targets.map((one) => ({ ...one, name: "" })) }),
      show("maneuver", { ...maneuverCard({ style: "cunning" }), target: { ...hidden, hampering: false } }),
      show("achievement", { ...achievementCard(1, [6]), target: { ...achievementCard(1, [6]).target, name: "" } }),
      show("action", power),
    ];
    expect([views[0].rolls[0].target, views[2].rolls[0].target, views[3].targets[0]]).toEqual(Array(3).fill("Unknown"));
    for (const view of views.slice(0, 3)) expect(resultsOf(view).at(-1)).toContain("Unknown");
  });
});

describe("what scripts add to a card", () => {
  const given = { dice: [2], strikeDice: [0] };
  const aimed = [target, { unit: "Scene.a.Token.c", name: "" }];
  // Like `localize` of Foundry: what is no key is left as it is.
  const tolerant = (key, values) => (key.startsWith("ANIMAPRIME.") ? sayIn("en")(key, values) : key);
  const showNotes = (type, system) => cardContext(type, system, null, { say: tolerant, isGM: false, nameOf });

  it("a card that was opened tells whom it is aimed at and what is awaited, and no roll", () => {
    for (const type of ["strike", "achievement", "maneuver"]) {
      const system = { ...card, state: "choosing", charge: 2, given, aimed, notes: [], scriptDice: [], targets: [] };
      const view = showNotes(type, { ...system, target: null, outcomes: [] });
      expect(view).toMatchObject({ rolls: [], targets: ["Drone", "Unknown"], stateId: "choosing" });
      expect(view.state).toContain("2");
    }
  });

  it("notes and dice in a part of their own below the roll, each note with the being it is about", () => {
    const notes = [
      { text: "Mind {the} <b>gap</b>", target: null },
      { text: "Down it goes", target: 0 },
    ];
    const scriptDice = [
      { sides: 8, faces: [7, 1] },
      { sides: 6, faces: [2] },
    ];
    const strike = { ...strikeCard({ defense: 1 }), notes, scriptDice, aimed: [] };
    const view = showNotes("strike", strike);
    expect(view.rolls).toHaveLength(2);
    expect(view.rolls[1].results).toEqual(["Mind {the} <b>gap</b>", "Drone: Down it goes"]);
    expect(view.rolls[1].dice.map(({ face, kind }) => [kind, face])).toEqual([
      ["script", "7"],
      ["script", "1"],
      ["script", "2"],
    ]);
    // Before the roll they are about those the card is aimed at.
    const opened = { ...card, state: "choosing", charge: 0, given, aimed, notes, scriptDice: [], targets: [] };
    expect(showNotes("strike", opened).rolls[0].results[1]).toBe("Drone: Down it goes");
  });

  it("nothing on a card without them", () => {
    const strike = strikeCard({ defense: 1 });
    expect(show("strike", { ...strike, notes: [], scriptDice: [], aimed: [] })).toEqual(show("strike", strike));
  });

  it("has a word for a die of a script in both languages", () => {
    for (const language of Object.keys(languages))
      expect(sayIn(language)("ANIMAPRIME.Card.ScriptDie", { sides: 8, face: 7 })).toMatch(/8.*7|7.*8/);
  });
});

describe("the buttons of a card that waits", () => {
  it("is one for the choice while a card is open, for whoever owns the unit", () => {
    const owner = { type: "adversity", reroll: 0 };
    const actions = (isOwner, isGM) => cardActions({ state: "choosing", owner, isOwner, isGM });
    expect([actions(true, false), actions(true, true), actions(false, false)]).toEqual([["choose"], ["choose"], []]);
  });

  it("is one to end it, for a GM alone, once its unit or its item is gone", () => {
    const owner = { type: "character", reroll: 1 };
    const gone = [
      { owner: null, isOwner: false },
      { owner, isOwner: true, hasItem: false },
    ];
    for (const card of gone) {
      expect(cardActions({ ...card, state: "choosing", isGM: true })).toEqual(["end"]);
      expect(cardActions({ ...card, state: "pending", isGM: true })).toContain("commit");
    }
    expect(cardActions({ ...gone[0], state: "choosing", isGM: false })).toEqual([]);
  });

  const owner = { type: "character", reroll: 1 };
  const waiting = { state: "pending", owner, isOwner: true, isGM: false };

  it("are for its owner, who may roll again while rerolls are left", () => {
    expect(cardActions(waiting)).toEqual(["reroll", "commit"]);
    expect(cardActions({ ...waiting, owner: { ...owner, reroll: 0 } })).toEqual(["commit"]);
    expect(cardActions({ ...waiting, isOwner: false })).toEqual([]);
  });

  it("is one to take an armed boost back, for its owner, or for the GM when the unit is gone", () => {
    const armed = { ...waiting, type: "action" };
    expect(cardActions(armed)).toEqual(["retract"]);
    expect(cardActions({ ...armed, isOwner: false })).toEqual([]);
    expect(cardActions({ ...armed, owner: null, isOwner: false })).toEqual([]);
    expect(cardActions({ ...armed, owner: null, isOwner: false, isGM: true })).toEqual(["retract"]);
    for (const state of ["committed", "cancelled"]) expect(cardActions({ ...armed, state })).toEqual([]);
  });

  it("are for the GM alone when the unit is gone", () => {
    expect(cardActions({ ...waiting, owner: null, isOwner: false })).toEqual([]);
    expect(cardActions({ ...waiting, owner: null, isOwner: false, isGM: true })).toEqual(["commit"]);
  });

  it("are gone once it no longer waits", () => {
    for (const state of ["committed", "cancelled"]) expect(cardActions({ ...waiting, state })).toEqual([]);
  });
});

describe.each(["en", "pt-BR"])("in %s", (language) => {
  it("has a name for every button", () => {
    const reader = { say: sayIn(language), isGM: false, nameOf };
    const { actions } = cardContext("maneuver", maneuverCard({}), null, reader, [
      "choose",
      "retract",
      "reroll",
      "commit",
    ]);
    expect(actions.map(({ id }) => id)).toEqual(["choose", "retract", "reroll", "commit"]);
    expect(actions.every(({ label }) => label && !label.startsWith("ANIMAPRIME."))).toBe(true);
    expect(sayIn(language)("ANIMAPRIME.Card.State.choosing", { charge: 2 })).toMatch(/2/);
  });

  it("has a text for everything each card can say", () => {
    for (const [type, system] of cards) expect(() => show(type, system, { language, isGM: true })).not.toThrow();
    for (const [type, system] of cards) expect(() => show(type, system, { language })).not.toThrow();
  });

  it("has a name for every die and a word for everything that keeps one from counting", () => {
    const say = sayIn(language);
    const keys = [
      ...[...DIE_KINDS, ...MANEUVER_DICE].map((kind) => `Die.${kind}`),
      ...[...VOID_REASONS, "dazed", "defensive"].map((reason) => `VoidedBy.${reason}`),
    ];
    for (const key of keys) expect(say(`ANIMAPRIME.Card.${key}`)).toBeTruthy();
  });
});
