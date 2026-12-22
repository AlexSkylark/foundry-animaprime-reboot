/**
 * Localization checks:
 *  1. every language file has exactly the same keys as lang/en.json;
 *  2. every "ANIMAPRIME.*" key referenced in src/ and templates/ exists.
 *
 * Keys built dynamically (e.g. `ANIMAPRIME.Condition.${id}`) are recognised by
 * their literal prefix: the check passes if at least one key starts with it.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function flatten(obj, prefix = "", out = new Set()) {
  for (const [key, value] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object") flatten(value, full, out);
    else out.add(full);
  }
  return out;
}

async function* walk(dir, exts) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full, exts);
    else if (exts.some((e) => entry.name.endsWith(e))) yield full;
  }
}

const problems = [];
const langDir = path.join(ROOT, "lang");
const files = (await fs.readdir(langDir)).filter((f) => f.endsWith(".json"));
const keysByLang = {};
for (const file of files) {
  keysByLang[file] = flatten(JSON.parse(await fs.readFile(path.join(langDir, file), "utf8")));
}
const base = keysByLang["en.json"];
for (const [file, keys] of Object.entries(keysByLang)) {
  if (file === "en.json") continue;
  for (const key of base) if (!keys.has(key)) problems.push(`${file}: missing "${key}"`);
  for (const key of keys) if (!base.has(key)) problems.push(`${file}: extra key "${key}" not in en.json`);
}

const baseList = [...base];
for (const dir of ["src", "templates"]) {
  for await (const file of walk(path.join(ROOT, dir), [".mjs", ".hbs"])) {
    const text = await fs.readFile(file, "utf8");
    for (const [ref] of text.matchAll(/ANIMAPRIME(?:\.[A-Za-z0-9_-]+)+\.?/g)) {
      const ok = ref.endsWith(".")
        ? baseList.some((k) => k.startsWith(ref))
        : base.has(ref) || baseList.some((k) => k.startsWith(ref + "."));
      if (!ok) problems.push(`${path.relative(ROOT, file).replaceAll("\\", "/")}: unknown key "${ref}"`);
    }
  }
}

if (problems.length) {
  console.error(problems.join("\n"));
  console.error(`\n${problems.length} localization problem(s).`);
  process.exit(1);
}
console.log(`i18n ok — ${base.size} keys × ${files.length} languages`);
