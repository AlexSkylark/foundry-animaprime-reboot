/**
 * Makes a world of the new system out of one of the old (ADR-0010): copies it, changes the copy before any Foundry has
 * opened it, and writes a report. The old world is only read.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { SYSTEM_ID } from "../../src/config/constants.mjs";
import { sideOf } from "../../src/rules/sides.mjs";
import { forgetCards, settleBasics } from "./basics.mjs";
import { readRecords, writeRecords } from "./database.mjs";
import { giveDeltas } from "./deltas.mjs";
import { convertDocument, passionsByName } from "./documents.mjs";
import { ConversionError, checkFolders, copyWorld, readManifest } from "./files.mjs";
import { loadModels } from "./models.mjs";
import { Notes } from "./notes.mjs";
import { OLD_SYSTEM, makeReferences, mapTexts } from "./references.mjs";
import { writeReports } from "./report.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");

/** The first version that stores a world in the databases this tool reads. */
const OLDEST_FOUNDRY = 11;

/** What the conversion needs to know of the new system, from the files of the project. */
async function readSystem() {
  const packs = path.join(ROOT, "packs-src");
  const basicCards = [];
  for (const pack of await fs.readdir(packs))
    for (const file of await fs.readdir(path.join(packs, pack)))
      basicCards.push({ pack, ...JSON.parse(await fs.readFile(path.join(packs, pack, file), "utf8")) });

  const assets = await fs.readdir(path.join(ROOT, "assets"), { recursive: true, withFileTypes: true });
  const languages = [];
  for (const file of await fs.readdir(path.join(ROOT, "lang")))
    languages.push(JSON.parse(await fs.readFile(path.join(ROOT, "lang", file), "utf8")));
  const { version } = JSON.parse(await fs.readFile(path.join(ROOT, "package.json"), "utf8"));
  return {
    version,
    basicCards,
    passions: passionsByName(languages),
    assets: assets
      .filter((one) => one.isFile())
      .map((one) => path.relative(path.join(ROOT, "assets"), path.join(one.parentPath, one.name)))
      .map((file) => file.replaceAll("\\", "/")),
  };
}

function checkManifest({ system, coreVersion }) {
  if (system === SYSTEM_ID) throw new ConversionError("alreadyConverted");
  if (system !== OLD_SYSTEM) throw new ConversionError("otherSystem", { system });
  if (!(Number.parseInt(coreVersion, 10) >= OLDEST_FOUNDRY)) throw new ConversionError("tooOld");
}

/** `coreVersion` stays, or Foundry would not see that it has to update the world. */
function convertManifest(manifest, { id, version, references }) {
  const world = mapTexts(manifest, (text) => references.rewrite(text));
  const rename = (one) => (one?.system === OLD_SYSTEM ? { ...one, system: SYSTEM_ID } : one);
  const relationships = structuredClone(world.relationships ?? {});
  for (const list of Object.values(relationships).filter(Array.isArray))
    for (const one of list) if (one?.id === OLD_SYSTEM) one.id = SYSTEM_ID;
  // Foundry 14 refuses a world that says it must not be opened by it.
  const compatibility = { ...world.compatibility };
  delete compatibility.maximum;
  return {
    ...rename(world),
    ...(world.relationships && { relationships }),
    ...(world.packs && { packs: world.packs.map(rename) }),
    id,
    systemVersion: version,
    compatibility,
  };
}

/** The documents a record is inside of, from the outside in. */
function parentsOf(key, records) {
  const [, stored, id] = key.split("!");
  const [levels, ids] = [stored.split("."), id.split(".")];
  if (levels.length !== ids.length) return [];
  return levels.slice(0, -1).flatMap((collection, i) => {
    const parent = `!${levels.slice(0, i + 1).join(".")}!${ids.slice(0, i + 1).join(".")}`;
    return records.has(parent) ? [{ collection, doc: records.get(parent) }] : [];
  });
}

function convertRecords(records, context) {
  const converted = new Map();
  for (const [key, document] of records) {
    const collection = key.split("!")[1].split(".").at(-1);
    const result = convertDocument(collection, document, parentsOf(key, records), context);
    if (result) converted.set(key, result);
  }
  return converted;
}

/** All tokens of a linked actor are one being, so they have to be on one side (WP-025, G1). */
function checkLinkedSides(actors, scenes, notes) {
  const sides = new Map();
  for (const [key, { name, type, prototypeToken }] of actors) {
    if (!key.startsWith("!actors!") || type === "character" || !prototypeToken?.actorLink) continue;
    sides.set(key.slice("!actors!".length), { name, type, sides: new Set([sideOf(type, prototypeToken.disposition)]) });
  }
  for (const [key, { actorId, actorLink, disposition }] of scenes) {
    const actor = key.startsWith("!scenes.tokens!") && actorLink && sides.get(actorId);
    if (actor) actor.sides.add(sideOf(actor.type, disposition));
  }
  for (const actor of sides.values()) if (actor.sides.size > 1) notes.add("sidesDisagree", { where: [actor.name] });
}

/**
 * @param {object} options
 * @param {string} options.from  Folder of the old world. Never written to.
 * @param {string} options.to    Folder for the result, empty or not there yet. It gets the folder of the new world, named
 *   after its id, and the reports.
 * @param {string} [options.id]  Of the new world: its folder must be named so.
 * @param {boolean} [options.keepBasics]  Otherwise units with several sets of basic cards get one new set instead.
 * @returns {Promise<{ world: string, reports: string[], documents: Record<string, number>, notes: Notes }>}
 */
export async function convertWorld({ from, to, id: wantedId, keepBasics = false }) {
  const folders = await checkFolders(from, to);
  const manifest = await readManifest(folders.from);
  checkManifest(manifest);
  const oldWorld = manifest.id ?? manifest.name ?? path.basename(folders.from);
  const id = wantedId ?? `${oldWorld}-reboot`;
  if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new ConversionError("badId", { id });

  const world = path.join(folders.to, id);
  try {
    return await convertCopy({ folders, manifest, oldWorld, id, world, keepBasics });
  } catch (err) {
    // The folder was empty before, so all of this is ours. The next try needs it empty again.
    await fs.rm(world, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
    throw err;
  }
}

async function convertCopy({ folders, manifest, oldWorld, id, world, keepBasics }) {
  const { version, assets, basicCards, passions } = await readSystem();
  const references = makeReferences({ systemId: SYSTEM_ID, assets, oldWorld, newWorld: id });
  const notes = new Notes();
  const names = await copyWorld(folders.from, world, notes);

  const databases = new Map();
  for (const name of names) {
    const onDamaged = (key) => notes.add("damagedRecord", { where: [name, key] });
    databases.set(name, await readRecords(path.join(world, name), onDamaged));
  }

  const actors = new Map();
  // Tokens stand for actors of the world; those of a scene in a compendium often for one that was archived with it.
  for (const name of names.toSorted((a, b) => (b === "data/actors") - (a === "data/actors")))
    for (const [key, actor] of databases.get(name))
      if (key.startsWith("!actors!") && !actors.has(actor._id)) actors.set(actor._id, actor);
  const findActor = (one) => actors.get(one);
  const context = { models: await loadModels(), references, notes, basicCards, passions, findActor };

  const gone = new Map();
  for (const [name, records] of databases) {
    const converted = convertRecords(records, context);
    for (const one of settleBasics(converted, { basicCards, keep: keepBasics, notes })) gone.set(...one);
    databases.set(name, converted);
  }
  for (const records of databases.values()) {
    if (gone.size) forgetCards(records, gone);
    giveDeltas(records, notes);
  }
  checkLinkedSides(databases.get("data/actors"), databases.get("data/scenes") ?? new Map(), notes);

  for (const [name, records] of databases) await writeRecords(path.join(world, name), records);
  // The last thing: without it Foundry sees no world, should the computer go off in the middle.
  const newManifest = convertManifest(manifest, { id, version, references });
  await fs.writeFile(path.join(world, "world.json"), `${JSON.stringify(newManifest, null, 2)}\n`);

  const documents = Object.fromEntries([...databases].map(([name, records]) => [name, records.size]));
  const reports = await writeReports(folders.to, { title: manifest.title ?? oldWorld, id, documents, notes });
  return { world, reports, documents, notes };
}
