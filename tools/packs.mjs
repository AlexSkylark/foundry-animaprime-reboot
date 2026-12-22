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

export async function compilePacks({ root = ROOT, dist = path.join(ROOT, "dist") } = {}) {
  const src = path.join(root, "packs-src");
  for (const name of await packNames(src)) {
    const dest = path.join(dist, "packs", name);
    await fs.rm(dest, { recursive: true, force: true });
    await fs.mkdir(dest, { recursive: true });
    await compilePack(path.join(src, name), dest, { log: false });
    console.log(`pack compiled: ${name}`);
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
  if (command === "compile") await compilePacks();
  else if (command === "extract") await extractPacks(from ? { from: path.resolve(from) } : {});
  else {
    console.error("usage: node tools/packs.mjs <compile|extract> [from]");
    process.exit(1);
  }
}
