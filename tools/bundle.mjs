/**
 * What esbuild makes of src/ and styles/: the entry points, and one correction to the files it writes. Used by build.mjs and
 * by the test that loads the production files.
 */
import fs from "node:fs/promises";
import path from "node:path";

/**
 * The windows by budget of docs/architecture.md §6: what a player can open, and the back office. `code` are files of
 * src/apps, `styles` files of styles/windows.
 */
export const WINDOWS = {
  play: {
    code: [
      ...["unit-sheets", "small-sheets", "chat-card", "combat-tracker", "confirm-delete", "hotbar-row", "playing"],
    ],
    styles: ["unit-sheet", "small-sheet", "chat-card", "combat-tracker", "hotbar-row", "options-dialog"],
  },
  office: {
    code: [
      "gallery",
      "item-sheet",
      "card-cost",
      "card-text",
      "script-editor",
      "change-card",
      "free-roll",
      "neutral-sides",
      "theme",
    ],
    styles: ["gallery", "office", "script-editor"],
  },
};

/**
 * @param {{ root: string, dist: string, prod: boolean, isTrimmed?: boolean }} build  Absolute paths. A test asks for the files as
 *   esbuild makes them.
 * @returns {import("esbuild").BuildOptions}
 */
export function bundleOptions({ root, dist, prod, isTrimmed = true }) {
  return {
    absWorkingDir: root,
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
    outdir: dist,
    outExtension: { ".js": ".mjs" },
    bundle: true,
    splitting: true,
    metafile: true,
    format: "esm",
    target: "es2023",
    minify: prod,
    sourcemap: prod ? false : "linked",
    legalComments: "none",
    // Asset URLs inside CSS are resolved by the browser relative to the
    // deployed stylesheet, not bundled.
    external: ["*.svg", "*.png", "*.webp", "*.jpg", "*.woff2"],
    logLevel: "info",
    // The plugin writes the files.
    write: false,
    plugins: [writing({ root, isTrimmed })],
  };
}

/** The files an output loads as it starts, itself included. @returns {Set<string>} */
export function loadedBy(outputs, file, found = new Set()) {
  if (found.has(file)) return found;
  found.add(file);
  for (const { path: next, kind } of outputs[file].imports)
    if (kind === "import-statement") loadedBy(outputs, next, found);
  return found;
}

/**
 * The files in the order in which a browser runs them when it loads this one: what a file imports runs before it, in the
 * order of its import statements, and everything runs once.
 * @param {Record<string, string[]>} imports  Of each file, in the order of its statements.
 * @returns {string[]}
 */
export function orderOf(imports, file, seen = new Set()) {
  if (seen.has(file)) return [];
  seen.add(file);
  return [...imports[file].flatMap((next) => orderOf(imports, next, seen)), file];
}

/**
 * Which imports for nothing but the order can go. esbuild names in every entry point each file that is below it, also those
 * it takes nothing from: about 28 bytes each. One of them goes when both is true:
 * - everybody has loaded and run that file long before, with the entry. So nothing is fetched later than before;
 * - the order in which the files run stays the same without it, whatever is loaded already. That follows from what is below
 *   the file alone, and not from what the files do.
 * @param {Record<string, string[]>} imports  As for `orderOf`. What goes is taken out of it.
 * @param {(file: string, next: string) => boolean} isBare  Whether the statement names nothing it takes.
 * @param {string} entry
 * @returns {[file: string, next: string][]}
 */
export function dropNeedless(imports, isBare, entry) {
  const everybodys = new Set(orderOf(imports, entry));
  const dropped = [];
  for (const file of Object.keys(imports)) {
    if (everybodys.has(file)) continue;
    const before = orderOf(imports, file).join();
    for (const next of imports[file].filter((one) => everybodys.has(one) && isBare(file, one))) {
      const without = imports[file].filter((one) => one !== next);
      if (orderOf({ ...imports, [file]: without }, file).join() !== before) continue;
      imports[file] = without;
      dropped.push([file, next]);
    }
  }
  return dropped;
}

/** The import statements a file begins with. Between its own files esbuild writes no others than these two kinds. */
const HEAD = /^(?:\s*import\s*(?:\{[^}]*\}\s*from\s*)?"[^"]+";)*/;
const STATEMENT = /import\s*(\{[^}]*\}\s*from\s*)?"([^"]+)";/g;

/** Writes the files, without the imports that are for nothing, and corrects their sizes. */
function writing({ root, isTrimmed }) {
  const trim = ({ outputs }, contents) => {
    const isBare = new Set();
    const imports = {};
    for (const [file, text] of contents) {
      const pathOf = (relative) => path.posix.join(path.posix.dirname(file), relative);
      imports[file] = Array.from(HEAD.exec(text)[0].matchAll(STATEMENT), ([, names, from]) => {
        if (!names) isBare.add(`${file} ${pathOf(from)}`);
        return pathOf(from);
      });
      const known = outputs[file].imports.filter(({ kind }) => kind === "import-statement").map((one) => one.path);
      if (known.toSorted().join() !== imports[file].toSorted().join())
        throw new Error(`Imports of ${file} not understood`);
    }
    const entry = [...contents.keys()].find((file) => file.endsWith("/animaprime.mjs"));
    const dropped = dropNeedless(imports, (file, next) => isBare.has(`${file} ${next}`), entry);
    for (const [file, next] of dropped) {
      const isIt = (from) => path.posix.join(path.posix.dirname(file), from) === next;
      const [head] = HEAD.exec(contents.get(file));
      // Its line stays, empty, where files have lines: the source map counts them.
      const kept = head.replace(STATEMENT, (all, names, from) => (!names && isIt(from) ? "" : all));
      contents.set(file, kept + contents.get(file).slice(head.length));
      outputs[file].bytes = Buffer.byteLength(contents.get(file));
    }
  };
  return {
    name: "writing",
    setup(build) {
      build.onEnd(async ({ errors, metafile, outputFiles }) => {
        if (errors.length) return;
        const files = new Map(outputFiles.map((file) => [path.relative(root, file.path).replaceAll("\\", "/"), file]));
        const isCode = ([name]) => name.endsWith(".mjs");
        const contents = new Map([...files].filter(isCode).map(([name, { text }]) => [name, text]));
        if (isTrimmed) trim(metafile, contents);
        for (const [name, file] of files) {
          await fs.mkdir(path.dirname(file.path), { recursive: true });
          await fs.writeFile(file.path, contents.get(name) ?? file.contents);
        }
      });
    },
  };
}
