/**
 * Converts a world of the old system "animaprime" into one of this system.
 *
 *   node tools/convert-world/index.mjs <old world> <empty folder> [--id <id>] [--keep-basic-sets]
 *
 * The old world is only read. The new one and two reports, in English and Portuguese, are put into the other folder. What
 * is shown here are numbers alone; the names are in the reports.
 */
import path from "node:path";
import { parseArgs } from "node:util";
import { ConversionError } from "./files.mjs";
import { PARTS } from "./notes.mjs";
import { readTexts, say } from "./report.mjs";
import { convertWorld } from "./world.mjs";

const language = Intl.DateTimeFormat().resolvedOptions().locale.startsWith("pt") ? "pt-BR" : "en";
const texts = await readTexts(language);
const tell = (key, details) => say(texts.command[key], details);

function readCommand() {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: { id: { type: "string" }, "keep-basic-sets": { type: "boolean" }, help: { type: "boolean" } },
    });
    if (positionals.length === 2 && !values.help) return { values, positionals };
  } catch {
    // An option that does not exist: the explanation says which do.
  }
  return null;
}

const command = readCommand();
if (!command) {
  console.log(tell("usage"));
  process.exit(1);
}
const [from, to] = command.positionals;
try {
  console.log(tell("working"));
  const { values } = command;
  const { world, reports, notes } = await convertWorld({
    from,
    to,
    id: values.id,
    keepBasics: values["keep-basic-sets"],
  });
  for (const [part, kinds] of Object.entries(PARTS)) {
    const found = kinds.filter((kind) => notes.counts[kind]);
    if (found.length) console.log(`\n${texts.parts[part].title}`);
    for (const kind of found) console.log(`  ${notes.counts[kind]} × ${texts.kinds[kind].title}`);
  }
  console.log(`\n${tell("done", { world, id: path.basename(world), reports: reports.join("\n") })}`);
} catch (err) {
  const words = err instanceof ConversionError && texts.errors[err.code];
  console.error(words ? say(words, err.details) : `${tell("unexpected", { folder: to })}\n\n${err.stack}`);
  process.exitCode = 1;
}
