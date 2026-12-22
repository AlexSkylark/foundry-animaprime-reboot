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
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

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

export async function extractPacks({ root = ROOT, from = path.join(ROOT, "dist", "packs") } = {}) {
  for (const name of await packNames(from)) {
    const dest = path.join(root, "packs-src", name);
    await fs.mkdir(dest, { recursive: true });
    await extractPack(path.join(from, name), dest, {
      log: false,
      omitVolatile: true,
      jsonOptions: { space: 2 },
      transformName: (doc) => `${slug(doc.name)}.json`,
    });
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
