/**
 * Links ./dist into a Foundry user-data folder so Foundry loads the dev build:
 *
 *   <dataPath>/Data/systems/animaprime-reboot  ->  ./dist
 *
 * The user-data folder comes from FOUNDRY_DATA_PATH or from ./foundry.config.json
 * ({ "dataPath": "C:/Users/me/AppData/Local/FoundryVTT" }, gitignored).
 *
 * On Windows this creates a directory junction, which needs no admin rights.
 * An existing real folder is never replaced; remove it yourself first.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const SYSTEM_ID = JSON.parse(await fs.readFile(path.join(ROOT, "system.json"), "utf8")).id;

async function readDataPath() {
  if (process.env.FOUNDRY_DATA_PATH) return process.env.FOUNDRY_DATA_PATH;
  try {
    const cfg = JSON.parse(await fs.readFile(path.join(ROOT, "foundry.config.json"), "utf8"));
    if (cfg.dataPath) return cfg.dataPath;
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  }
  return null;
}

const dataPath = await readDataPath();
if (!dataPath) {
  console.error(
    "No Foundry data path. Set FOUNDRY_DATA_PATH or copy foundry.config.example.json to foundry.config.json.",
  );
  process.exit(1);
}

const systemsDir = path.join(path.resolve(dataPath), "Data", "systems");
try {
  await fs.access(systemsDir);
} catch {
  console.error(`Not a Foundry user-data folder (missing ${systemsDir}).`);
  process.exit(1);
}

const target = path.join(systemsDir, SYSTEM_ID);
await fs.mkdir(DIST, { recursive: true });

const existing = await fs.lstat(target).catch(() => null);
if (existing?.isSymbolicLink()) {
  await fs.unlink(target);
} else if (existing) {
  console.error(`${target} already exists and is not a link. Move it away first (it may hold the legacy system).`);
  process.exit(1);
}

await fs.symlink(DIST, target, "junction");
console.log(`linked ${target} -> ${DIST}`);
