import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cardActions, cardContext } from "../../src/apps/chat-card-context.mjs";
import { ACTION_TYPES, DEFAULT_ITEM_ICONS } from "../../src/config/constants.mjs";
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
const resultsOf = (view) => view.sections.map(({ result }) => result?.text);
const factsOf = (view) => view.sections[0].facts;

it("shows the pictures of the trait and luck rolls, also on cards that were made before there were any", () => {
  const check = { ...card, name: "Stealth", faces: [6], difficulty: 3, outcome: "success" };
  const picture = (type, system) => show(type, system).img?.split("/").at(-1);
  expect(["mine.webp", DEFAULT_ITEM_ICONS.skill, null].map((img) => picture("skill", { ...check, img }))).toEqual([
    "mine.webp",
    "trait.webp",
    "trait.webp",
  ]);
  expect(picture("luck", { state: "committed", face: 6, outcome: "positive" })).toBe("luck.webp");
  for (const name of ["trait", "luck"])
    expect(existsSync(new URL(`../../assets/rolls/${name}.webp`, import.meta.url))).toBe(true);
});

describe("what was not applied", () => {
  const skip = (system, skipped) => ({ ...system, target: { ...system.target, skipped } });

  it("is said in place of what the roll would have done, and the dice stay", () => {
    const hit = strikeCard({ defense: 1 });
    const system = { ...hit, targets: [{ ...hit.targets[0], skipped: "gone" }] };
    for (const isGM of [true, false]) {
      const [{ dice, result }] = show("strike", system, { isGM }).sections;
      expect(result).toEqual({ tone: "cancelled", text: "Drone is no longer there: nothing was applied." });
      expect(dice).toHaveLength(4);
    }
    const completed = ["Drone was completed in the meantime: nothing was applied."];
    expect(resultsOf(show("achievement", skip(achievementCard(1, [6]), "completed")))).toEqual(completed);
  });

  it("of a maneuver may be the part of its target or of its owner", () => {
    const system = maneuverCard({ style: "methodical" });
    const view = show("maneuver", skip(system, "completed"));
    expect(resultsOf(view)).toEqual(["+1 strike die · +1 charge die"]);
    expect(factsOf(view)).toEqual(["Drone was completed in the meantime: nothing was applied."]);
    const ownerless = show("maneuver", { ...system, skipped: "gone" });
    expect(resultsOf(ownerless)).toEqual(["The unit that rolled is no longer there: it gained nothing."]);
    expect(factsOf(ownerless)).toEqual(["Drone: +1 progress"]);
    const defensive = show("maneuver", { ...maneuverCard({ style: "defensive" }), skipped: "gone" });
    expect(factsOf(defensive)).toEqual(["Defensive style: 1 strike die given up"]);
  });
});

describe("a strike", () => {
  it("does not tell a player how many wounds, while the defense is secret", () => {
    const system = strikeCard({ scale: 2, defense: 3 });
    expect(resultsOf(show("strike", system))).toEqual(["8 successes · Hit: several wounds"]);
    expect(resultsOf(show("strike", system, { isGM: true }))).toEqual(["8 successes · Hit: 2 wounds"]);
    const open = strikeCard({ scale: 2, defense: 3, secret: false });
    expect(resultsOf(show("strike", open))).toEqual(["8 successes · Hit: 2 wounds"]);
  });

  it("shows a player the same whatever the defense, when the kind of outcome is the same", () => {
    const seen = (options) => JSON.stringify(show("strike", strikeCard(options)));
    expect(seen({ defense: 4 })).toBe(seen({ defense: 9 }));
    expect(seen({ defense: 1, scale: 2 })).toBe(seen({ defense: 3, scale: 2 }));
  });

  it("says by how much power scale changed the result, as the owner wants it (G38)", () => {
    const facts = (scale) => factsOf(show("strike", strikeCard({ scale, defense: 9 })));
    expect(facts(2)).toEqual(["Includes 4 from power scale"]);
    expect(facts(1 / 2)).toEqual(["Lower power scale: 2 successes lost"]);
    expect(facts(1)).toEqual([]);
  });

  it.each([
    [{ defense: 3 }, "success", "4 successes · Hit"],
    [{ defense: 4, faces: [6, 6, 1, 1] }, "partial", "2 successes · +2 threat"],
    [{ defense: 4, faces: [1, 1, 1, 1] }, "failure", "Missed"],
    [{ abilityDice: 1, bonusDice: 3, faces: [1, 6, 1, 1] }, "failure", "1 success · Withstood"],
    // A tie is no hit (rules-spec §4).
    [{ abilityDice: 1, bonusDice: 3, faces: [1, 6, 1, 1], defense: 1 }, "failure", "1 success · Withstood"],
  ])("%j", (options, tone, text) => {
    expect(show("strike", strikeCard(options)).sections[0].result).toEqual({ tone, text });
  });

  it("shows every die rolled, counts those that were not, and says why in words", () => {
    const system = strikeCard({ strikeDice: 3, threatDice: 2, resistance: 1, guardDice: 4, faces: [6, 6, 1, 1] });
    const [{ dice, facts, legend }] = show("strike", system).sections;
    expect(dice.map(({ face, sign, tone, label }) => [face, sign, tone, label])).toEqual([
      ...Array(2).fill(["6", "", "success", "Ability die: success, gives threat"]),
      ...Array(2).fill(["1", "", "plain", "Ability die: nothing"]),
      ["×3", "strike", "unrolled", "Strike die ×3: not rolled, guard dice"],
      ["×1", "threat", "unrolled", "Threat die: not rolled, guard dice"],
      ["×1", "threat", "unrolled", "Threat die: not rolled, resisted"],
    ]);
    expect(facts).toEqual(["Guard: 4 dice not rolled", "Resistance: 1 die not rolled"]);
    expect(legend).toEqual([]);
  });

  it("tells of each success whether it gives threat, unless it hits or was not applied", () => {
    const options = { abilityDice: 1, threatDice: 2, faces: [4, 3, 1], secret: false };
    const diceOf = (system) => show("strike", system).sections[0].dice.map(({ tone, threat }) => [tone, threat]);
    const held = strikeCard(options);
    expect(diceOf(held)).toEqual([
      ["success", "some"],
      ["success", "none"],
      ["plain", ""],
    ]);
    expect(show("strike", held, { language: "pt-BR" }).sections[0].dice.map(({ label }) => label)).toEqual([
      "Dado de habilidade: sucesso, gera ameaça",
      "Dado de ameaça: sucesso, não gera ameaça",
      "Dado de ameaça: nada",
    ]);
    const plain = [
      ["success", ""],
      ["success", ""],
      ["plain", ""],
    ];
    expect(diceOf(strikeCard({ ...options, defense: 1 }))).toEqual(plain);
    expect(diceOf({ ...held, targets: [{ ...held.targets[0], skipped: "gone" }] })).toEqual(plain);
    expect(diceOf({ ...held, state: "cancelled" })).toEqual(Array(3).fill(["plain", ""]));
  });

  it("has a section for each target, and from the fourth on only name and result until it is opened", () => {
    for (const count of [1, 3, 5]) {
      const one = strikeCard({});
      const targets = Array.from({ length: count }, (_, i) => ({ ...one.targets[0], name: `Drone ${i + 1}` }));
      const { sections } = show("strike", { ...one, targets, outcomes: targets.map(readStrike) });
      expect(sections.map(({ title }) => title)).toEqual(targets.map(({ name }) => name));
      expect(sections.map(({ isFolded }) => isFolded)).toEqual([false, false, false, true, true].slice(0, count));
    }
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
  expect(show("strike", system).sections[0].dice.length).toBeLessThan(20);
});

describe("any card", () => {
  it("keeps its name and picture when the item is gone, and passes the item's texts on as they were written", () => {
    expect(show("strike", strikeCard({}))).toMatchObject({
      name: "Laser",
      img: "laser.webp",
      texts: [],
      textsLabel: "",
    });
    const texts = { description: "<b>x</b>", effect: "", additionalEffect: "y" };
    // Beside a roll they are only looked up; without one they are what the card is about.
    expect(show("strike", strikeCard({}), { texts })).toMatchObject({
      texts: ["<b>x</b>", "y"],
      textsLabel: "Text of the card",
    });
    expect(show("action", { ...card, actionType: "power", targets: [] }, { texts }).textsLabel).toBe("");
  });

  it("says that it waits, and nothing once it is committed", () => {
    const waitingOf = (state) => show("strike", { ...strikeCard({}), state }).waiting;
    expect(waitingOf("pending").text).toBeTruthy();
    expect(waitingOf("committed")).toBeNull();
  });

  it("that was cancelled says so instead of what would have come of it", () => {
    const view = show("strike", { ...strikeCard({ defense: 1 }), state: "cancelled" });
    expect(resultsOf(view)).toEqual([undefined, "Cancelled"]);
    expect([view.isCancelled, view.waiting]).toEqual([true, null]);
    // No ring for a success that never counted.
    expect(view.sections[0].dice.every(({ tone }) => tone === "plain")).toBe(true);
  });

  it("draws the rest when its record does not add up", () => {
    const outcomes = {
      map: () => {
        throw new Error("5 faces for 4 dice");
      },
    };
    const view = show("strike", { ...strikeCard({}), outcomes, notes: [], scriptDice: [] });
    expect(view.problem.message).toBe("5 faces for 4 dice");
    expect([view.name, view.sections.length, Boolean(view.waiting)]).toEqual(["Laser", 1, true]);
    expect(show("strike", strikeCard({})).problem).toBeNull();
  });

  it("of an armed boost says so, which is paid and waits for no roll, and has a button that is no step forward", () => {
    const boost = { ...card, actionType: "boost", targets: [], state: "pending" };
    const reader = { say: sayIn("en"), isGM: false, nameOf };
    const { waiting } = cardContext("action", boost, null, reader, { actions: ["retract"] });
    expect(waiting.text).toMatch(/^Armed/);
    expect(waiting.actions).toMatchObject([{ action: "card.retract", isMain: false }]);
    // Others read it too.
    expect(show("action", boost).waiting).toMatchObject({ text: waiting.text, actions: [] });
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
    const facts = (damage) => factsOf(show("strike", strikeCard({ damage })));
    expect([facts("ice"), facts(""), facts(undefined)]).toEqual([["Damage type: ice"], ["No damage type"], []]);
  });

  it("the outcome of luck, in words and not by the die alone, and never in blue (G3)", () => {
    const { kind, name, sections } = show("luck", { state: "committed", face: 6, outcome: "positive" });
    expect({ kind, name }).toEqual({ kind: "", name: "Luck roll" });
    expect(sections[0].result).toEqual({ tone: "success", text: "Positive" });
    expect(sections[0].dice[0]).toMatchObject({ face: "6", tone: "success", label: "Luck die: positive" });
  });

  it("the difficulty of a check beside its label, and blue sixes there only", () => {
    const system = { ...card, name: "", faces: [6, 4, 1], difficulty: 4, help: true, outcome: "success" };
    const view = show("skill", system);
    expect([view.name, view.note, factsOf(view)]).toEqual(["Untrained", "hard (4+)", ["With help: 1 more die"]]);
    expect(view.sections[0].dice.map(({ tone }) => tone)).toEqual(["six", "success", "plain"]);
    expect(view.sections[0].result).toEqual({ tone: "success", text: "2 successes · Success" });
  });

  it("what the dice of a maneuver give, by sign and in words", () => {
    const [{ dice, legend }] = show("maneuver", maneuverCard({ style: "aggressive" })).sections;
    expect(dice.map(({ gain }) => gain)).toEqual(["", "strike", "charge"]);
    expect(legend).toEqual([
      { sign: "strike", text: "gives a strike die" },
      { sign: "charge", text: "gives a charge die" },
    ]);
  });

  it("each condition as a chip, with its die and what came of it", () => {
    const conditions = [
      { id: "burning", face: 6, ended: true, threatGain: 0 },
      { id: "doomed", face: null, ended: false, threatGain: 2 },
    ];
    const { sections } = show("condition", { state: "committed", conditions });
    expect(sections.map(({ chip, dice, result }) => [chip.name, chip.value, dice.length, result.text])).toEqual([
      ["Burning", "", 1, "It ends"],
      ["Doomed", "", 0, "+2 threat"],
    ]);
    expect(sections[0].chip.icon).toMatch(/icons\/candlebright\.svg$/);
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
    expect([views[0].sections[0].title, views[2].sections[0].title]).toEqual(["Unknown", "Unknown"]);
    expect([factsOf(views[1]).at(-1), views[3].aimed]).toEqual(["Unknown: +1 threat", "Target: Unknown"]);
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
      expect(view).toMatchObject({ sections: [], aimed: "Targets: Drone, Unknown", state: "choosing" });
      expect(view.waiting.text).toContain("2");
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
    expect(view.sections).toHaveLength(2);
    expect(view.sections[1].notes).toEqual(["Mind {the} <b>gap</b>", "Drone: Down it goes"]);
    expect(view.sections[1].dice.map(({ face, kind }) => [kind, face])).toEqual([
      ["script", "7"],
      ["script", "1"],
      ["script", "2"],
    ]);
    expect(view.sections[1].legend.map(({ text }) => text)).toEqual(["2d8", "1d6"]);
    // Before the roll they are about those the card is aimed at.
    const opened = { ...card, state: "choosing", charge: 0, given, aimed, notes, scriptDice: [], targets: [] };
    expect(showNotes("strike", opened).sections[0].notes[1]).toBe("Drone: Down it goes");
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

it("leaves room for a button on a card that does not wait, as to take back a boost", () => {
  const reader = { say: sayIn("en"), isGM: false, nameOf };
  const { waiting } = cardContext("strike", { ...strikeCard({}), state: "committed" }, null, reader, {
    actions: ["commit"],
  });
  expect(waiting).toMatchObject({ text: "", actions: [{ action: "card.commit" }] });
});

it("says of a card that fired by itself what set it off, and nothing of one that somebody used", () => {
  const reaction = { ...card, state: "committed", actionType: "reaction", targets: [target] };
  const { Card, Fires } = languages.en.ANIMAPRIME;
  expect(Object.keys(Card.Fired)).toEqual(Object.keys(Fires));
  for (const fired of Object.keys(Fires))
    expect(show("action", { ...reaction, fired }).details).toEqual([Card.Fired[fired]]);
  expect(show("action", reaction).details).toEqual([]);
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
    for (const card of gone) expect(cardActions({ ...card, state: "choosing", isGM: false })).toEqual([]);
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
    const may = { actions: ["choose", "retract", "reroll", "commit"], rerollsLeft: 2 };
    const { actions } = cardContext("maneuver", maneuverCard({}), null, reader, may).waiting;
    expect(actions.map(({ action, isMain }) => [action, isMain])).toEqual([
      ["card.choose", true],
      ["card.retract", false],
      ["card.reroll", false],
      ["card.commit", true],
    ]);
    expect(actions[2].label).toContain("2");
    expect(actions.every(({ label }) => label && !label.startsWith("ANIMAPRIME."))).toBe(true);
    expect(sayIn(language)("ANIMAPRIME.Card.State.choosing", { charge: 2 })).toMatch(/2/);
  });

  it("has a text for everything each card can say", () => {
    for (const [type, system] of cards)
      for (const isGM of [true, false]) expect(show(type, system, { language, isGM }).problem).toBeNull();
  });

  it("has a name for every die and a word for everything that keeps one from counting", () => {
    const say = sayIn(language);
    const keys = [
      ...[...DIE_KINDS, ...MANEUVER_DICE].map((kind) => `Die.${kind}`),
      ...[...VOID_REASONS, "dazed", "defensive"].flatMap((reason) => [
        `VoidedBy.${reason}`,
        `Lost.${reason}.one`,
        `Lost.${reason}.other`,
      ]),
    ];
    for (const key of keys) expect(say(`ANIMAPRIME.Card.${key}`, { count: 2 })).toBeTruthy();
  });
});
