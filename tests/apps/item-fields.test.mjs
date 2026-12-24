import { describe, expect, it } from "vitest";
import { NOT_IN_ROWS, PATHS, factsOf, faceView, fieldRows, nextGain } from "../../src/apps/item-fields.mjs";
import { languages, sayIn } from "./language.mjs";
import { TYPES, fieldAtOf, makeItem, pathsOf } from "./item-models.mjs";

const rowsOf = (type, isGM = true, say = sayIn("en")) => fieldRows(fieldAtOf(makeItem(type)), isGM, say);
const shown = (...args) => rowsOf(...args).flatMap(({ fields }) => fields);
const pathsShown = (...args) => shown(...args).map(({ path }) => path);

it.each(TYPES)("can change every field of the model of %s, or says why not", (type) => {
  const paths = pathsShown(type);
  const isTold = (path) => paths.includes(path) || path in NOT_IN_ROWS;
  expect(pathsOf(makeItem(type), isTold).filter((path) => !isTold(path))).toEqual([]);
  expect(paths[0]).toBe("name");
});

it("names no field that no model has", () => {
  const known = ["name", ...TYPES.flatMap((type) => pathsOf(makeItem(type), (path) => PATHS.includes(path)))];
  expect(PATHS.filter((path) => !known.includes(path))).toEqual([]);
});

it("gives a player no field that only the GM may write", () => {
  for (const type of TYPES) expect(pathsShown(type, false)).not.toContain("system.raisesFallen");
  expect(pathsShown("power", true)).toContain("system.raisesFallen");
});

it("lets the text of the automation stand below the boxes it is for, for the GM alone", () => {
  const offered = (type, isGM) => shown(type, isGM).flatMap(({ path, hasProposal }) => (hasProposal ? [path] : []));
  expect(offered("power", true)).toEqual(["system.effect", "system.additionalEffect"]);
  expect(offered("strike", true)).toEqual(["system.additionalEffect"]);
  for (const type of TYPES) expect(offered(type, false)).toEqual([]);
  expect([offered("skill", true), offered("resistance", true)]).toEqual([[], []]);
});

it("draws every kind of field as what it is", () => {
  const kinds = Object.fromEntries(
    [...shown("maneuver"), ...shown("strike"), ...shown("boost")].map(({ path, is }) => [path, Object.keys(is)[0]]),
  );
  expect(kinds).toMatchObject({
    ...{ name: "text", "system.cost": "number", "system.description": "long", "system.gain": "faces" },
    ...{ "system.range": "choice", "system.useLimit.per": "choice", "system.useLimit.times": "number" },
    ...{ "system.actionTypes": "set", "system.basic": "tick", "system.roll": "text" },
  });
});

describe.each(Object.keys(languages))("in %s", (language) => {
  const say = sayIn(language);

  it("has a word for everything it shows", () => {
    for (const type of TYPES) {
      const item = makeItem(type, {
        system: { basic: true, key: "K", useLimit: { times: 2, per: "round" }, rating: 3 },
      });
      for (const { label } of shown(type, true, say)) expect(label).toBeTruthy();
      expect(factsOf(type, item._source.system, say).length).toBeGreaterThan(0);
    }
  });

  it("says the face and what it gives", () => {
    const labels = [0, 1, 2].map((gain) => faceView(6, gain, say).label);
    expect(new Set(labels).size).toBe(3);
    for (const label of labels) expect(label).toContain("6");
  });
});

it("says and asks the level of a trait, and the rating of a resistance", () => {
  const say = sayIn("en");
  expect(factsOf("skill", { rating: 3 }, say)).toEqual([{ label: "Level", text: "+1" }]);
  expect(factsOf("resistance", { rating: 3 }, say)).toEqual([{ label: "Rating", text: "3" }]);
  const labelOf = (type) => {
    const rows = fieldRows(fieldAtOf(makeItem(type)), true, say, type);
    return rows.flatMap(({ fields }) => fields).find(({ id }) => id === "rating").label;
  };
  expect([labelOf("skill"), labelOf("resistance")]).toEqual(["Level", "Rating"]);
});

it("turns a face from nothing to strike, to charge and back", () => {
  const seen = [0, 1, 2].map((gain) => [faceView(1, gain, sayIn("en")).gain, nextGain(gain)]);
  expect(seen).toEqual([
    ["nothing", 1],
    ["strike", 2],
    ["charge", 0],
  ]);
});
