/**
 * Runs Vitest from the canonical spelling of the project folder. Extra arguments are passed on.
 *
 * On Windows a shell may report the drive in lower case ("e:\"). Vitest then loads its own modules under two different
 * paths, and every test file fails with "failed to find the current suite". Setting `root` in the config is too late.
 */
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import path from "node:path";

const root = realpathSync.native(path.resolve(import.meta.dirname, ".."));
const vitest = path.join(root, "node_modules", "vitest", "vitest.mjs");
const { status } = spawnSync(process.execPath, [vitest, "run", ...process.argv.slice(2)], {
  cwd: root,
  stdio: "inherit",
});
process.exit(status ?? 1);
