/**
 * Build script. Produces a self-contained system folder in ./dist:
 *
 *   dist/system.json        manifest (version injected from package.json)
 *   dist/animaprime.mjs     what every client loads, with the chunk it shares with gm.mjs
 *   dist/gm.mjs             what only the GM's client runs, loaded on demand
 *   dist/chunk-*.mjs        code that both use, so that it is there once; esbuild makes it
 *   dist/animaprime.css     single bundled stylesheet
 *   dist/templates|lang|assets   copied as-is
 *   dist/packs/<name>       LevelDB compendia compiled from ./packs-src
 *
 * Usage: node tools/build.mjs [--prod] [--watch] [--no-packs]
 * Env:   RELEASE_URL, RELEASE_MANIFEST_URL, RELEASE_DOWNLOAD_URL — written
 *        into the manifest as `url`, `manifest`, `download` when set.
 *
 * ./dist is what Foundry loads (see tools/link.mjs), so this script never
 * deletes the dist directory itself — only its contents.
 */
import * as esbuild from "esbuild";
import fs from "node:fs/promises";
import { watch } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compilePacks } from "./packs.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const args = new Set(process.argv.slice(2));
const PROD = args.has("--prod");
const WATCH = args.has("--watch");
const PACKS = !args.has("--no-packs");

const STATIC_DIRS = ["templates", "lang", "assets"];
const STATIC_FILES = ["LICENSE"];

const rel = (p) => path.relative(ROOT, p).replaceAll("\\", "/");

async function emptyDist() {
  await fs.mkdir(DIST, { recursive: true });
  for (const entry of await fs.readdir(DIST)) {
    // Packs are LevelDB folders that a running Foundry keeps locked; they are
    // replaced by compilePacks() instead of being deleted here.
    if (entry === "packs") continue;
    await fs.rm(path.join(DIST, entry), { recursive: true, force: true });
  }
}

async function writeManifest() {
  const pkg = JSON.parse(await fs.readFile(path.join(ROOT, "package.json"), "utf8"));
  const manifest = JSON.parse(await fs.readFile(path.join(ROOT, "system.json"), "utf8"));
  manifest.version = pkg.version;
  // Release builds get their public URLs from the environment (see
  // .github/workflows/release.yml); local builds carry none.
  const urls = { url: "RELEASE_URL", manifest: "RELEASE_MANIFEST_URL", download: "RELEASE_DOWNLOAD_URL" };
  for (const [key, variable] of Object.entries(urls)) {
    if (process.env[variable]) manifest[key] = process.env[variable];
  }
  await fs.writeFile(path.join(DIST, "system.json"), JSON.stringify(manifest, null, 2) + "\n");
}

async function copyStatic() {
  for (const dir of STATIC_DIRS) {
    const dest = path.join(DIST, dir);
    await fs.rm(dest, { recursive: true, force: true });
    await fs.cp(path.join(ROOT, dir), dest, { recursive: true });
  }
  for (const file of STATIC_FILES) {
    await fs.copyFile(path.join(ROOT, file), path.join(DIST, file));
  }
}

/** @returns {import("esbuild").BuildOptions} */
function bundleOptions() {
  return {
    absWorkingDir: ROOT,
    entryPoints: { animaprime: "src/animaprime.mjs", gm: "src/gm.mjs", "animaprime-css": "styles/animaprime.css" },
    entryNames: "[name]",
    outdir: DIST,
    outExtension: { ".js": ".mjs" },
    bundle: true,
    splitting: true,
    metafile: true,
    format: "esm",
    target: "es2023",
    minify: PROD,
    sourcemap: PROD ? false : "linked",
    legalComments: "none",
    // Asset URLs inside CSS are resolved by the browser relative to the
    // deployed stylesheet, not bundled.
    external: ["*.svg", "*.png", "*.webp", "*.jpg", "*.woff2"],
    logLevel: "info",
  };
}

/** The files an output loads as it starts, itself included. @returns {Set<string>} */
function loadedBy(outputs, file, found = new Set()) {
  if (found.has(file)) return found;
  found.add(file);
  for (const { path: next, kind } of outputs[file].imports)
    if (kind === "import-statement") loadedBy(outputs, next, found);
  return found;
}

/** What the budgets of docs/architecture.md §6 are about, in bytes. */
function measure({ outputs }) {
  const sum = (files) => [...files].reduce((bytes, file) => bytes + outputs[file].bytes, 0);
  const [entry, gm] = ["animaprime.mjs", "gm.mjs"].map((file) => loadedBy(outputs, `${rel(DIST)}/${file}`));
  return { everyone: sum(entry), gm: sum([...gm].filter((file) => !entry.has(file))) };
}

/** esbuild names the CSS entry after its key; give it the manifest's name. */
async function renameCss() {
  for (const ext of [".css", ".css.map"]) {
    const from = path.join(DIST, `animaprime-css${ext}`);
    try {
      let content = await fs.readFile(from, "utf8");
      content = content.replaceAll("animaprime-css.css", "animaprime.css");
      await fs.writeFile(path.join(DIST, `animaprime${ext}`), content);
      await fs.rm(from);
    } catch (err) {
      if (err.code !== "ENOENT") throw err;
    }
  }
}

async function buildOnce() {
  const started = performance.now();
  await emptyDist();
  await Promise.all([writeManifest(), copyStatic()]);
  const { metafile } = await esbuild.build(bundleOptions());
  await renameCss();
  if (PACKS) {
    try {
      await compilePacks({ root: ROOT, dist: DIST });
    } catch (err) {
      if (err.code !== "PACK_LOCKED") throw err;
      console.warn("! packs not rebuilt: the compendium databases are locked (is Foundry running a world?)");
    }
  }
  const { everyone, gm } = measure(metafile);
  const css = (await fs.stat(path.join(DIST, "animaprime.css"))).size;
  console.log(
    `built ${rel(DIST)} in ${Math.round(performance.now() - started)} ms` +
      ` — bytes of js for everyone ${everyone}, for the GM besides ${gm}; css ${css}`,
  );
}

async function watchMode() {
  await buildOnce();
  const ctx = await esbuild.context({
    ...bundleOptions(),
    plugins: [{ name: "rename-css", setup: (b) => b.onEnd(renameCss) }],
  });
  await ctx.watch();

  let timer = null;
  const recopy = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      try {
        await Promise.all([writeManifest(), copyStatic()]);
        console.log("static files copied");
      } catch (err) {
        console.error(err);
      }
    }, 100);
  };
  for (const dir of STATIC_DIRS) watch(path.join(ROOT, dir), { recursive: true }, recopy);
  watch(path.join(ROOT, "system.json"), recopy);
  console.log(
    "watching src/, styles/, templates/, lang/, assets/ … (packs are not watched; run `npm run packs:compile`)",
  );
}

await (WATCH ? watchMode() : buildOnce());
