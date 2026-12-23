import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import * as esbuild from "esbuild";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bundleOptions, dropNeedless, orderOf } from "../../tools/bundle.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

describe("dropNeedless", () => {
  const drop = (imports, bare) =>
    dropNeedless(imports, (file, next) => bare.includes(`${file} ${next}`), "entry").map((pair) => pair.join(" "));

  it("drops what the entry has loaded and what runs at the same place without it", () => {
    const imports = { entry: ["a", "b"], a: [], b: ["a"], window: ["b", "a"] };
    expect(drop(imports, ["window a"])).toEqual(["window a"]);
    expect(imports.window).toEqual(["b"]);
  });

  it("keeps what would run later, or never, what is not loaded yet, what is taken from, and the entry's own", () => {
    expect(drop({ entry: ["a", "b"], a: [], b: ["a"], c: ["a"], window: ["a", "c"] }, ["window a"])).toEqual([
      "window a",
    ]);
    const other = { a: [], b: ["a"], x: [], own: ["x"] };
    expect(drop({ ...other, entry: ["x", "b"], window: ["x", "b"] }, ["window x"])).toEqual([]);
    expect(drop({ ...other, entry: ["b", "x"], c: ["x", "a"], window: ["a", "c"] }, ["window a"])).toEqual([]);
    expect(drop({ ...other, entry: [], window: ["own", "x"] }, ["window x"])).toEqual([]);
    expect(drop({ ...other, entry: ["b"], window: ["b", "a"] }, [])).toEqual([]);
    expect(drop({ ...other, entry: ["b", "a"] }, ["entry a"])).toEqual([]);
  });

  it("knows the order: what is imported first, everything once", () => {
    expect(orderOf({ a: ["b", "c"], b: ["d"], c: ["d"], d: [] }, "a")).toEqual(["d", "b", "c", "a"]);
  });
});

/**
 * Loads files in a Node of its own, one after the other, as the browser does with the entry and then a window. Of Foundry
 * there is something that can be asked, called and extended. Prints which files ran, in their order, and what the last one
 * gives to others.
 */
const LOADER = `
  const anything = () => new Proxy(class {}, {
    get: (target, key) => key === "prototype" ? target.prototype : key === Symbol.toPrimitive ? () => "" :
      key === Symbol.iterator ? () => [][Symbol.iterator]() : (target[key] ??= anything()),
    apply: () => anything(),
  });
  for (const name of ["foundry", "Hooks", "CONFIG", "CONST", "game", "ui", "canvas", "Handlebars", "document", "window"])
    globalThis[name] = anything();
  globalThis.ran = [];
  let last;
  for (const url of process.argv.slice(1)) last = await import(url);
  console.log(JSON.stringify({ ran, gives: Object.entries(last).map(([name, value]) => name + " " + typeof value) }));
  process.exit(0);
`;

describe.each([
  ["production", true],
  ["development", false],
])("the files of a %s build", (_name, prod) => {
  const folders = {};
  /** Of each file, relative to its folder. */
  const files = {};

  beforeAll(async () => {
    for (const isTrimmed of [false, true]) {
      const dist = mkdtempSync(path.join(tmpdir(), "animaprime-"));
      folders[isTrimmed] = dist;
      const options = { ...bundleOptions({ root: ROOT, dist, prod, isTrimmed }), logLevel: "silent" };
      const { metafile } = await esbuild.build(options);
      files[isTrimmed] = readdirSync(dist, { recursive: true, withFileTypes: true })
        .filter((one) => one.isFile() && one.name.endsWith(".mjs"))
        .map((one) => path.relative(dist, path.join(one.parentPath, one.name)).replaceAll("\\", "/"));
      // The sizes that the budgets are measured with.
      for (const [name, { bytes }] of Object.entries(metafile.outputs))
        if (!name.endsWith(".map")) expect(readFileSync(path.resolve(ROOT, name)).length).toBe(bytes);
    }
  }, 60_000);
  afterAll(() => Object.values(folders).forEach((folder) => rmSync(folder, { recursive: true, force: true })));

  const textOf = (isTrimmed, file) => readFileSync(path.join(folders[isTrimmed], file), "utf8");

  it("are the same but for imports that name nothing, which are fewer", () => {
    expect(files[true].toSorted()).toEqual(files[false].toSorted());
    const bare = /import\s*"[^"]+";/g;
    const count = (isTrimmed) => files[isTrimmed].flatMap((file) => textOf(isTrimmed, file).match(bare) ?? []).length;
    for (const file of files[true]) {
      const [without, all] = [true, false].map((isTrimmed) => textOf(isTrimmed, file));
      expect(without.replace(bare, "")).toBe(all.replace(bare, ""));
      // The source map counts lines.
      expect(without.split("\n").length).toBe(all.split("\n").length);
    }
    expect(count(true)).toBeLessThan(count(false) / 2);
  });

  it("run in the same order after the entry, all of them, and give what they gave", async () => {
    const starts = files[true].filter((file) => !file.includes("chunk-"));
    for (const isTrimmed of [false, true])
      for (const file of files[isTrimmed])
        writeFileSync(
          path.join(folders[isTrimmed], file),
          `${textOf(isTrimmed, file)}\n;globalThis.ran.push(${JSON.stringify(file)});`,
        );
    const load = async (isTrimmed, names) => {
      const urls = names.map((name) => pathToFileURL(path.join(folders[isTrimmed], name)).href);
      const { stdout } = await promisify(execFile)(process.execPath, [
        "--input-type=module",
        "-e",
        LOADER,
        "--",
        ...urls,
      ]);
      return JSON.parse(stdout);
    };
    const ways = [
      ...starts.map((file) => [...new Set(["animaprime.mjs", file])]),
      // Many of them, one after the other.
      ["animaprime.mjs", ...starts.filter((file) => file !== "animaprime.mjs")],
      ["animaprime.mjs", ...starts.filter((file) => file !== "animaprime.mjs").toReversed()],
    ];
    expect(ways.length).toBeGreaterThan(15);
    const seen = await Promise.all(ways.map((way) => Promise.all([load(true, way), load(false, way)])));
    for (const [i, [trimmed, plain]] of seen.entries()) {
      expect(trimmed, ways[i].join()).toEqual(plain);
      expect(trimmed.ran).toEqual(expect.arrayContaining(ways[i]));
      expect(trimmed.gives.filter((one) => one.endsWith("undefined"))).toEqual([]);
    }
  }, 60_000);
});
