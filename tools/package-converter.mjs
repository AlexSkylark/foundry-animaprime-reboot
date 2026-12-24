/**
 * Puts the converter of old worlds (tools/convert-world) into a folder of its own, for GMs who do not have this project:
 * with the parts of src/ it reads, the names and cards it compares with, the database it needs, and a file to start it.
 *
 *   node tools/package-converter.mjs [folder]     otherwise dist-converter/animaprime-world-converter
 *
 * It runs on the Node inside of Foundry's own program, so nothing has to be installed (docs/adr/0010-converting-old-worlds.md).
 */
import * as esbuild from "esbuild";
import fs from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const TOOL = "tools/convert-world";
const DATABASE = "classic-level";
/** Read as files, besides the code. */
const READ = ["lang", "packs-src", "assets", `${TOOL}/lang`, "package.json", "LICENSE"];
/** Foundry does not run there. */
const LEFT_OUT = /[\\/](prebuilds[\\/]android-|deps[\\/]|src[\\/])/;

/** @returns {Promise<string[]>} The files the tool is made of, found as a bundler finds them. */
async function codeFiles() {
  const { metafile } = await esbuild.build({
    ...{ absWorkingDir: ROOT, entryPoints: [`${TOOL}/index.mjs`], outdir: "unused", external: [DATABASE] },
    ...{ bundle: true, write: false, metafile: true, format: "esm", platform: "node", logLevel: "error" },
  });
  return Object.keys(metafile.inputs);
}

/** @returns {Promise<Map<string, string>>} Where each npm package is that this one needs, itself included. */
async function packagesOf(name, from = ROOT, found = new Map()) {
  let folder = from;
  while (!(await fs.stat(path.join(folder, "node_modules", name)).catch(() => null))) {
    if (folder === path.dirname(folder)) throw new Error(`${name} is not installed`);
    folder = path.dirname(folder);
  }
  const place = path.join(folder, "node_modules", name);
  if (found.has(name)) {
    if (found.get(name) !== place) throw new Error(`two versions of ${name}: they do not fit into one folder`);
    return found;
  }
  found.set(name, place);
  const { dependencies = {} } = JSON.parse(await fs.readFile(path.join(place, "package.json"), "utf8"));
  for (const other of Object.keys(dependencies)) await packagesOf(other, place, found);
  return found;
}

/** @param {string} target  A folder that is made anew. */
export async function packageConverter(target) {
  await fs.rm(target, { recursive: true, force: true });
  const inside = path.join(target, "program");
  for (const file of [...(await codeFiles()), ...READ])
    await fs.cp(path.join(ROOT, file), path.join(inside, file), { recursive: true });
  for (const [name, place] of await packagesOf(DATABASE))
    await fs.cp(place, path.join(inside, "node_modules", name), {
      recursive: true,
      filter: (file) => !LEFT_OUT.test(path.relative(place, file).replace(/^/, path.sep)),
    });
  await fs.cp(path.join(import.meta.dirname, "converter-package"), target, { recursive: true });
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const target = path.resolve(process.argv[2] ?? path.join(ROOT, "dist-converter", "animaprime-world-converter"));
  await packageConverter(target);
  console.log(`packaged ${target}`);
}
