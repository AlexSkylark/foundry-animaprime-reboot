import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { compilePacks, extractPacks } from "../../tools/packs.mjs";

const SOURCE = path.resolve(import.meta.dirname, "../../packs-src");
const read = (...parts) => JSON.parse(fs.readFileSync(path.join(...parts), "utf8"));

let dir;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "animaprime-packs-"));
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(dir, { recursive: true, force: true });
});

/** Compiles documents into the pack `dir`/dist/packs/cards. */
async function compile(docs) {
  const source = path.join(dir, "in/packs-src/cards");
  fs.rmSync(source, { recursive: true, force: true });
  fs.mkdirSync(source, { recursive: true });
  docs.forEach((doc, i) => fs.writeFileSync(path.join(source, `${i}.json`), JSON.stringify(doc)));
  await compilePacks({ root: path.join(dir, "in"), dist: path.join(dir, "dist") });
}

const extract = () => extractPacks({ root: path.join(dir, "out"), from: path.join(dir, "dist/packs") });
const out = (file = "") => path.join(dir, "out/packs-src/cards", file);
/** The names of the extracted cards by file. */
const files = () => Object.fromEntries(fs.readdirSync(out()).map((file) => [file, read(out(file)).name]));

const MOVEMENT = read(SOURCE, "basic-actions/movement.json");
const idOf = (letter) => letter.repeat(16);
const card = (letter, name) => ({ ...MOVEMENT, _id: idOf(letter), _key: `!items!${idOf(letter)}`, name });
const WORLD_STATS = {
  exportSource: { worldId: "secret-world", uuid: "Item.secret-world" },
  lastModifiedBy: "secret-user",
  compendiumSource: "Compendium.world.secret-world.Item.x",
  duplicateSource: "Item.secret-world",
};
/** What a document may bring from the world it was edited in. */
const fromWorld = (doc) => ({
  ...doc,
  ownership: { default: 0, "secret-user": 3 },
  _stats: { ...MOVEMENT._stats, ...WORLD_STATS },
  flags: { core: { sourceId: "Item.secret-world" }, "some-module": { path: ["secret-world"] } },
});

it("compiles the shipped cards and extracts the very same", async () => {
  fs.cpSync(SOURCE, path.join(dir, "in/packs-src"), { recursive: true });
  await compilePacks({ root: path.join(dir, "in"), dist: path.join(dir, "dist") });
  await extract();
  const shipped = fs.readdirSync(SOURCE, { recursive: true }).filter((file) => file.endsWith(".json"));
  expect(shipped).toHaveLength(13);
  for (const file of shipped) {
    expect(fs.readFileSync(path.join(dir, "out/packs-src", file), "utf8"), file).toBe(
      fs.readFileSync(path.join(SOURCE, file), "utf8").replaceAll("\r\n", "\n"),
    );
  }
});

describe("extracting forgets the world a document was edited in", () => {
  it("in a card and in what it contains, and says which flags are gone", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const effect = { _id: idOf("e"), _key: `!items.effects!${idOf("a")}.${idOf("e")}`, name: "Haste" };
    const start = { combat: "secret-world", combatant: "secret-world", round: 1, turn: 0, time: 0, initiative: 0 };
    const clean = { ownership: { default: 0 }, _stats: MOVEMENT._stats, flags: {} };
    await compile([
      { ...fromWorld(card("a", "A")), effects: [{ ...fromWorld(effect), origin: "Actor.secret-world", start }] },
    ]);
    await extract();
    expect(JSON.stringify(read(out("a.json")))).not.toContain("secret");
    expect(read(out("a.json"))).toEqual({
      ...card("a", "A"),
      effects: [{ ...effect, ...clean, origin: null, start: null }],
    });
    expect(warn).toHaveBeenCalledExactlyOnceWith("! cards: left out the flags of core, some-module");
  });

  it("in the changes of a scene's token, which are no list", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const [scene, token, delta] = ["s", "t", "d"].map(idOf);
    const inner = (id, collection, parents) => ({ _id: id, _key: `!${collection}!${parents}.${id}` });
    await compile([
      fromWorld({
        _id: scene,
        _key: `!scenes!${scene}`,
        name: "Docks",
        drawings: [{ ...inner(idOf("w"), "scenes.drawings", scene), author: "secret-user" }],
        tokens: [
          {
            ...inner(token, "scenes.tokens", scene),
            delta: fromWorld({
              ...inner(delta, "scenes.tokens.delta", `${scene}.${token}`),
              items: [fromWorld(inner(idOf("i"), "scenes.tokens.delta.items", `${scene}.${token}.${delta}`))],
            }),
          },
        ],
      }),
    ]);
    await extract();
    const extracted = read(out("docks.json"));
    expect(extracted.tokens[0].delta.items).toHaveLength(1);
    expect(JSON.stringify(extracted)).not.toContain("secret");
  });

  it("but keeps our own flags and where an effect of our packs came from", async () => {
    const effect = (letter, origin) => ({
      _id: idOf(letter),
      _key: `!items.effects!${idOf("a")}.${idOf(letter)}`,
      origin,
    });
    const flags = { "animaprime-reboot": { kept: true } };
    const effects = [effect("e", "Compendium.animaprime-reboot.basic-actions.Item.x"), effect("f", ".x")];
    await compile([{ ...card("a", "A"), flags, effects }]);
    await extract();
    expect(read(out("a.json"))).toMatchObject({ flags, effects });
  });

  it("also in a file written before, though nothing else changed", async () => {
    await compile([card("a", "A")]);
    await extract();
    fs.writeFileSync(out("a.json"), JSON.stringify(fromWorld(card("a", "A"))));
    await extract();
    expect(read(out("a.json"))).toEqual(card("a", "A"));
  });

  it.each(["worlds/secret-world/ram.webp", "Compendium.world.secret-world.Item.x"])(
    "and writes nothing at all while a card points to %s",
    async (img) => {
      await compile([card("a", "A"), { ...card("b", "B"), img }]);
      await expect(extract()).rejects.toThrow(`"B" (${idOf("b")})`);
      expect(fs.existsSync(out())).toBe(false);
    },
  );

  it("and takes a text about worlds for what it is", async () => {
    await compile([{ ...card("a", "A"), system: { ...MOVEMENT.system, description: "Between worlds/planes." } }]);
    await extract();
    expect(files()).toEqual({ "a.json": "A" });
  });
});

describe("the files of a pack", () => {
  it("leaves a file alone when only its times and versions differ", async () => {
    await compile([card("a", "A")]);
    await extract();
    const older = { ...card("a", "A"), _stats: { ...MOVEMENT._stats, modifiedTime: 1, systemVersion: "0.0.1" } };
    fs.writeFileSync(out("a.json"), JSON.stringify(older));
    await extract();
    expect(read(out("a.json"))).toEqual(older);
  });

  it("have the id in the name when cards share a name, or it has no letters for a file", async () => {
    await compile([card("a", "Movement"), card("b", "movement"), card("c", "移動"), card("d", "Dash")]);
    await extract();
    expect(files()).toEqual({
      [`movement-${idOf("a")}.json`]: "Movement",
      [`movement-${idOf("b")}.json`]: "movement",
      [`${idOf("c")}.json`]: "移動",
      "dash.json": "Dash",
    });
  });

  it("follow a card to its new name, also when two swap theirs", async () => {
    await compile([card("a", "A"), card("b", "B"), card("c", "C")]);
    await extract();
    await compile([card("a", "B"), card("b", "A"), card("c", "New")]);
    await extract();
    expect(files()).toEqual({ "a.json": "A", "b.json": "B", "new.json": "New" });
    expect(read(out("a.json"))._id).toBe(idOf("b"));
  });

  it("stay when their card is gone from the pack, even if a new card has the name", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await compile([card("a", "A")]);
    await extract();
    await compile([card("b", "A")]);
    await extract();
    expect(files()).toEqual({ "a.json": "A", [`a-${idOf("b")}.json`]: "A" });
    expect(read(out("a.json"))._id).toBe(idOf("a"));
    expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("cards/a.json is not in the pack any more"));
  });

  it("are left alone when one cannot be read, and so is everything beside them", async () => {
    await compile([card("a", "A")]);
    await extract();
    fs.writeFileSync(out("broken.json"), "{");
    fs.writeFileSync(out("notes.txt"), "mine");
    fs.mkdirSync(out("folder.json"));
    fs.writeFileSync(path.join(dir, "out/packs-src/a.json"), JSON.stringify(card("a", "A")));
    await compile([card("a", "B")]);
    await expect(extract()).rejects.toThrow("broken.json");
    expect(fs.existsSync(out("a.json"))).toBe(true);
    fs.rmSync(out("broken.json"));
    await extract();
    expect(fs.readdirSync(out()).sort()).toEqual(["b.json", "folder.json", "notes.txt"]);
    expect(fs.existsSync(path.join(dir, "out/packs-src/a.json"))).toBe(true);
  });
});
