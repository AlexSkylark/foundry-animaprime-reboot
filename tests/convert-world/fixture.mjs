/** A made-up world of the old system, written the way Foundry 11 stores one, with every odd shape the converter knows. */
import { ClassicLevel } from "classic-level";
import fs from "node:fs/promises";
import path from "node:path";

const _stats = { systemId: "animaprime", systemVersion: "0.2.0.40", coreVersion: "11.315" };
/** Ids of Foundry have 16 letters or digits. */
export const id = (name) =>
  name
    .replace(/[^A-Za-z0-9]/g, "")
    .padEnd(16, "0")
    .slice(0, 16);

const LEGACY_CARD = { originalValues: {}, scriptValidations: "", scriptBeforeResolve: "", scriptAfterResolve: "" };

export const card = (name, type, system, more = {}) => ({
  ...{ _id: id(name), name, type, img: "icons/svg/item-bag.svg", effects: [], flags: {}, sort: 0 },
  system: { description: "-", cost: 0, basic: false, ...LEGACY_CARD, ...system },
  _stats,
  ...more,
});

const maneuver = { roll: "4d", gain: { r1: "0", r2: "fail", r3: "1", r4: "1", r5: "1", r6: "2" }, gainText: "" };
const strike = { roll: "2d", targets: "1", range: "0", sdl: "3", damage: "physical", aditionalEffect: "" };

/** Every kind of card, by what is odd about it. */
export const CARDS = [
  card("Basic Maneuver", "maneuver", { ...maneuver, basic: true, cost: null }),
  card("Our Maneuver", "maneuver", { ...maneuver, basic: true }),
  card("Whirl", "strike", { ...strike, targets: "All", range: "2" }),
  card("Volley", "strike", { ...strike, targets: "3 targets", range: "melee", sdl: "3 dice", cost: "2 dice" }),
  card("Plain Boost", "boost", { effect: "-", actionTypes: "strike, achievement", cancelled: false }),
  card("Capital Boost", "boost", { actionTypes: "Strike" }),
  card("Wordy Boost", "boost", { actionTypes: "anything you like" }),
  card("Misspelt", "strike", { ...strike, aditionalEffect: "Pushes the target." }),
  card("Twice", "strike", { ...strike, aditionalEffect: "Old words.", additionalEffect: "New words." }),
  card("Lucky", "extra", { luck: 7 }),
  card("Drain", "extra", {
    scriptBeforeResolve: "targets[0].strikeDice -= 1;",
    scriptAfterResolve: "targets[0].strikeDice -= 1;",
  }),
  card("Clever", "reaction", { scriptAfterResolve: "if (Math.random() > 0.5) self.strikeDice += 1;" }),
  card("Swift", "skill", { name: "-- new skill --", rating: "4" }),
];

const unit = { health: { value: 1, max: "2" }, defense: 5, powerScale: "0", enableEdit: false, reroll: 0 };
const pools = { strikeDice: 2, chargeDice: 0, threatDice: 1 };
const actor = (name, type, system, more = {}) => ({
  ...{ _id: id(name), name, type, img: "worlds/old-world/art/face.webp", items: [], effects: [], flags: {} },
  system,
  prototypeToken: { name, actorLink: true, disposition: 1, texture: { src: "worlds/old-world/art/face.webp" } },
  _stats,
  ...more,
});

const shielded = {
  ...{ _id: id("shield"), name: "Shielded", icon: "systems/animaprime/assets/icons/shield-echoes.svg" },
  statuses: ["shielded"],
  changes: [
    { key: "system.defense", mode: 2, value: "2" },
    { key: "system.strikeDice", mode: 2, value: "1" },
  ],
  flags: {},
};

export const ACTORS = [
  actor(
    "Hero",
    "character",
    {
      ...{ ...unit, ...pools, actionDice: 1, actionDiceMax: "2", race: "Fox", img: "x.webp" },
      ...{ passion: "Glória", background: "Heir of a drowned city" },
      ...{ dice: { actionDiceMax: "3", strikeDice: 0 }, traits: { trait1: { name: "Brave" } }, skills: [], exp: 3 },
    },
    { items: CARDS, effects: [shielded], flags: { core: { sheetClass: "animaprime.AnimaPrimeActorSheet" } } },
  ),
  actor("Turncoat", "adversity", { ...unit, ...pools, actionDice: null }, {}),
  actor("Rival", "ally", { ...unit, ...pools }, { flags: { animaprime: { note: "kept once" } } }),
  actor("Cart", "vehicle", { ...unit, ...pools, chargeDiceMax: "8", type: "0" }),
  actor("Escape", "goal", { difficulty: 5, progressDice: 2, looming: true, loomingTurns: 3, type: "1" }),
  actor("Gadget", "some-module.gadget", { anything: 1 }),
];

const token = (name, base, more = {}) => ({
  ...{ _id: id(name), name, actorId: id(base), actorLink: false, disposition: -1, x: 100, y: 100, flags: {} },
  ...{ texture: { src: "https://assets.forge-vtt.com/0123456789abcdef/art/token.webp" } },
  ...more,
});
const tombstone = { _id: id("Misspelt"), _tombstone: true };
export const SCENE = {
  ...{ _id: id("Harbour"), name: "Harbour", flags: {}, _stats, grid: { type: 1, size: 100 } },
  thumb: "worlds/old-world/assets/scenes/harbour.webp",
  tokens: [
    token("Turncoat A", "Turncoat", {
      delta: {
        ...{
          _id: id("Turncoat A"),
          system: { threatDice: "3", dice: { actionDiceMax: "3" }, wit: "sharp" },
          flags: {},
        },
        items: [tombstone, card("Own Trick", "strike", { ...strike, range: "far" })],
        effects: [{ ...shielded, _id: id("byname"), name: "Burning", statuses: [], changes: [] }],
      },
    }),
    token("Turncoat B", "Turncoat", { disposition: 1 }),
    token("Rival", "Rival", { actorLink: true }),
    token("Orphan", "Nobody", {
      delta: { _id: id("Orphan"), system: { actionDice: "2", difficulty: "4" }, items: [], effects: [], flags: {} },
    }),
  ],
};

const strikeCard = `<div class="roll"><img src="systems/animaprime/assets/d6-forbidden.svg">
<div class="button-reroll-container flexrow"><div class="button-roll reroll">Reroll <i class="fas"></i></div></div></div>`;
export const MESSAGES = [
  {
    ...{ _id: id("roll"), type: 5, user: id("gm"), content: strikeCard, rolls: [], timestamp: 1, _stats },
    flags: { sourceItem: { img: "systems/animaprime/templates/x.hbs" }, rollsId: "a", commit: true, other: { a: 1 } },
  },
  { ...{ _id: id("chat"), type: 2, user: id("gm"), content: "Hello", rolls: [], timestamp: 2, _stats }, flags: {} },
];

const settings = {
  "animaprime.something": true,
  "core.sheetClasses": { Actor: { character: "animaprime.AnimaPrimeActorSheet", ally: "other.Sheet" } },
  "core.compendiumConfiguration": { "animaprime.basic-actions": { folder: "x" } },
  "core.time": 60,
};

/** By database. */
export const DOCUMENTS = {
  actors: ACTORS,
  items: [card("Loose Card", "power", { key: "-", effect: "@Compendium[animaprime.basic-actions.2PFPaMyjvgQyqMTT]" })],
  scenes: [SCENE],
  messages: MESSAGES,
  combats: [
    {
      ...{ _id: id("fight"), scene: id("Harbour"), active: true, round: 4, turn: 2, sort: 0, _stats },
      flags: { actionBoost: null },
      combatants: [{ _id: id("c1"), tokenId: id("Rival"), sceneId: id("Harbour"), actorId: id("Rival"), flags: {} }],
    },
  ],
  macros: [
    { _id: id("m1"), name: "Script", type: "script", author: id("gm"), command: "game.actors.size", flags: {}, _stats },
    { _id: id("m2"), name: "Empty", type: "script", author: id("gm"), command: "", flags: {}, _stats },
  ],
  journal: [
    {
      ...{ _id: id("notes"), name: "Notes", flags: {}, _stats },
      pages: [
        {
          ...{ _id: id("page"), name: "Page", type: "text", flags: {} },
          text: { content: "@UUID[Compendium.animaprime.basic-actions.Item.2PFPaMyjvgQyqMTT]{Focus}", format: 1 },
        },
      ],
    },
  ],
  users: [{ _id: id("gm"), name: "Gamemaster", role: 4, flags: { animaprime: {} }, _stats }],
  settings: Object.entries(settings).map(([key, value]) => ({
    _id: id(key),
    key,
    value: JSON.stringify(value),
    _stats,
  })),
};

/* -------------------------------------------- */

const EMBEDDED = {
  actors: ["items", "effects"],
  items: ["effects"],
  scenes: ["tokens"],
  tokens: ["delta"],
  delta: ["items", "effects"],
  combats: ["combatants"],
  journal: ["pages"],
};

/** @returns {[string, object][]} One record for each document, those inside another included. */
export function recordsOf(collection, doc, levels = [], ids = []) {
  const [path_, id_] = [
    [...levels, collection],
    [...ids, doc._id],
  ];
  const own = { ...doc };
  const inner = [];
  for (const name of EMBEDDED[collection] ?? []) {
    if (!(name in doc)) continue;
    const parts = [doc[name]].flat();
    own[name] = Array.isArray(doc[name]) ? parts.map((part) => part._id) : doc[name]._id;
    inner.push(...parts.flatMap((part) => recordsOf(name, part, path_, id_)));
  }
  return [[`!${path_.join(".")}!${id_.join(".")}`, own], ...inner];
}

export async function writeDatabase(folder, collection, documents) {
  await fs.mkdir(folder, { recursive: true });
  const database = new ClassicLevel(folder, { keyEncoding: "utf8", valueEncoding: "json" });
  await database.open();
  const records = documents.flatMap((document) => recordsOf(collection, document));
  await database.batch(records.map(([key, value]) => ({ type: "put", key, value })));
  await database.close();
}

export async function readDatabase(folder) {
  const database = new ClassicLevel(folder, { keyEncoding: "utf8", valueEncoding: "json" });
  const records = new Map(await database.iterator().all());
  await database.close();
  return records;
}

export const MANIFEST = {
  ...{ id: "old-world", title: "Old <World>", system: "animaprime", coreVersion: "11.315", systemVersion: "0.2-rc5" },
  background: "worlds/old-world/art/cover.webp",
  compatibility: { minimum: "11", verified: "11.315", maximum: "11" },
  packs: [{ name: "archive", label: "Archive", path: "packs/archive", type: "Actor", system: "animaprime" }],
  relationships: { systems: [{ id: "animaprime", type: "system" }] },
};

/** Writes the world to `folder`. */
export async function writeWorld(folder, { manifest = MANIFEST, documents = DOCUMENTS, archived = [] } = {}) {
  await fs.mkdir(path.join(folder, "art"), { recursive: true });
  await fs.writeFile(path.join(folder, "world.json"), JSON.stringify(manifest));
  await fs.writeFile(path.join(folder, "art", "face.webp"), "not really a picture");
  // Foundry 11 left the database of Foundry 10 next to the new one.
  for (const [name, list] of Object.entries(documents))
    await writeDatabase(path.join(folder, "data", name), name, list);
  await fs.writeFile(path.join(folder, "data", "actors.db"), "{}");
  await writeDatabase(path.join(folder, "packs", "archive"), "actors", archived);
}
