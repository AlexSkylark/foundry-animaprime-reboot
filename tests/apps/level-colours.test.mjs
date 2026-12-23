import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const read = (path) => readFileSync(new URL(`../../styles/${path}`, import.meta.url), "utf8");
const tokens = read("tokens.css");
const tracker = read("windows/combat-tracker.css");

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const colour = (name) => channels(tokens.match(new RegExp(`--ap-${name}: (#[0-9a-f]{6});`))[1]);
const mix = (a, b, share) => a.map((value, i) => value * share + b[i] * (1 - share));
const linear = (value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);

function contrast(...pair) {
  const [dark, light] = pair
    .map((rgb) => rgb.map(linear))
    .map(([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b)
    .sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

/** In OKLab, times 100: from about 9 on two colours are told apart at a glance. */
function distance(...pair) {
  const [a, b] = pair.map((rgb) => {
    const [red, green, blue] = rgb.map(linear);
    const l = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
    const m = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
    const s = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  });
  return 100 * Math.hypot(...a.map((value, i) => value - b[i]));
}

const levels = [0, 1, 2, 3, 4, 5].map((level) => colour(`level-${level}`));

const share = Number(tracker.match(/var\(--ap-selection\) (\d+)%, var\(--ap-surface-base\)/)[1]) / 100;
/** What a row of the tracker can stand on. */
const grounds = {
  panel: colour("surface-panel"),
  hover: colour("wound-empty"),
  acting: mix(colour("selection"), colour("surface-base"), share),
};

it("can read a name in the colour of its threat on every ground a row of the tracker has", () => {
  for (const [name, ground] of Object.entries(grounds))
    levels.forEach((level, i) => expect(contrast(level, ground), `level ${i} on ${name}`).toBeGreaterThanOrEqual(4.5));
  expect(contrast(levels[5], colour("surface-base")), "the box of the worst").toBeGreaterThanOrEqual(4.5);
});

it("keeps the three worst levels clearly apart", () => {
  expect(distance(levels[3], levels[4])).toBeGreaterThan(9);
  expect(distance(levels[4], levels[5])).toBeGreaterThan(9);
});

it("can read the numbers and the small grey text of a row, and see its signs, which alone are faded", () => {
  const [, faded] = tracker.match(/font-size: var\(--ap-box-sign\);\s+opacity: ([\d.]+);/);
  const text = { numbers: colour("text-on-dark"), grey: colour("text-on-dark-muted") };
  for (const [name, ground] of Object.entries(grounds)) {
    for (const [kind, one] of Object.entries(text))
      expect(contrast(one, ground), `${kind} on ${name}`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(mix(text.grey, ground, Number(faded)), ground), `signs on ${name}`).toBeGreaterThanOrEqual(3);
  }
  // The line between two rows is quieter than all of them.
  expect(contrast(colour("line-on-dark"), grounds.panel)).toBeLessThan(3);
});
