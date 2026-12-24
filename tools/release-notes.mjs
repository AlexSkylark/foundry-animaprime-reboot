/** Prints what CHANGELOG.md says about the version in package.json; without an entry of its own, about what is not released. */
import fs from "node:fs/promises";
import path from "node:path";

/** @returns {string|null} The text below the heading of a version, up to the next one. */
export function notesOf(changelog, version) {
  const parts = changelog.split(/^## /m).slice(1);
  const part = parts.find((text) => text.split(/[\s—]/)[0].replace(/[[\]]/g, "") === version);
  return part ? part.slice(part.indexOf("\n")).trim() : null;
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const read = (file) => fs.readFile(path.join(import.meta.dirname, "..", file), "utf8");
  const [changelog, { version }] = [await read("CHANGELOG.md"), JSON.parse(await read("package.json"))];
  const isTag = process.env.GITHUB_REF_TYPE === "tag";
  const notes = notesOf(changelog, version) ?? (isTag ? null : notesOf(changelog, "Unreleased"));
  if (!notes) throw new Error(`CHANGELOG.md says nothing about ${version}`);
  console.log(notes);
}
