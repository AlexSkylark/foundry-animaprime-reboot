/**
 * Build script. Produces a self-contained system folder in ./dist:
 *
 *   dist/system.json        manifest (version injected from package.json)
 *   dist/animaprime.mjs     what every client loads, with the chunk it shares with gm.mjs
 *   dist/gm.mjs             what only the GM's client runs, loaded on demand
 *   dist/gm-*.mjs, scripted-action.mjs, aftermath.mjs   the same, loaded by gm.mjs when it needs them
 *   dist/animaprime.css     the stylesheet every client loads
 *   dist/windows/<name>.mjs|css   a window, loaded when it is first opened (ADR-0009)
 *   dist/chunk-*.mjs        code that several of them use, so that it is there once; esbuild makes it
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

/**
 * The windows by budget of docs/architecture.md §6: what a player can open, and the back office. `code` are files of
 * src/apps, `styles` files of styles/windows.
 */
const WINDOWS = {
  play: {
    code: [
      ...["character-sheet", "adversity-sheet", "ally-sheet", "vehicle-sheet", "goal-sheet", "brief-sheet"],
      ...["chat-card", "combat-tracker", "confirm-delete", "hotbar-row", "playing"],
    ],
    styles: ["unit-sheet", "small-sheet", "chat-card", "combat-tracker", "hotbar-row", "options-dialog"],
  },
  office: {
    code: ["gallery", "item-sheet", "card-cost", "script-editor"],
    styles: ["gallery", "office", "script-editor"],
  },
};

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
    entryPoints: [
      { in: "src/animaprime.mjs", out: "animaprime" },
      { in: "src/gm.mjs", out: "gm" },
      // gm.mjs loads these on demand. Named here, so that they keep their names and are measured.
      { in: "src/gm-actors.mjs", out: "gm-actors" },
      { in: "src/gm-fights.mjs", out: "gm-fights" },
      { in: "src/net/waiting-cards.mjs", out: "waiting-cards" },
      { in: "src/net/scripted-action.mjs", out: "scripted-action" },
      { in: "src/net/aftermath.mjs", out: "aftermath" },
      { in: "styles/animaprime.css", out: "animaprime" },
      ...Object.values(WINDOWS).flatMap(({ code, styles }) => [
        ...code.map((name) => ({ in: `src/apps/${name}.mjs`, out: `windows/${name}` })),
        ...styles.map((name) => ({ in: `styles/windows/${name}.css`, out: `windows/${name}` })),
      ]),
    ],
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

/** How much of these files is code of one folder, in bytes. */
const codeOf = (folder, outputs, files) =>
  [...files]
    .flatMap((file) => Object.entries(outputs[file].inputs))
    .reduce((bytes, [path, { bytesInOutput }]) => bytes + (path.startsWith(folder) ? bytesInOutput : 0), 0);

/** What the budgets of docs/architecture.md §6 are about, in bytes. */
function measure({ outputs }) {
  const sum = (files) => [...files].reduce((bytes, file) => bytes + outputs[file].bytes, 0);
  const startingWith = (names) => new Set(names.flatMap((name) => [...loadedBy(outputs, `${rel(DIST)}/${name}`)]));
  const everyone = startingWith(["animaprime.mjs"]);
  // Code of a player's window that the back office uses too is counted for the player.
  const besides = (names, known) => startingWith(names).difference(known);
  const modules = ({ code }) => code.map((name) => `windows/${name}.mjs`);
  const styles = ({ styles: names }) => sum(names.map((name) => `${rel(DIST)}/windows/${name}.css`));
  const { play, office } = WINDOWS;
  const played = besides(modules(play), everyone);
  const inOffice = besides(modules(office), everyone.union(played));
  // Scripting and the recommended cost have limits of their own, but share files with the views that show them.
  const scripting = codeOf("src/scripting/", outputs, inOffice);
  const onGM = besides(["gm.mjs"], everyone);
  const later = everyone.union(onGM);
  // It is there as soon as gm.mjs is, though gm.mjs does not wait for it.
  const onFights = besides(["gm-fights.mjs"], later);
  const scripts = besides(["scripted-action.mjs"], later.union(onFights));
  return {
    everyone: { js: sum(everyone), css: sum([`${rel(DIST)}/animaprime.css`]) },
    "the GM's queries": { js: sum(onGM) },
    "what looks after fights": { js: sum(onFights) },
    "cards that wait": { js: sum(besides(["waiting-cards.mjs"], later)) },
    "what looks after actors": { js: sum(besides(["gm-actors.mjs"], later)) },
    scripting: { js: sum(scripts) },
    "cards that fire": { js: sum(besides(["aftermath.mjs"], later.union(onFights).union(scripts))) },
    "the windows of a player": { js: sum(played), css: styles(play) },
    "the back office": { js: sum(inOffice) - scripting, css: styles(office) },
    "the recommended cost": { js: codeOf("src/scripting/cost/", outputs, inOffice) },
  };
}

async function buildOnce() {
  const started = performance.now();
  await emptyDist();
  await Promise.all([writeManifest(), copyStatic()]);
  const { metafile } = await esbuild.build(bundleOptions());
  if (PACKS) {
    try {
      await compilePacks({ root: ROOT, dist: DIST });
    } catch (err) {
      if (err.code !== "PACK_LOCKED") throw err;
      console.warn("! packs not rebuilt: the compendium databases are locked (is Foundry running a world?)");
    }
  }
  console.log(`built ${rel(DIST)} in ${Math.round(performance.now() - started)} ms. Bytes for`);
  for (const [whom, { js, css }] of Object.entries(measure(metafile)))
    console.log(`  ${whom}: js ${js}${css === undefined ? "" : `, css ${css}`}`);
}

async function watchMode() {
  await buildOnce();
  const ctx = await esbuild.context(bundleOptions());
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
