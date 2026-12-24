import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { THEMED, tinted, toneOf } from "../../src/apps/theme.mjs";

const USUAL = "#173e4b";
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

it("knows hue and strength of a colour", () => {
  const { hue, chroma } = toneOf("#ff0000");
  expect([hue.toFixed(1), chroma.toFixed(3)]).toEqual(["29.2", "0.258"]);
  expect(toneOf("#808080").chroma).toBeCloseTo(0, 4);
});

it("turns every colour in a value, and leaves the rest", () => {
  const value = tinted("linear-gradient(90deg, #234956, #143341)", USUAL, USUAL);
  expect(value).toBe(
    "linear-gradient(90deg, oklch(from #234956 l calc(c * 1.000) calc(h + 0.0)), oklch(from #143341 l calc(c * 1.000) calc(h + 0.0)))",
  );
  expect(tinted("#234956", "#777777", USUAL)).toContain("calc(c * 0.000)");
  expect(tinted("#234956", "#ff0000", USUAL)).toContain("calc(c * 1.800)");
});

it("names tokens that there are, and the usual colour is that of the band on a sheet", () => {
  const tokens = read("styles/tokens.css");
  for (const name of THEMED) expect(tokens).toContain(`${name}: `);
  expect(read("src/animaprime.mjs")).toContain(`const USUAL = "${USUAL}"`);
  expect(/--ap-fill-header: .*/.exec(tokens)[0]).toContain(USUAL);
});
