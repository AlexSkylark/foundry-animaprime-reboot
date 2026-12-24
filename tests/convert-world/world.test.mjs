import crypto from "node:crypto";
import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { ClassicLevel } from "classic-level";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { settleBasics } from "../../tools/convert-world/basics.mjs";
import { Notes, PARTS } from "../../tools/convert-world/notes.mjs";
import { readTexts, toHtml } from "../../tools/convert-world/report.mjs";
import { convertWorld } from "../../tools/convert-world/world.mjs";
import {
  ACTORS,
  DOCUMENTS,
  MANIFEST,
  card,
  id,
  readDatabase,
  recordsOf,
  writeDatabase,
  writeWorld,
} from "./fixture.mjs";

/** One old world, converted once for all tests that only look at the result. */
let shared, template, stateBefore, result;
beforeAll(async () => {
  shared = await fs.mkdtemp(path.join(os.tmpdir(), "animaprime-old-world-"));
  template = path.join(shared, "old");
  await writeWorld(template, { archived: [ACTORS[1]] });
  stateBefore = await stateOf(template);
  result = await convertWorld({ from: template, to: path.join(shared, "result") });
  // Many small files, which take their time when the computer is busy.
}, 60_000);
afterAll(() => fs.rm(shared, { recursive: true, force: true, maxRetries: 5 }));

let folder, from, to;
/** Writing the databases takes longer than copying them. */
const copyOldWorld = () => fs.cp(template, from, { recursive: true });

beforeEach(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), "animaprime-convert-"));
  from = path.join(folder, "old");
  to = path.join(folder, "result");
});
afterEach(() => fs.rm(folder, { recursive: true, force: true, maxRetries: 5 }));

/** Every file with what is in it and when it was written. */
async function stateOf(root) {
  const state = {};
  for (const entry of await fs.readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath, entry.name);
    const hash = crypto.createHash("sha1").update(await fs.readFile(file));
    state[path.relative(root, file)] = `${hash.digest("hex")} ${(await fs.stat(file)).mtimeMs}`;
  }
  return state;
}
const failure = (options) =>
  convertWorld({ from, to, ...options }).then(
    () => "converted",
    ({ code, message }) => code ?? message,
  );

describe("the old world", () => {
  it("is exactly as before, file by file", async () => {
    expect(await stateOf(template)).toEqual(stateBefore);
  });

  it("can be write-protected", async () => {
    await copyOldWorld();
    for (const file of Object.keys(await stateOf(from))) await fs.chmod(path.join(from, file), 0o444);
    await convertWorld({ from, to });
    for (const file of Object.keys(await stateOf(from))) await fs.chmod(path.join(from, file), 0o666);
    // Slow on a busy computer.
  }, 60_000);

  it("is refused while Foundry has it open", async () => {
    await copyOldWorld();
    const database = new ClassicLevel(path.join(from, "data", "actors"));
    await database.open();
    try {
      // Only Windows tells.
      if (process.platform === "win32") expect(await failure()).toBe("worldOpen");
    } finally {
      await database.close();
    }
  });

  it("is refused when something writes to it during the copy", async () => {
    await copyOldWorld();
    const { copyFile } = fs;
    const spy = vi.spyOn(fs, "copyFile").mockImplementationOnce(async (...args) => {
      await copyFile(...args);
      await fs.writeFile(path.join(from, "data", "new-record.log"), "written by Foundry");
    });
    try {
      expect(await failure()).toBe("worldOpen");
      expect(await fs.readdir(to)).toEqual([]);
    } finally {
      spy.mockRestore();
    }
  });
});

describe("the folder for the result", () => {
  beforeEach(copyOldWorld);

  it("must be empty, outside the old world, and not around it", async () => {
    expect(await failure({ to: from })).toBe("sameFolder");
    expect(await failure({ to: path.join(from, "new", "deeper") })).toBe("sameFolder");
    expect(await failure({ to: folder })).toBe("sameFolder");
    await fs.mkdir(to);
    await fs.writeFile(path.join(to, "mine.txt"), "mine");
    expect(await failure()).toBe("targetNotEmpty");
    expect(await fs.readdir(to)).toEqual(["mine.txt"]);
  });

  it("may not be the old world by another name", async () => {
    const link = path.join(folder, "link");
    await fs.symlink(from, link, "junction");
    const before = await stateOf(from);
    expect(await failure({ to: link })).toBe("sameFolder");
    expect(await failure({ to: path.join(link, "new") })).toBe("sameFolder");
    expect(await stateOf(from)).toEqual(before);
  });

  it("may be next to the old world, with a name that begins the same", async () => {
    expect(await failure({ to: `${from}-converted` })).toBe("converted");
  });

  it("may be a file only by mistake", async () => {
    await fs.writeFile(to, "a file");
    expect(await failure()).toBe("targetNotEmpty");
    expect(await fs.readFile(to, "utf8")).toBe("a file");
  });
});

describe("what is no old world", () => {
  it.each([
    ["alreadyConverted", { system: "animaprime-reboot" }],
    ["otherSystem", { system: "dnd5e" }],
    ["tooOld", { coreVersion: "10.312" }],
    ["tooOld", { coreVersion: undefined }],
  ])("%s", async (code, more) => {
    await writeWorld(from, { manifest: { ...MANIFEST, ...more }, documents: { actors: [] } });
    expect(await failure()).toBe(code);
    expect(existsSync(to)).toBe(false);
  });

  it("is refused without a manifest, a folder or databases", async () => {
    expect(await failure()).toBe("noSource");
    await fs.mkdir(from);
    expect(await failure()).toBe("noWorld");
    await fs.writeFile(path.join(from, "world.json"), JSON.stringify(MANIFEST));
    expect(await failure()).toBe("tooOld");
  });

  it("takes no id that cannot be the name of a folder", async () => {
    await writeWorld(from, { documents: { actors: [] } });
    for (const bad of ["../old", "a b", "", "ação"]) expect(await failure({ id: bad }), bad).toBe("badId");
    expect(existsSync(to)).toBe(false);
  });
});

describe("the new world", () => {
  it("belongs to the new system and leaves Foundry's own update to Foundry", async () => {
    const { world } = result;
    expect(path.basename(world)).toBe("old-world-reboot");
    const manifest = JSON.parse(await fs.readFile(path.join(world, "world.json"), "utf8"));
    expect(manifest).toEqual({
      ...MANIFEST,
      ...{ id: "old-world-reboot", system: "animaprime-reboot", systemVersion: expect.stringMatching(/^\d+\.\d+/) },
      background: "worlds/old-world-reboot/art/cover.webp",
      compatibility: { minimum: "11", verified: "11.315" },
      packs: [{ ...MANIFEST.packs[0], system: "animaprime-reboot" }],
      relationships: { systems: [{ id: "animaprime-reboot", type: "system" }] },
    });
  });

  it("has every document and file, and no database of Foundry 10", async () => {
    const { world, documents, notes } = result;
    for (const [name, list] of Object.entries(DOCUMENTS)) {
      const keys = list.flatMap((doc) => recordsOf(name, doc)).map(([key]) => key);
      const kept = name === "settings" ? keys.filter((key) => !key.includes(id("animaprime.something"))) : keys;
      // The unlinked token that had no delta gets one.
      if (name === "scenes") kept.push(`!scenes.tokens.delta!${id("Harbour")}.${id("Turncoat B")}.${id("Turncoat B")}`);
      const records = await readDatabase(path.join(world, "data", name));
      expect([...records.keys()].sort(), name).toEqual(kept.sort());
      expect(documents[`data/${name}`]).toBe(kept.length);
    }
    const archived = await readDatabase(path.join(world, "packs", "archive"));
    expect(archived.get(`!actors!${id("Turncoat")}`).system).toEqual({
      ...{ health: { value: 1, max: 2 }, defense: 5, powerScale: 0, enableEdit: false, reroll: 0 },
      ...{ strikeDice: 2, chargeDice: 0, threatDice: 1 },
    });
    expect(await fs.readFile(path.join(world, "art", "face.webp"), "utf8")).toBe("not really a picture");
    expect(existsSync(path.join(world, "data", "actors.db"))).toBe(false);
    expect(notes.counts).toMatchObject({ setting: 1, readAs: 5, scripts: 1, basicManeuvers: 1, fightReset: 1 });
  });

  it("reads the changes of a token by the type of its actor, in the database too", async () => {
    const { world } = result;
    const scenes = await readDatabase(path.join(world, "data", "scenes"));
    const key = [id("Harbour"), id("Turncoat A"), id("Turncoat A")].join(".");
    expect(scenes.get(`!scenes.tokens.delta!${key}`).system).toEqual({ threatDice: 3 });
    expect(scenes.get(`!scenes.tokens.delta.items!${key}.${id("Misspelt")}`)._tombstone).toBe(true);
  });

  it("comes out the same when the tool runs again", async () => {
    await copyOldWorld();
    const [one, two] = [result, await convertWorld({ from, to })];
    for (const name of Object.keys(one.documents))
      expect(await readDatabase(path.join(two.world, name))).toEqual(await readDatabase(path.join(one.world, name)));
    expect(two.notes.counts).toEqual(one.notes.counts);
  });

  it("is not left half done, so that the next try finds an empty folder", async () => {
    await copyOldWorld();
    const current = path.join(from, "data", "actors", "CURRENT");
    const whole = await fs.readFile(current);
    await fs.writeFile(current, "damaged");
    expect(await failure()).not.toBe("converted");
    expect(await fs.readdir(to)).toEqual([]);
    await fs.writeFile(current, whole);
    expect(await failure()).toBe("converted");
  });

  it("lists damaged records and databases it cannot read", async () => {
    await copyOldWorld();
    const database = new ClassicLevel(path.join(from, "data", "items"));
    await database.put("!items!broken", "{ not json");
    await database.close();
    await fs.writeFile(path.join(from, "packs", "ancient.db"), "{}");
    await fs.symlink(path.join(from, "art"), path.join(from, "shortcut"), "junction");
    const { notes } = await convertWorld({ from, to });
    expect(notes.of("damagedRecord")).toEqual([{ where: ["data/items", "!items!broken"] }]);
    expect(notes.of("packNotRead")).toEqual([{ where: ["packs/ancient.db"] }]);
    expect(notes.of("fileNotCopied")).toEqual([{ where: ["shortcut"] }]);
  });

  it("tells of a linked actor whose tokens are on two sides", async () => {
    const { notes } = result;
    expect(notes.of("sidesDisagree")).toEqual([{ where: ["Rival"] }]);
  });
});

describe("basic cards", () => {
  const basic = (name, type, system = {}) => card(name, type, { basic: true, ...system });
  const set = ["Basic Attack", "Confront Challenge", "Focus Mind", "Movement", "Power Strike", "Tactical Assist"];
  const cards = [basic("Basic Maneuver", "maneuver"), ...set.map((name) => basic(name, "extra"))];
  const doubled = cards.map((one) => ({ ...one, _id: one._id.replace(/0$/, "X").replace(/^(.{15})[^X]$/, "$1Y") }));
  const own = card("Own", "strike", { roll: "3d" });
  const archer = { ...ACTORS[1], _id: id("Archer"), name: "Archer", items: [...cards, own, ...doubled], effects: [] };
  const guard = { ...ACTORS[1], _id: id("Guard"), name: "Guard", items: cards, effects: [] };
  const token = {
    ...{ _id: id("T"), name: "T", actorId: id("Archer"), actorLink: false, disposition: -1, flags: {} },
    delta: {
      ...{ _id: id("T"), system: {}, effects: [], flags: {} },
      items: [{ ...cards[1], name: "Changed" }, card("Extra", "extra", {})],
    },
  };
  const scene = { _id: id("S"), name: "S", flags: {}, tokens: [token] };
  beforeEach(() => writeWorld(from, { documents: { actors: [archer, guard], scenes: [scene] } }));

  it("stay as they are when asked, and the GM is told of units with several sets", async () => {
    const { world, notes } = await convertWorld({ from, to, keepBasics: true });
    const actors = await readDatabase(path.join(world, "data", "actors"));
    expect(actors.get(`!actors!${id("Archer")}`).items).toHaveLength(15);
    expect(notes.of("tooManyBasics")).toEqual([{ where: ["Archer"], was: 14, is: 7 }]);
    expect(notes.of("outdatedBasics")).toMatchObject([{ where: ["Guard"] }]);
    expect(notes.counts).not.toHaveProperty("basicsRenewed");
  });

  it("become one present set, only where there were several", async () => {
    const { world, notes } = await convertWorld({ from, to });
    expect(notes.of("basicsRenewed")).toEqual([{ where: ["Archer"], was: 14, is: 7 }]);
    const actors = await readDatabase(path.join(world, "data", "actors"));
    const unit = actors.get(`!actors!${id("Archer")}`);
    const held = unit.items.map((one) => actors.get(`!actors.items!${id("Archer")}.${one}`));
    expect(held.map(({ name }) => name).sort()).toEqual(["Basic Maneuver", "Own", ...set].sort());
    expect(held.find(({ name }) => name === "Basic Maneuver")).toMatchObject({
      system: { basicManeuver: true },
      _stats: { compendiumSource: "Compendium.animaprime-reboot.basic-actions.Item.dxIZ0ggAkWeYkKNA" },
    });
    expect([...actors.keys()].filter((key) => key.startsWith(`!actors.items!${id("Archer")}.`))).toHaveLength(8);
    expect(actors.get(`!actors!${id("Guard")}`).items).toHaveLength(7);

    // The token's own version of a card that is gone would come back as an eighth basic one.
    const scenes = await readDatabase(path.join(world, "data", "scenes"));
    const key = [id("S"), id("T"), id("T")].join(".");
    expect(scenes.get(`!scenes.tokens.delta!${key}`).items).toEqual([id("Extra")]);
    expect([...scenes.keys()].filter((one) => one.startsWith("!scenes.tokens.delta.items!"))).toHaveLength(1);
  });
});

it("gives a new basic card another id when the unit has something with its own", () => {
  const basicCards = ["One", "Two"].map((name, sort) => ({
    ...{ _id: id(name), pack: "basic-actions", name, type: "maneuver", sort },
    ...{ system: { basic: true }, effects: [], flags: {}, _stats: {} },
  }));
  const own = card("Own", "power", { basic: false }, { _id: id("One") });
  const copies = ["A", "B", "Two"].map((name) => card(name, "maneuver", { basic: true }));
  const actor = { _id: id("Unit"), name: "Unit", type: "ally", items: [own, ...copies].map(({ _id }) => _id) };
  const keyOf = (one) => `!actors.items!${actor._id}.${one}`;
  const notes = new Notes();
  const records = new Map([[`!actors!${actor._id}`, actor], ...[own, ...copies].map((one) => [keyOf(one._id), one])]);
  settleBasics(records, { basicCards, keep: false, notes });
  const { items } = records.get(`!actors!${actor._id}`);
  expect(new Set(items).size).toBe(3);
  expect(items.map((one) => records.get(keyOf(one)).name).sort()).toEqual(["One", "Own", "Two"]);
  // A copy of a present card is replaced. Whatever has no successor is named.
  expect(notes.of("basicsGone")).toEqual([{ where: ["Unit"], cards: ["A", "B"] }]);
});

describe("unlinked tokens", () => {
  const empty = { system: {}, items: [], effects: [], flags: {} };
  const token = (name, more) => ({ _id: id(name), name, actorId: id("Rival"), actorLink: false, flags: {}, ...more });
  const deltasOf = async (world) => {
    const records = await readDatabase(path.join(world, "data", "scenes"));
    const tokens = [...records].filter(([key]) => key.startsWith("!scenes.tokens!"));
    return Object.fromEntries(
      tokens.map(([key, { name, delta }]) => [
        name,
        delta && records.get(`!scenes.tokens.delta!${key.split("!")[2]}.${delta}`),
      ]),
    );
  };

  it("have a place for changes of their own, or Foundry 14 loses the first", async () => {
    const tokens = [
      token("Absent"),
      token("Null", { delta: null }),
      token("Own", { delta: { _id: id("other"), ...empty, system: { threatDice: 2 } } }),
      token("Linked", { actorLink: true }),
      token("Picture", { actorId: null }),
    ];
    const scene = { _id: id("S"), name: "S", flags: {}, tokens };
    await writeWorld(from, { documents: { actors: ACTORS, scenes: [scene] } });
    // The id of a delta whose record is gone.
    const database = new ClassicLevel(path.join(from, "data", "scenes"), { valueEncoding: "json" });
    const lost = `${id("S")}.${id("Lost")}`;
    await database.put(`!scenes.tokens!${lost}`, token("Lost", { delta: id("gone") }));
    await database.put(`!scenes!${id("S")}`, { ...scene, tokens: [...tokens.map(({ _id }) => _id), id("Lost")] });
    await database.close();

    const { world, notes } = await convertWorld({ from, to });
    const deltas = await deltasOf(world);
    for (const name of ["Absent", "Null", "Lost"]) expect(deltas[name], name).toEqual({ _id: id(name), ...empty });
    expect(deltas.Own).toEqual({ _id: id("other"), ...empty, system: { threatDice: 2 } });
    for (const name of ["Linked", "Picture"]) expect(deltas[name], name).toBeFalsy();
    expect(notes.counts.deltas).toBe(3);
  });
});

it("takes the actor of a token from the world, not one of a compendium that has the same id", async () => {
  const actor = (type) => ({
    _id: id("Same"),
    name: "Same",
    type,
    img: "",
    system: {},
    items: [],
    effects: [],
    flags: {},
  });
  const token = { _id: id("T"), name: "Token", actorId: id("Same"), actorLink: false, disposition: -1, flags: {} };
  const scene = { _id: id("S"), name: "Scene", flags: {}, tokens: [token] };
  await writeWorld(from, { documents: { actors: [actor("ally")], scenes: [scene] }, archived: [actor("goal")] });
  const { notes } = await convertWorld({ from, to });
  expect(notes.of("sideOfToken")).toEqual([{ where: ["Scene", "Token"], side: "hostile" }]);
});

describe("the report", () => {
  const read = async (file) => JSON.parse(await fs.readFile(new URL(file, import.meta.url), "utf8"));
  const shapeOf = (value) =>
    typeof value === "string"
      ? [...value.matchAll(/\{\w+\}/g)].map(String).sort().join()
      : Object.fromEntries(Object.entries(value).map(([key, one]) => [key, shapeOf(one)]));

  it("has words for everything, the same in both languages", async () => {
    const [en, pt] = [
      await read("../../tools/convert-world/lang/en.json"),
      await read("../../tools/convert-world/lang/pt-BR.json"),
    ];
    expect(shapeOf(pt)).toEqual(shapeOf(en));
    expect(Object.values(PARTS).flat().sort()).toEqual(Object.keys(en.kinds).sort());
  });

  it("names what a GM has to look at, in both languages, and escapes it", async () => {
    const { reports, notes } = result;
    for (const kind of Object.keys(notes.counts)) expect(Object.values(PARTS).flat()).toContain(kind);
    const [en, pt] = await Promise.all(reports.map((file) => fs.readFile(file, "utf8")));
    expect(en).toContain("Conversion of “Old &lt;World&gt;”");
    expect(en).toContain("<b>Hero › Volley</b>: <span>targets: “3 targets” became “99”</span>");
    expect(pt).toContain("<b>Hero › Volley</b>: <span>alvos: “3 targets” virou “99”</span>");
    expect(pt).toContain("<b>Hero</b>: <span>“Heir of a drowned city”</span>");
    for (const text of [en, pt]) expect(text).not.toMatch(/undefined|\[object|\{\w+\}<|<World>/);
  });

  it("escapes names and values of documents", async () => {
    const notes = new Notes();
    notes.add("readAs", { where: ["<img src=x>"], field: "range", was: "<script>", is: "short" });
    const page = toHtml("en", await readTexts("en"), { title: "Old", id: "new", documents: {}, notes });
    expect(page).toContain("<b>&lt;img src=x&gt;</b>: <span>range: “&lt;script&gt;” became “short”</span>");
  });

  it("is not inside the world, where players could read it", () => {
    for (const report of result.reports) expect(path.dirname(report)).toBe(path.dirname(result.world));
  });
});

it("writes a database as Foundry reads it", async () => {
  await writeDatabase(folder, "actors", [ACTORS[0]]);
  const records = await readDatabase(folder);
  expect(records.get(`!actors!${id("Hero")}`).items).toHaveLength(ACTORS[0].items.length);
});
