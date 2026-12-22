/**
 * Enforces the layering described in docs/architecture.md.
 *
 * Each top-level folder of ./src may only import from the layers listed for it.
 * `rules` is the innermost layer and additionally must not touch any Foundry or
 * browser global, so that it stays unit-testable in plain Node.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "src");

/** layer -> layers it may import from (itself is always allowed) */
const ALLOWED = {
  rules: [],
  config: ["rules"],
  data: ["rules", "config"],
  scripting: ["rules", "config"],
  documents: ["rules", "config", "data", "scripting"],
  net: ["rules", "config", "data", "documents", "scripting"],
  apps: ["rules", "config", "data", "documents", "scripting", "net"],
};

const FORBIDDEN_IN_RULES =
  /(?<![\w.$])(foundry|game|CONFIG|CONST|Hooks|ui|canvas|Handlebars|document|window|globalThis)\s*[.[(]/;

async function* walk(dir) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (entry.name.endsWith(".mjs")) yield full;
  }
}

const stripComments = (code) => code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

const problems = [];
for await (const file of walk(SRC)) {
  const relFile = path.relative(SRC, file).replaceAll("\\", "/");
  const layer = relFile.includes("/") ? relFile.split("/")[0] : null; // null = entry point
  const code = stripComments(await fs.readFile(file, "utf8"));

  for (const match of code.matchAll(
    /(?:import|export)\s[^"';]*?from\s*["']([^"']+)["']|import\s*\(?\s*["']([^"']+)["']/g,
  )) {
    const spec = match[1] ?? match[2];
    if (!spec.startsWith(".")) {
      problems.push(`${relFile}: bare import "${spec}" — runtime code has no npm dependencies`);
      continue;
    }
    const target = path.relative(SRC, path.resolve(path.dirname(file), spec)).replaceAll("\\", "/");
    if (target.startsWith("..")) {
      problems.push(`${relFile}: import "${spec}" leaves src/`);
      continue;
    }
    const targetLayer = target.includes("/") ? target.split("/")[0] : null;
    if (layer === null || targetLayer === layer) continue;
    if (targetLayer === null) {
      problems.push(`${relFile}: imports the entry point`);
    } else if (!(ALLOWED[layer] ?? []).includes(targetLayer)) {
      problems.push(`${relFile}: layer "${layer}" may not import from "${targetLayer}" (${spec})`);
    }
  }

  if (layer === "rules") {
    code.split("\n").forEach((line, i) => {
      const hit = line.match(FORBIDDEN_IN_RULES);
      if (hit) problems.push(`${relFile}:${i + 1}: rules code must be pure, found global "${hit[1]}"`);
    });
  }
}

if (problems.length) {
  console.error(problems.join("\n"));
  console.error(`\n${problems.length} boundary violation(s). See docs/architecture.md.`);
  process.exit(1);
}
console.log("layer boundaries ok");
