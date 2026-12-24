import { describe, expect, it } from "vitest";
import { compareLanguage, compareManifest, pluralForms } from "../../tools/languages.mjs";

const BASE = {
  A: { hit: "{who} hits", dice: { one: "{count} die", other: "{count} dice" }, other: "Others", friend: "Friend" },
};
const compare = (language, a) => compareLanguage(language, BASE, { A: a });
const FULL = { hit: "{who} x", dice: { one: "x", other: "{count} x" }, other: "x", friend: "x" };

describe("a language", () => {
  it("is complete with every text, and the forms of the plural it uses itself", () => {
    expect(compare("de", FULL)).toEqual({ missing: [], wrong: [] });
    expect(pluralForms("ja")).toEqual(["other"]);
    expect(compare("ja", { ...FULL, dice: { other: "{count}" } })).toEqual({ missing: [], wrong: [] });
    expect(compare("pl", FULL).missing).toEqual(["A.dice.few", "A.dice.many"]);
  });

  it("is told what is missing, a whole group as one", () => {
    expect(compare("de", { hit: "x", other: "x" })).toEqual({ missing: ["A.dice", "A.friend"], wrong: [] });
  });

  it("may use nothing that the code does not know", () => {
    expect(compare("de", { ...FULL, hit: "{wer} x", more: "x" }).wrong).toEqual([
      '"A.more" is not in en.json',
      '"A.hit" has an unknown {wer}',
    ]);
    expect(compare("de", { ...FULL, dice: { other: "x", one: "x", ones: "x" } }).wrong).toHaveLength(1);
    expect(compare("de", { ...FULL, hit: { other: "x" }, dice: "x" }).wrong).toHaveLength(2);
    // "whose" is offered wherever "who" is.
    expect(compare("de", { ...FULL, hit: "x {whose}" }).wrong).toEqual([]);
  });
});

describe("the manifest", () => {
  it("names each file after its language", () => {
    const entry = (lang, path = `lang/${lang}.json`) => ({ lang, path });
    expect(compareManifest([entry("en"), entry("de")], ["en.json", "de.json"])).toEqual([]);
    expect(compareManifest([entry("en")], ["en.json", "de.json"])).toHaveLength(1);
    expect(compareManifest([entry("en"), entry("de")], ["en.json"])).toHaveLength(1);
    expect(compareManifest([entry("en", "lang/x.json")], ["x.json"])).toHaveLength(1);
  });
});
