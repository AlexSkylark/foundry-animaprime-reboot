/** The report for the GM: a page for the browser in each language, next to the new world and not in it. */
import fs from "node:fs/promises";
import path from "node:path";
import { PARTS } from "./notes.mjs";

const LANGUAGES = { en: "Conversion report", "pt-BR": "Relatório da conversão" };

/** @param {"en"|"pt-BR"} language */
export const readTexts = async (language) =>
  JSON.parse(await fs.readFile(path.join(import.meta.dirname, "lang", `${language}.json`), "utf8"));

/** Puts the details into the words: "{was}" is replaced by `details.was`. */
export const say = (words, details = {}) =>
  words.replace(/\{(\w+)\}/g, (whole, name) => (name in details ? String(details[name]) : whole));

const escape = (text) =>
  text.replace(/[&<>"]/g, (one) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[one]);

const STYLE = `body { font: 1rem/1.5 system-ui, sans-serif; max-width: 60rem; margin: 2rem auto; padding: 0 1rem }
details { margin: 0.75rem 0 } summary { cursor: pointer; font-weight: 600 } li { overflow-wrap: anywhere }
span { white-space: pre-wrap } table { border-collapse: collapse } td, th { text-align: start; padding: 0.1rem 1rem 0.1rem 0 }`;

/** The details of an entry in words. */
function wordsOf(entry, texts) {
  const show = (value) => (typeof value === "string" ? value : JSON.stringify(value));
  const words = Object.fromEntries(Object.entries(entry).map(([name, value]) => [name, show(value)]));
  if ("field" in entry) words.field = texts.fields[entry.field] ?? entry.field;
  if ("slot" in entry) words.slot = texts.slots[entry.slot];
  if ("side" in entry) words.side = texts.sides[entry.side];
  for (const name of ["cards", "is"]) if (Array.isArray(entry[name])) words[name] = entry[name].join(", ");
  return words;
}

function kindToHtml(kind, notes, texts) {
  const { title, text, entry: pattern } = texts.kinds[kind];
  const heading = `${escape(title)}: ${notes.counts[kind]}`;
  const entries = notes.of(kind).map((entry) => {
    const place = `<b>${escape(entry.where.join(" › "))}</b>`;
    const detail = pattern && `<span>${escape(say(pattern, wordsOf(entry, texts)))}</span>`;
    return `<li>${[entry.where.length && place, detail].filter(Boolean).join(": ")}</li>`;
  });
  if (!text && !entries.length) return `<p>${heading}</p>`;
  const list = entries.length ? `<ul>${entries.join("\n")}</ul>` : "";
  return `<details><summary>${heading}</summary><p>${escape(text ?? "")}</p>${list}</details>`;
}

/**
 * @param {string} language
 * @param {object} texts  From `readTexts`.
 * @param {object} result
 * @param {string} result.title  Of the old world.
 * @param {string} result.id     Of the new one.
 * @param {Record<string, number>} result.documents  By database.
 * @param {import("./notes.mjs").Notes} result.notes
 */
export function toHtml(language, texts, { title, id, documents, notes }) {
  const { report } = texts;
  const parts = Object.entries(PARTS).map(([part, kinds]) => {
    const found = kinds.filter((kind) => notes.counts[kind]).map((kind) => kindToHtml(kind, notes, texts));
    return `<h2>${escape(texts.parts[part].title)}</h2>\n${found.join("\n") || `<p>${escape(report.nothing)}</p>`}`;
  });
  const rows = Object.entries(documents)
    .filter(([, count]) => count)
    .map(([database, count]) => `<tr><td>${escape(database)}</td><td>${count}</td></tr>`);
  const heading = escape(say(report.title, { title }));
  return `<!doctype html>
<html lang="${language}">
<head><meta charset="utf-8"><title>${heading}</title><style>${STYLE}</style></head>
<body>
<h1>${heading}</h1>
<p>${escape(say(report.intro, { id }))}</p>
${parts.join("\n")}
<h2>${escape(report.documents)}</h2>
<p>${escape(report.records)}</p>
<table><tr><th>${escape(report.database)}</th><th>${escape(report.count)}</th></tr>${rows.join("\n")}</table>
</body>
</html>
`;
}

/** @returns {Promise<string[]>} The files. */
export async function writeReports(folder, result) {
  const files = [];
  for (const [language, name] of Object.entries(LANGUAGES)) {
    const file = path.join(folder, `${name}.html`);
    await fs.writeFile(file, toHtml(language, await readTexts(language), result));
    files.push(file);
  }
  return files;
}
