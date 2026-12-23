/**
 * Copying the old world. Nothing else opens a file of it, and here they are only read: LevelDB, which Foundry's databases
 * are, changes its files even when it is opened just to read. So databases are opened in the copy alone.
 */
import fs from "node:fs/promises";
import path from "node:path";

/** Stops the conversion. `code` names the words for the GM in lang/, with the details put in. */
export class ConversionError extends Error {
  constructor(code, details = {}, options = {}) {
    super(`${code} ${JSON.stringify(details)}`, options);
    this.code = code;
    this.details = details;
  }
}

const isInside = (folder, file) => {
  const relative = path.relative(folder, file);
  return relative === "" || !(relative.startsWith(`..${path.sep}`) || relative === ".." || path.isAbsolute(relative));
};

/** The real place of a folder that may not exist yet. */
async function realPlace(folder) {
  const missing = [];
  let known = path.resolve(folder);
  for (;;) {
    try {
      return path.join(await fs.realpath(known), ...missing);
    } catch (err) {
      const parent = path.dirname(known);
      if (err.code !== "ENOENT" || parent === known) throw err;
      missing.unshift(path.basename(known));
      known = parent;
    }
  }
}

/**
 * Makes sure that writing to `to` cannot touch anything that is there.
 * @returns {Promise<{ from: string, to: string }>} Their real places, links followed.
 */
export async function checkFolders(from, to) {
  const source = await fs.realpath(from).catch(() => {
    throw new ConversionError("noSource", { folder: from });
  });
  const target = await realPlace(to);
  if (isInside(source, target) || isInside(target, source)) throw new ConversionError("sameFolder");
  const existing = await fs.readdir(target).catch((err) => {
    if (err.code === "ENOENT") return [];
    throw new ConversionError("targetNotEmpty", { folder: to }, { cause: err });
  });
  if (existing.length) throw new ConversionError("targetNotEmpty", { folder: to });
  return { from: source, to: target };
}

/** @returns {Promise<object>} The manifest of the world in this folder. */
export async function readManifest(from) {
  try {
    return JSON.parse(await fs.readFile(path.join(from, "world.json"), "utf8"));
  } catch (err) {
    throw new ConversionError("noWorld", { folder: from }, { cause: err });
  }
}

/** Where databases are, one folder each. */
export const DATABASE_FOLDERS = ["data", "packs"];
/** LevelDB makes these itself, and holds the first while the database is open. */
const LOCK = "LOCK";
const NOT_COPIED = [LOCK, "LOG", "LOG.old"];

/**
 * @typedef {object} Listing
 * @property {{ file: string, size: number, time: number }[]} files  With "/" between folders, sorted.
 * @property {string[]} links      Links to somewhere else, which are not followed.
 * @property {string[]} databases  Folders that hold one.
 */

/** @returns {Promise<Listing>} */
async function list(root) {
  const listing = { files: [], links: [], databases: [] };
  const walk = async (folder) => {
    const entries = await fs.readdir(path.join(root, folder), { withFileTypes: true });
    const [parent, name, ...deeper] = folder.split("/");
    const isDatabase =
      DATABASE_FOLDERS.includes(parent) && name && !deeper.length && entries.some((one) => one.name === "CURRENT");
    if (isDatabase) listing.databases.push(folder);
    for (const entry of entries) {
      const file = folder ? `${folder}/${entry.name}` : entry.name;
      if (entry.isSymbolicLink()) listing.links.push(file);
      else if (entry.isDirectory()) await walk(file);
      else if (entry.isFile() && !(isDatabase && NOT_COPIED.includes(entry.name))) {
        const { size, mtimeMs } = await fs.stat(path.join(root, file));
        listing.files.push({ file, size, time: mtimeMs });
      }
    }
  };
  await walk("");
  listing.files.sort((a, b) => (a.file < b.file ? -1 : 1));
  return listing;
}

/** Foundry holds the lock file while the world is open. Windows tells, other systems do not. */
async function checkNotOpen(from, databases) {
  for (const database of databases) {
    try {
      await fs.readFile(path.join(from, database, LOCK));
    } catch (err) {
      if (err.code !== "ENOENT") throw new ConversionError("worldOpen", {}, { cause: err });
    }
  }
}

/**
 * Copies a world, all but its manifest and databases of Foundry 10 and older, which newer versions left lying around.
 * @param {string} from
 * @param {string} to
 * @param {import("./notes.mjs").Notes} notes
 * @returns {Promise<string[]>} The databases, as "data/actors".
 */
export async function copyWorld(from, to, notes) {
  const listing = await list(from);
  const { databases, links } = listing;
  if (!databases.includes("data/actors")) throw new ConversionError("tooOld");
  await checkNotOpen(from, databases);

  for (const file of links) notes.add("fileNotCopied", { where: [file] });
  for (const { file } of listing.files) {
    if (file === "world.json") continue;
    if (/^(data|packs)\/[^/]+\.db$/.test(file)) {
      const isLeftOver = databases.includes(file.slice(0, -".db".length));
      if (!isLeftOver) notes.add(file.startsWith("packs/") ? "packNotRead" : "fileNotCopied", { where: [file] });
      continue;
    }
    const copy = path.join(to, file);
    await fs.mkdir(path.dirname(copy), { recursive: true });
    await fs.copyFile(path.join(from, file), copy, fs.constants.COPYFILE_EXCL);
    // The copy of a write-protected file is protected too.
    await fs.chmod(copy, 0o666);
  }
  // A world in use changes, and the copy is then a mixture of before and after.
  if (JSON.stringify(await list(from)) !== JSON.stringify(listing)) throw new ConversionError("worldOpen");
  return databases;
}
