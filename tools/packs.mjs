/**
 * Compendium pack tooling.
 *
 * Source of truth is ./packs-src/<pack>/*.json (one document per file, with the
 * `_key` field the Foundry CLI requires). The LevelDB folders Foundry reads are
 * build artifacts in ./dist/packs and are never committed.
 *
 *   node tools/packs.mjs compile            packs-src -> dist/packs
 *   node tools/packs.mjs extract [from]     dist/packs (or <from>) -> packs-src
 *
 * `extract` is for pulling back edits made inside Foundry. Close the world
 * first: LevelDB allows a single process at a time.
 */
import { compilePack, extractPack } from "@foundryvtt/foundryvtt-cli";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { SYSTEM_ID } from "../src/config/constants.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function packNames(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  return entries.filter((e) => e.isDirectory()).map((e) => e.name);
}

// Compiled here first: same volume as dist/packs, so a rename can move it there, but outside it.
const STAGING = ".packs-build";
// What Windows reports when renaming a folder that has open files inside.
const LOCK_CODES = new Set(["EPERM", "EBUSY", "EACCES"]);

/**
 * Replace a live pack with a freshly compiled one. The live folder is only ever renamed as a whole, never
 * deleted in place: while Foundry holds it open the rename fails and leaves it untouched.
 */
async function swapPack(fresh, dest, old) {
  let hadOld = true;
  try {
    await fs.rename(dest, old);
  } catch (err) {
    if (LOCK_CODES.has(err.code)) {
      const message = `${dest} is locked (is Foundry running a world?)`;
      throw Object.assign(new Error(message, { cause: err }), { code: "PACK_LOCKED" });
    }
    if (err.code !== "ENOENT") throw err;
    hadOld = false;
  }
  try {
    await fs.rename(fresh, dest);
  } catch (err) {
    if (hadOld) await fs.rename(old, dest);
    throw err;
  }
}

export async function compilePacks({ root = ROOT, dist = path.join(ROOT, "dist") } = {}) {
  const src = path.join(root, "packs-src");
  const staging = path.join(dist, STAGING);
  const removeStaging = () => fs.rm(staging, { recursive: true, force: true });
  await removeStaging();
  await fs.mkdir(path.join(dist, "packs"), { recursive: true });
  try {
    for (const name of await packNames(src)) {
      const fresh = path.join(staging, name);
      await compilePack(path.join(src, name), fresh, { log: false });
      await swapPack(fresh, path.join(dist, "packs", name), path.join(staging, `${name}.old`));
      console.log(`pack compiled: ${name}`);
    }
  } finally {
    // The CLI leaves its database open when a source file fails to compile, and Windows cannot delete open
    // files. That must not replace the compile error; the next run removes what is left.
    await removeStaging().catch((err) => console.warn(`! could not remove ${staging}: ${err.code}`));
  }
}

const slug = (s) =>
  s
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-");

/**
 * Forget the world a document was edited in: its name, its users, the documents there it came from. Also in what the
 * document contains. Flags of other packages may hold anything and mean nothing without them, so they go too.
 * @param {Set<string>} dropped  Collects the scopes of the flags left out.
 */
function forgetWorld(doc, dropped) {
  if ("ownership" in doc) doc.ownership = { default: 0 };
  if (doc._stats) {
    Object.assign(doc._stats, {
      exportSource: null,
      lastModifiedBy: null,
      compendiumSource: null,
      duplicateSource: null,
    });
  }
  for (const scope of Object.keys(doc.flags ?? {})) {
    if (scope === SYSTEM_ID) continue;
    delete doc.flags[scope];
    dropped.add(scope);
  }
  // Where an effect came from. Only a relative reference and one into our own packs mean something elsewhere.
  if (doc.origin && !doc.origin.startsWith(".") && !doc.origin.startsWith(`Compendium.${SYSTEM_ID}.`))
    doc.origin = null;
  // The fight an effect began in, and the user who made a macro or drawing.
  if (doc.start) doc.start = null;
  delete doc.author;
  const contained = Object.values(doc).filter(Array.isArray).flat();
  for (const inner of [...contained, doc.delta]) {
    if (inner && typeof inner === "object") forgetWorld(inner, dropped);
  }
}

// A picture in a world's folder or a link into a world's compendium: also broken for everyone else.
const POINTS_INTO_WORLD = /\bworlds\/[^\s"'/\\<>]+\/|\bCompendium\.world\./;
// Changes to these alone are not worth a new file.
const VOLATILE = ["createdTime", "modifiedTime", "systemVersion", "coreVersion"];

/** The key goes next to the id, as in the files that are there: the CLI puts it last. */
const toJson = ({ _id, _key, ...doc }) => `${JSON.stringify({ _id, _key, ...doc }, null, 2)}\n`;

function withoutVolatile(doc) {
  const copy = structuredClone(doc);
  for (const field of VOLATILE) delete copy._stats?.[field];
  return copy;
}

/** The documents of a compiled pack, cleaned. */
async function readPack(from, name, empty) {
  const docs = [];
  const dropped = new Set();
  await extractPack(path.join(from, name), empty, {
    // Returning false keeps the CLI from writing the document itself: it cannot tell two cards of one name apart.
    transformEntry: (doc) => {
      forgetWorld(doc, dropped);
      docs.push(doc);
      return false;
    },
  });
  if (dropped.size) console.warn(`! ${name}: left out the flags of ${[...dropped].join(", ")}`);
  const pointing = docs.filter((doc) => POINTS_INTO_WORLD.test(JSON.stringify(doc)));
  if (pointing.length) {
    const cards = pointing.map((doc) => `"${doc.name}" (${doc._id})`).join(", ");
    throw new Error(`nothing extracted: in ${name}, a picture or link points into a world: ${cards}`);
  }
  return docs;
}

/**
 * What to write and delete in the folder of a pack. A file is named after its card, with the id when the name gives
 * nothing to write or is taken. A card that got another name leaves its old file, which is known by the id inside.
 */
async function planPack(dest, docs) {
  const entries = await fs.readdir(dest, { withFileTypes: true }).catch((err) => {
    if (err.code === "ENOENT") return [];
    throw err;
  });
  const existing = new Map();
  for (const entry of entries.filter((e) => e.isFile() && e.name.endsWith(".json"))) {
    const file = path.join(dest, entry.name);
    try {
      existing.set(entry.name, JSON.parse(await fs.readFile(file, "utf8")));
    } catch (err) {
      throw new Error(`nothing extracted: cannot read ${file}`, { cause: err });
    }
  }

  const keys = new Set(docs.map((doc) => doc._key));
  const orphans = [...existing].filter(([, doc]) => !keys.has(doc._key)).map(([file]) => file);
  const wanted = docs.map((doc) => slug(doc.name ?? ""));
  const write = new Map();
  for (const [i, doc] of docs.entries()) {
    const base = wanted[i];
    const isTaken = wanted.filter((other) => other === base).length > 1 || orphans.includes(`${base}.json`);
    const file = `${[base, (!base || isTaken) && doc._id].filter(Boolean).join("-")}.json`;
    if (write.has(file) || orphans.includes(file)) throw new Error(`nothing extracted: two documents for ${file}`);
    write.set(file, doc);
  }
  const renamed = [...existing.keys()].filter((file) => !write.has(file) && !orphans.includes(file));
  for (const [file, doc] of write) {
    if (existing.has(file) && isDeepStrictEqual(withoutVolatile(existing.get(file)), withoutVolatile(doc)))
      write.delete(file);
  }
  return { write, renamed, orphans };
}

/** Everything is read and checked before the first file is written. */
export async function extractPacks({ root = ROOT, from = path.join(ROOT, "dist", "packs") } = {}) {
  const plans = [];
  const empty = await fs.mkdtemp(path.join(os.tmpdir(), "animaprime-extract-"));
  try {
    for (const name of await packNames(from)) {
      const dest = path.join(root, "packs-src", name);
      plans.push({ name, dest, ...(await planPack(dest, await readPack(from, name, empty))) });
    }
  } finally {
    await fs.rm(empty, { recursive: true, force: true });
  }
  for (const { name, dest, write, renamed, orphans } of plans) {
    await fs.mkdir(dest, { recursive: true });
    for (const [file, doc] of write) await fs.writeFile(path.join(dest, file), toJson(doc));
    for (const file of renamed) await fs.rm(path.join(dest, file));
    for (const file of orphans) {
      console.warn(`! ${name}/${file} is not in the pack any more: delete the file if that is meant`);
    }
    console.log(`pack extracted: ${name}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, from] = process.argv.slice(2);
  if (command === "compile") {
    await compilePacks().catch((err) => {
      if (err.code !== "PACK_LOCKED") throw err;
      console.error(`! packs not rebuilt: ${err.message}`);
      process.exitCode = 1;
    });
  } else if (command === "extract") await extractPacks(from ? { from: path.resolve(from) } : {});
  else {
    console.error("usage: node tools/packs.mjs <compile|extract> [from]");
    process.exit(1);
  }
}
