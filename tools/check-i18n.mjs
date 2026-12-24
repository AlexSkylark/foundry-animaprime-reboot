/**
 * Localization checks:
 *  1. system.json lists every language file, and none has a key or a {placeholder} that lang/en.json does not know;
 *  2. the languages of the project have every text. Of the others, what is missing is only listed: Foundry shows it in English;
 *  3. every "ANIMAPRIME.*" key referenced in src/ and templates/ exists.
 *
 * Keys built dynamically (e.g. `ANIMAPRIME.Condition.${id}`) are recognised by
 * their literal prefix: the check passes if at least one key starts with it.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compareLanguage, compareManifest } from "./languages.mjs";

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

/** Kept complete by every change. Other languages follow when somebody translates (docs/translating.md). */
const COMPLETE = ["en", "pt-BR"];

const problems = [];
const langDir = path.join(ROOT, "lang");
const files = (await fs.readdir(langDir)).filter((f) => f.endsWith(".json"));
const readJson = async (file) => JSON.parse(await fs.readFile(file, "utf8"));
problems.push(...compareManifest((await readJson(path.join(ROOT, "system.json"))).languages, files));
const english = await readJson(path.join(langDir, "en.json"));
const base = flatten(english);
for (const file of files) {
  const language = path.basename(file, ".json");
  const { missing, wrong } = compareLanguage(language, english, await readJson(path.join(langDir, file)));
  problems.push(...wrong.map((what) => `${file}: ${what}`));
  const listed = missing.map((key) => `${file}: missing "${key}"`);
  if (COMPLETE.includes(language)) problems.push(...listed);
  else if (listed.length)
    console.warn(`${listed.join("\n")}\n${file}: ${listed.length} text(s) left, shown in English\n`);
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
