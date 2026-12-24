import { describe, expect, it } from "vitest";
import { gapOf, isFresh, knownNames, matching } from "../../src/apps/trait-names.mjs";
import { TRAIT_NAMES } from "../../src/config/trait-names.mjs";
import { languages } from "./language.mjs";

const known = knownNames(["Alquimia", "alquímia ", "FISHING", "Trait", "Trait (2)", "Athletics: Running"], "Trait");
const names = (typed) => matching(known, typed).map(({ name }) => name);

describe("the names to choose from", () => {
  it("are those of the list, and each other one of the world once", () => {
    expect(Object.values(TRAIT_NAMES).flat()).toHaveLength(62);
    expect(known.filter(({ group }) => group === "world").map(({ name }) => name)).toEqual([
      ...["Alquimia", "Athletics: Running"],
    ]);
  });

  it("are found by any of their words, first those that begin so", () => {
    expect(names("vision")).toEqual(["Dark Vision", "Sharp Vision"]);
    expect(names("feats str")).toEqual(["Feats of Strength"]);
    expect(names("ma").slice(0, 2)).toEqual(["Masquerading", "Magitek Chemistry"]);
    expect(names("ma")).toContain("Animal Handling");
    expect(names("ATHLÉTICS")).toEqual(["Athletics: <sport>", "Athletics: Running"]);
    expect(names("")).toHaveLength(known.length);
  });

  it("are no more offered once one is written, nor when nothing fits", () => {
    expect([names("willpower"), names("Astrology")]).toEqual([[], []]);
  });

  it("have a word for each group in both languages", () => {
    for (const { ANIMAPRIME } of Object.values(languages))
      expect(Object.keys(ANIMAPRIME.TraitNames)).toEqual([...Object.keys(TRAIT_NAMES), "world", "Label"]);
  });
});

it("finds what is to be written over", () => {
  const name = "Streetwise (<city>)";
  expect(name.slice(...gapOf(name))).toBe("<city>");
  expect(gapOf("Fishing")).toBeNull();
  expect([isFresh("Trait (3)", "Trait"), isFresh("Traits", "Trait")]).toEqual([true, false]);
});
