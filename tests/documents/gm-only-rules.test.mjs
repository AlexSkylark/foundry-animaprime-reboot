import { readFileSync } from "node:fs";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

// Whoever makes the GM's client go by a field of `gmOnlyFields` has to ask first (WP-027b). `npm run lint` holds that.

const eslint = new ESLint();
async function complaints(code, filePath = "src/net/example.mjs") {
  const [{ messages }] = await eslint.lintText(`export default (${code});\n`, { filePath });
  expect(messages.filter((message) => message.fatal)).toEqual([]);
  return messages.filter(({ message }) => message.includes("trustedValue")).length;
}
const { documentTypes } = JSON.parse(readFileSync(new URL("../../system.json", import.meta.url), "utf8"));
const types = Object.values(documentTypes).flatMap(Object.values);
const fields = [...new Set(types.flatMap(({ gmOnlyFields = [] }) => gmOnlyFields))];

describe("a field that only a GM may write", () => {
  it.each(fields)("is not read without asking: %s", async (field) => {
    for (const code of [
      `(actor) => actor.system.${field}`,
      `(actor) => actor?._source.system.${field}`,
      `(system) => system.${field}`,
      `({ system: { ${field} } }) => ${field}`,
      `({ system: { ${field}: one = 1 } }) => one`,
      `(item) => { const { ${field} } = item.system; return ${field}; }`,
      `(item) => { const { cost, ${field} } = item._source.system; return cost + ${field}; }`,
      `(actor) => foundry.utils.getProperty(actor, "system.${field}")`,
    ])
      expect(await complaints(code), code).toBe(1);
  });

  it.each(["src/documents/units.mjs", "src/documents/new.mjs", "src/gm-actors.mjs"])("in %s too", async (file) => {
    expect(await complaints("(actor) => actor.system.category", file)).toBe(1);
  });

  it("may be written, asked for, and shown", async () => {
    expect(await complaints("(document) => ({ document, update: { 'system.category': 2 } })")).toBe(0);
    expect(await complaints("(actor, trustedValue) => trustedValue(actor, 'category')")).toBe(0);
    expect(await complaints("(system) => [system.turn, system.cost]")).toBe(0);
    expect(await complaints("(actor) => actor.system.category", "src/apps/example.mjs")).toBe(0);
  });
});
