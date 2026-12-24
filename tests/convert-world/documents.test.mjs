import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { PASSIONS } from "../../src/config/constants.mjs";
import { convertDocument, passionsByName } from "../../tools/convert-world/documents.mjs";
import { fit, loadModels } from "../../tools/convert-world/models.mjs";
import { Notes } from "../../tools/convert-world/notes.mjs";
import { makeReferences } from "../../tools/convert-world/references.mjs";
import { validateScript } from "../../src/scripting/validate.mjs";
import { ACTORS, CARDS, DOCUMENTS, MESSAGES, SCENE, card, id } from "./fixture.mjs";

const references = makeReferences({
  systemId: "animaprime-reboot",
  assets: ["icons/shield-echoes.svg", "dice/d6-forbidden.svg"],
  oldWorld: "old-world",
  newWorld: "new-world",
});
const languages = ["en", "pt-BR"].map((language) =>
  JSON.parse(readFileSync(new URL(`../../lang/${language}.json`, import.meta.url), "utf8")),
);
const passions = passionsByName(languages);
const basicCards = [
  {
    _id: "dxIZ0ggAkWeYkKNA",
    pack: "basic-actions",
    name: "Basic Maneuver",
    type: "maneuver",
    system: { basicManeuver: true },
  },
];

let models;
beforeAll(async () => {
  models = await loadModels();
});

function convert(collection, doc, parents = []) {
  const notes = new Notes();
  const findActor = (one) => ACTORS.find(({ _id }) => _id === one);
  const context = { models, references, notes, basicCards, passions, findActor };
  const result = convertDocument(collection, doc, parents, context);
  return { result, notes };
}
const cardNamed = (name) => CARDS.find((one) => one.name === name);
const cardOf = (name) => convert("items", cardNamed(name));

describe("folders", () => {
  it.each([
    ["#4d001799", "#4d0017"],
    ["#00054d66", "#00054d"],
    ["#292929", "#292929"],
    ["", null],
    ["red", null],
    [null, null],
  ])("turns the colour %j into %j, for Foundry 14 loads no page with another in a compendium", (color, now) => {
    const folder = { _id: id("folder"), name: "Past", type: "Actor", color };
    expect(convert("folders", folder).result).toEqual({ ...folder, color: now });
    expect(
      convert("adventures", { _id: id("adventure"), name: "All", folders: [folder] }).result.folders[0].color,
    ).toBe(now);
  });
});

describe("cards", () => {
  it("turns text into numbers and choices without a word when it says the same", () => {
    const { result, notes } = cardOf("Whirl");
    expect(result.system).toMatchObject({ targets: 99, range: "long", sdl: 3, cost: 0, description: "" });
    expect(notes.counts).toEqual({});
  });

  it("tells of each value that says something else now", () => {
    const { result, notes } = cardOf("Volley");
    expect(result.system).toMatchObject({ targets: 99, range: "short", sdl: 0, cost: 2 });
    const where = ["Volley"];
    expect(notes.of("readAs")).toEqual([
      { where, field: "cost", was: "2 dice", is: 2 },
      { where, field: "targets", was: "3 targets", is: 99 },
      { where, field: "range", was: "melee", is: "short" },
      { where, field: "sdl", was: "3 dice", is: 0 },
    ]);
  });

  it.each([
    [{ targets: "0" }, "targets", "0", 1],
    [{ targets: 0 }, "targets", 0, 1],
    [{ range: "1-2" }, "range", "1-2", "long"],
    [{ cost: -1 }, "cost", -1, 0],
    [{ cost: 1.6 }, "cost", 1.6, 2],
  ])("tells of %j", (system, field, was, is) => {
    const { result, notes } = convert("items", card("Odd", "strike", system));
    expect(result.system[field]).toBe(is);
    expect(notes.of("readAs")).toEqual([{ where: ["Odd"], field, was, is }]);
  });

  it("reads the gain table, and marks the basic maneuver, which alone has styles", () => {
    const { result, notes } = cardOf("Basic Maneuver");
    expect(result.system).toMatchObject({ basicManeuver: true, cost: 0, gain: { r1: 0, r2: 0, r3: 1, r6: 2 } });
    expect(notes.counts).toEqual({ basicManeuvers: 1 });
  });

  it("knows a renamed basic maneuver by where it came from, and tells of one it does not know", () => {
    const origin = "Compendium.animaprime.basic-actions.dxIZ0ggAkWeYkKNA";
    const known = { ...cardNamed("Our Maneuver"), flags: { core: { sourceId: origin } } };
    expect(convert("items", known).result.system.basicManeuver).toBe(true);
    const { result, notes } = cardOf("Our Maneuver");
    expect(result.system.basicManeuver).toBeFalsy();
    expect(notes.of("otherBasicManeuver")).toEqual([{ where: ["Our Maneuver"] }]);
  });

  it("does not mark a maneuver that is not basic", () => {
    const own = card("Basic Maneuver", "maneuver", { basic: false });
    expect(convert("items", own).result.system.basicManeuver).toBeUndefined();
  });

  it("reads which actions a boost helps, and never lifts a restriction in silence", () => {
    const plain = cardOf("Plain Boost");
    expect(plain.result.system).toMatchObject({ actionTypes: ["strike", "achievement"], effect: "" });
    expect(plain.notes.counts).toEqual({ leftovers: 1 });

    const capital = cardOf("Capital Boost");
    expect(capital.result.system.actionTypes).toEqual(["strike"]);
    expect(capital.notes.of("boostedActions")).toEqual([{ where: ["Capital Boost"], was: "Strike", is: ["strike"] }]);

    const wordy = cardOf("Wordy Boost");
    expect(wordy.result.system.actionTypes).toEqual([]);
    expect(wordy.notes.of("boostsAnything")).toMatchObject([{ was: "anything you like" }]);

    const half = convert("items", card("Half", "boost", { actionTypes: "Strike, achievement" }));
    expect(half.result.system.actionTypes).toEqual(["strike", "achievement"]);
    expect(half.notes.counts).toEqual({ boostedActions: 1 });

    const empty = convert("items", card("Any", "boost", { actionTypes: "" }));
    expect(empty.result.system.actionTypes).toEqual([]);
    expect(empty.notes.counts).toEqual({});
  });

  it("keeps the text of the misspelt field, and tells when there are two texts", () => {
    const one = cardOf("Misspelt");
    expect(one.result.system.additionalEffect).toBe("Pushes the target.");
    expect(one.notes.counts).toEqual({});
    const two = cardOf("Twice");
    expect(two.result.system.additionalEffect).toBe("New words.");
    expect(two.notes.of("lostField")).toEqual([{ where: ["Twice"], field: "aditionalEffect", was: "Old words." }]);
  });

  it("tells of a field the new system does not have", () => {
    const { result, notes } = cardOf("Lucky");
    expect(result.system).not.toHaveProperty("luck");
    expect(notes.of("lostField")).toEqual([{ where: ["Lucky"], field: "luck", was: 7 }]);
  });

  it("translates a script into blocks, without the half that never ran", () => {
    const { result, notes } = cardOf("Drain");
    expect(result.system.script).toMatchObject({ before: [], after: [{ type: "changePool", change: "remove" }] });
    expect(validateScript(result.system.script, { actionType: "extra" })).toEqual([]);
    expect(result.system.scriptAfterResolve).toBe("targets[0].strikeDice -= 1;");
    expect(notes.of("scriptNeverRan")).toEqual([
      { where: ["Drain"], slot: "before", text: "targets[0].strikeDice -= 1;" },
    ]);
  });

  it("leaves blocks alone that a card has already, whatever its old text says", () => {
    const script = { version: 1, requirements: [], before: [], after: [] };
    const old = cardNamed("Drain");
    const { result, notes } = convert("items", { ...old, system: { ...old.system, script } });
    expect(result.system.script).toEqual(script);
    expect(notes.counts).not.toHaveProperty("scripts");
  });

  it("lists a script it does not understand, and keeps its text", () => {
    const { result, notes } = cardOf("Clever");
    expect(result.system).not.toHaveProperty("script");
    expect(result.system.scriptAfterResolve).toContain("Math.random");
    expect(notes.of("scriptNotRead")).toMatchObject([{ where: ["Clever"], slot: "after" }]);
  });

  it("leaves a card of an unknown type alone", () => {
    const strange = card("Strange", "module.thing", { a: "1" });
    const { result, notes } = convert("items", strange);
    expect(result).toEqual(strange);
    expect(notes.of("unknownType")).toEqual([{ where: ["Strange"], type: "module.thing" }]);
  });
});

describe("actors", () => {
  const actorNamed = (name) => ({ ...ACTORS.find((one) => one.name === name), items: [], effects: [] });

  it("keeps the maximum of focus the old sheet showed, and tells of the other", () => {
    const { result, notes } = convert("actors", actorNamed("Hero"));
    expect(result.system).toMatchObject({ actionDiceMax: 2, health: { value: 1, max: 2 }, race: "Fox", exp: 3 });
    expect(result.system).not.toHaveProperty("dice");
    expect(result.flags).toEqual({ core: {} });
    expect(notes.of("focusMaximum")).toEqual([{ where: ["Hero"], was: "3", is: 2 }]);
    expect(notes.counts).toMatchObject({ focusMaximum: 1, sheetChoices: 1, leftovers: 1, worldFile: 2 });
    expect(notes.counts).not.toHaveProperty("lostField");
  });

  it("says nothing when both maximums are the same", () => {
    const hero = actorNamed("Hero");
    const same = { ...hero, system: { ...hero.system, dice: { actionDiceMax: 2 } } };
    expect(convert("actors", same).notes.counts).not.toHaveProperty("focusMaximum");
  });

  const character = (system) => {
    const { result, notes } = convert("actors", { ...actorNamed("Hero"), system });
    return { system: result.system, notes };
  };

  it("knows every passion by its id and its name in both languages, and says nothing", () => {
    for (const id of PASSIONS)
      for (const name of [id, ...languages.map((texts) => texts.ANIMAPRIME.Passion[id].Name)]) {
        const { system, notes } = character({ passion: name });
        expect(system.passion, name).toBe(id);
        expect(notes.counts, name).toEqual({ worldFile: 2, sheetChoices: 1, ...(name !== id && { passions: 1 }) });
      }
  });

  it.each([
    ["COMPAIXAO", "compassion"],
    [" sede  de sangue ", "bloodlust"],
    ["Self loathing", "self-loathing"],
  ])("knows the passion %o, whatever its capitals, accents and spaces", (passion, id) => {
    const { system, notes } = character({ passion });
    expect(system.passion).toBe(id);
    expect(notes.counts).not.toHaveProperty("otherPassion");
  });

  it("keeps a passion that is none of the list, and tells of it", () => {
    const { system, notes } = character({ passion: "Glory and gold" });
    expect(system.passion).toBe("Glory and gold");
    expect(notes.of("otherPassion")).toEqual([{ where: ["Hero"], was: "Glory and gold" }]);
    expect(notes.counts).not.toHaveProperty("passions");
  });

  it("keeps a background of more than two words, and tells of it", () => {
    const { system, notes } = character({ background: "Knight of  ash" });
    expect(system.background).toBe("Knight of  ash");
    expect(notes.of("longBackground")).toEqual([{ where: ["Hero"], was: "Knight of  ash" }]);
  });

  it.each(["", " ", "-", "Knight", " Ash  knight "])("has nothing to say about the background %o", (background) => {
    expect(character({ background }).notes.counts).not.toHaveProperty("longBackground");
  });

  it.each(["", " ", "-", null])("does not miss a passion where there is none: %o", (passion) => {
    expect(character({ passion }).notes.counts).not.toHaveProperty("otherPassion");
  });

  it("calls a passion of a unit that cannot have one a field without a place", () => {
    const { notes } = convert("actors", {
      ...actorNamed("Rival"),
      system: { passion: "Tea", background: "Heir of nothing" },
    });
    expect(notes.of("lostField")).toHaveLength(2);
    expect(notes.counts).not.toHaveProperty("otherPassion");
    expect(notes.counts).not.toHaveProperty("longBackground");
  });

  it.each([
    ["ally", 1, 1],
    ["ally", 0, 1],
    ["ally", -1, -1],
    ["adversity", -1, -1],
    ["adversity", 0, 0],
    ["adversity", 1, 1],
  ])("makes an NPC of an %s whose token says %i, on the side it is on", (type, disposition, expected) => {
    const { result: doc } = convert("actors", { ...actorNamed("Rival"), type, prototypeToken: { disposition } });
    expect(doc.type).toBe("npc");
    expect(doc.prototypeToken.disposition).toBe(expected);
  });

  it("tells who fights on the other side, now that the token decides", () => {
    expect(convert("actors", actorNamed("Turncoat")).notes.of("sideOfPrototype")).toEqual([
      { where: ["Turncoat"], side: "friendly" },
    ]);
    for (const name of ["Hero", "Rival", "Cart", "Escape"])
      expect(convert("actors", actorNamed(name)).notes.counts, name).not.toHaveProperty("sideOfPrototype");
  });

  it("keeps a goal with its progress", () => {
    const { result, notes } = convert("actors", actorNamed("Escape"));
    expect(result.system).toEqual({ difficulty: 5, progressDice: 2, looming: true, loomingTurns: 3 });
    expect(notes.counts).toMatchObject({ goals: 1, leftovers: 1 });
  });

  it("tells of what the old system had noted down, and drops it", () => {
    const { result, notes } = convert("actors", actorNamed("Rival"));
    expect(result.flags).toEqual({});
    expect(notes.of("flags")).toEqual([{ where: ["Rival"], value: { note: "kept once" } }]);
  });
});

describe("effects", () => {
  const [shield] = ACTORS[0].effects;

  it("takes the +2 defense out of shielded, wherever Foundry keeps it, and nothing else", () => {
    const [, other] = shield.changes;
    const { result, notes } = convert("effects", { ...shield, system: { changes: shield.changes } });
    expect(result.changes).toEqual([other]);
    expect(result.system.changes).toEqual([other]);
    expect(result.icon).toBe("systems/animaprime-reboot/assets/icons/shield-echoes.svg");
    expect(notes.counts).toEqual({ shielded: 1, systemFile: 1 });
  });

  it("does not touch a change of defense by anything else", () => {
    const tough = { ...shield, name: "Tough", statuses: [] };
    expect(convert("effects", tough).result.changes).toHaveLength(2);
  });

  it("makes a condition of what only has its name, as the old system read it", () => {
    const { result, notes } = convert("effects", { ...shield, name: "SHIELDED", statuses: [] });
    expect(result.statuses).toEqual(["shielded"]);
    expect(result.changes).toHaveLength(1);
    expect(notes.of("conditionByName")).toEqual([{ where: ["SHIELDED"] }]);
  });
});

describe("tokens", () => {
  it("reads the passion and background an unlinked token of a character has of its own", () => {
    const [token] = SCENE.tokens;
    const own = (system) => {
      const changed = { ...token, name: "Double", actorId: id("Hero"), delta: { _id: token._id, system } };
      const { result, notes } = convert("scenes", { ...SCENE, tokens: [changed] });
      return { system: result.tokens[0].delta.system, notes };
    };
    expect(own({ passion: "Astúcia" }).system).toEqual({ passion: "cunning" });
    const { system, notes } = own({ passion: "Tea", background: "Heir of nothing" });
    expect(system).toEqual({ passion: "Tea", background: "Heir of nothing" });
    const where = ["Harbour", "Double"];
    expect(notes.of("otherPassion")).toEqual([{ where, was: "Tea" }]);
    expect(notes.of("longBackground")).toEqual([{ where, was: "Heir of nothing" }]);
    expect(own({ threatDice: 1 }).notes.counts).not.toHaveProperty("otherPassion");
  });

  it("converts what an unlinked token changed, and only that", () => {
    const { result: scene, notes } = convert("scenes", SCENE);
    const [changed] = scene.tokens;
    expect(changed.delta.system).toEqual({ threatDice: 3 });
    expect(changed.delta.items[0]).toEqual({ _id: id("Misspelt"), _tombstone: true });
    expect(changed.delta.items[1].system).toMatchObject({ range: "short", targets: 1 });
    expect(changed.delta.effects[0].statuses).toEqual(["burning"]);
    const where = ["Harbour", "Turncoat A"];
    expect(notes.of("lostField")).toEqual([
      { where, field: "dice.actionDiceMax", was: "3" },
      { where, field: "wit", was: "sharp" },
    ]);
    expect(notes.of("readAs")).toEqual([{ where: [...where, "Own Trick"], field: "range", was: "far", is: "short" }]);
  });

  it("keeps the numbers of a token whose actor is gone, and tells of it", () => {
    const { result: scene, notes } = convert("scenes", SCENE);
    expect(scene.tokens[3].delta.system).toEqual({ actionDice: 2, difficulty: 4 });
    expect(notes.of("tokenWithoutActor")).toEqual([{ where: ["Harbour", "Orphan"] }]);
  });

  it("tells which tokens changed sides, and which pictures are elsewhere", () => {
    const { result: scene, notes } = convert("scenes", SCENE);
    expect(notes.of("sideOfToken")).toEqual([
      { where: ["Harbour", "Turncoat B"], side: "friendly" },
      { where: ["Harbour", "Rival"], side: "hostile" },
    ]);
    expect(notes.of("remoteFile")).toHaveLength(4);
    expect(scene.thumb).toBe("worlds/new-world/assets/scenes/harbour.webp");
  });
});

describe("the rest", () => {
  it("keeps an old chat card to be read, without its hidden data and dead buttons", () => {
    const { result, notes } = convert("messages", MESSAGES[0]);
    expect(result.content).toContain("systems/animaprime-reboot/assets/dice/d6-forbidden.svg");
    expect(result.content).not.toContain("Reroll");
    expect(result.content.match(/<div/g)).toHaveLength(result.content.match(/<\/div>/g).length);
    expect(result.flags).toEqual({ other: { a: 1 } });
    // Foundry 14 updates these itself.
    expect(result).toMatchObject({ type: 5, user: id("gm"), _stats: { coreVersion: "11.315" } });
    expect(notes.counts).toEqual({ looseFlags: 3, chatButtons: 1, systemFile: 1 });
  });

  it("does not touch what somebody wrote", () => {
    expect(convert("messages", MESSAGES[1])).toMatchObject({ result: MESSAGES[1] });
  });

  it("puts a fight back to its beginning", () => {
    const [fight] = DOCUMENTS.combats;
    const { result, notes } = convert("combats", fight);
    expect(result).toMatchObject({ round: 0, turn: null, flags: {}, combatants: fight.combatants });
    expect(notes.of("fightReset")).toEqual([{ where: [], round: 4 }]);
    const ours = { ...fight, system: { round: 3 } };
    expect(convert("combats", ours).result.round).toBe(4);
  });

  it("tells of macros with something in them", () => {
    const told = DOCUMENTS.macros.map((macro) => convert("macros", macro).notes.counts);
    expect(told).toEqual([{ macro: 1 }, {}]);
  });

  it("drops the settings of the old system and its sheets, and keeps Foundry's", () => {
    const [own, sheets, packs, time] = DOCUMENTS.settings;
    const dropped = convert("settings", own);
    expect(dropped.result).toBeNull();
    expect(dropped.notes.of("setting")).toEqual([{ where: ["animaprime.something"] }]);
    expect(JSON.parse(convert("settings", sheets).result.value)).toEqual({ Actor: { ally: "other.Sheet" } });
    expect(JSON.parse(convert("settings", packs).result.value)).toEqual({
      "animaprime-reboot.basic-actions": { folder: "x" },
    });
    expect(convert("settings", time).result).toEqual(time);
  });

  it("reaches documents stored whole inside another, as in an adventure", () => {
    const adventure = { _id: id("adv"), name: "Adventure", flags: {}, actors: [ACTORS[0]], scenes: [SCENE] };
    const { result, notes } = convert("adventures", adventure);
    expect(result.actors[0].items[2].system.targets).toBe(99);
    expect(result.actors[0].effects[0].changes).toHaveLength(1);
    expect(notes.of("focusMaximum")[0].where).toEqual(["Adventure", "Hero"]);
    // Unlinked tokens need a delta there too, and only they.
    const deltas = Object.fromEntries(result.scenes[0].tokens.map(({ name, delta }) => [name, delta]));
    expect(deltas["Turncoat B"]).toEqual({ _id: id("Turncoat B"), system: {}, items: [], effects: [], flags: {} });
    expect(deltas.Rival).toBeUndefined();
    expect(deltas.Orphan.system).toMatchObject({ actionDice: 2 });
    expect(notes.counts.deltas).toBe(1);
  });
});

/** The rule of the whole: valid for the present models, and stable. */
const everything = Object.entries(DOCUMENTS).flatMap(([collection, list]) => list.map((doc) => [collection, doc]));
describe.each(everything)("%s %#", (collection, doc) => {
  const everySystem = function* (part) {
    if (part === null || typeof part !== "object") return;
    if (part.system && part.type) yield part;
    for (const inner of Object.values(part)) yield* everySystem(inner);
  };

  it("holds only what the models can store, as they store it", () => {
    const { result } = convert(collection, doc);
    for (const { type, system } of everySystem(result)) {
      const model = models.actors[type] ?? models.items[type];
      if (!model) continue;
      // Blocks are checked by src/scripting. Before WP-022 the models do not have the field.
      const { script, ...fields } = system;
      expect(fit(model.fields, model.migrate(structuredClone(fields)))).toEqual(fields);
      if (script) expect(validateScript(script, { actionType: type })).toEqual([]);
    }
  });

  it("does not change its source, and changes nothing the second time", () => {
    const source = structuredClone(doc);
    const once = convert(collection, doc).result;
    expect(doc).toEqual(source);
    if (once) expect(convert(collection, once).result).toEqual(once);
  });
});

it("adds no field that is not there, which would override that of the token's actor", () => {
  const field = { kind: "NumberField", options: { nullable: true } };
  expect(fit({ held: field, missing: field }, { held: null })).toEqual({ held: null });
});
