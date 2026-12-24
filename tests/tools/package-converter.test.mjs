import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { packageConverter } from "../../tools/package-converter.mjs";
import { writeWorld } from "../convert-world/fixture.mjs";

// Outside of the project, where nothing can be found that is not in the package.
let folder;
beforeAll(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), "animaprime package "));
  await writeWorld(path.join(folder, "old world"));
  await packageConverter(path.join(folder, "converter"));
}, 60_000);
afterAll(() => fs.rm(folder, { recursive: true, force: true, maxRetries: 5 }));

describe("the converter for GMs", () => {
  it("runs with nothing but its folder and Node", async () => {
    const program = path.join(folder, "converter", "program", "tools", "convert-world", "index.mjs");
    const target = path.join(folder, "converted");
    await promisify(execFile)(process.execPath, [program, path.join(folder, "old world"), target], { cwd: folder });
    const made = await fs.readdir(target);
    expect(made).toEqual(expect.arrayContaining(["Conversion report.html", "Relatório da conversão.html"]));
    const world = made.find((name) => name.endsWith("-reboot"));
    const manifest = JSON.parse(await fs.readFile(path.join(target, world, "world.json"), "utf8"));
    expect(manifest.system).toBe("animaprime-reboot");
  }, 60_000);

  it("holds the guides and the files that start it, and nothing private", async () => {
    const files = await fs.readdir(path.join(folder, "converter"));
    expect(files.sort()).toEqual(["LEIAME.md", "README.md", "convert-world.cmd", "convert-world.sh", "program"]);
    const inside = await fs.readdir(path.join(folder, "converter", "program"));
    expect(inside.sort()).toEqual([
      ...["LICENSE", "assets", "lang", "node_modules", "package.json", "packs-src", "src", "tools"],
    ]);
  });
});
