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

const percent = (pattern) => Number(tracker.match(pattern)[1]) / 100;
const tint = percent(/var\(--side\) ([\d.]+)%, var\(--ap-surface-base\)/);
const lift = percent(/var\(--ap-text-on-dark\) var\(--lift, ([\d.]+)%\)/);
/** What the main side has of its own when it acts, as its ground is brighter. */
const [, mainLift, mainShade] = tracker.match(
  /\.active\[data-tint="friendly"\] \{\s+--lift: ([\d.]+)%;\s+--shade: ([\d.]+);/,
);
const liftActing = percent(/--ground: var\(--side\);\s+--lift: ([\d.]+)%;/);
const lifted = (ground, share) => mix(colour("text-on-dark"), ground, share);

const SIDES = ["friendly", "allies", "hostile"];
/** What a row of the tracker can stand on: of a goal, and of the units of each side. */
const grounds = { goal: colour("surface-panel"), "goal, hover": lifted(colour("surface-panel"), lift) };
for (const side of SIDES) {
  const acting = colour(`side-${side}`);
  const isMain = side === "friendly";
  const rest = isMain ? colour("side-friendly-rest") : mix(acting, colour("surface-base"), tint);
  Object.assign(grounds, {
    [side]: rest,
    [`${side}, hover`]: lifted(rest, lift),
    [`${side}, acting`]: acting,
    [`${side}, acting, hover`]: lifted(acting, isMain ? Number(mainLift) / 100 : liftActing),
  });
}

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
  const [, faded] = tracker.match(/font-size: var\(--ap-box-sign\);\s+opacity: var\(--shade, ([\d.]+)\);/);
  const text = { numbers: colour("text-on-dark"), grey: colour("text-on-dark-muted") };
  for (const [name, ground] of Object.entries(grounds)) {
    for (const [kind, one] of Object.entries(text))
      expect(contrast(one, ground), `${kind} on ${name}`).toBeGreaterThanOrEqual(4.5);
    const shade = Number(name.startsWith("friendly, acting") ? mainShade : faded);
    expect(contrast(mix(text.grey, ground, shade), ground), `signs on ${name}`).toBeGreaterThanOrEqual(4.5);
    // The line between two rows is seen, and quieter than all of them.
    expect(contrast(colour("line-on-dark"), ground), `line on ${name}`).toBeGreaterThan(1.7);
    expect(contrast(colour("line-on-dark"), ground), `line on ${name}`).toBeLessThan(3);
  }
});

it("tells the sides apart, and who acts from who is only pointed at", () => {
  for (const [i, side] of SIDES.entries()) {
    const [rest, hover, acting, both] = ["", ", hover", ", acting", ", acting, hover"].map(
      (one) => grounds[side + one],
    );
    const next = SIDES[(i + 1) % SIDES.length];
    expect(distance(rest, grounds[next]), `${side} and ${next}`).toBeGreaterThan(5);
    expect(distance(acting, grounds[`${next}, acting`]), `${side} and ${next}, acting`).toBeGreaterThan(10);
    expect(distance(rest, acting), `${side}, acting`).toBeGreaterThan(5);
    expect(distance(hover, acting), `${side}, hover and acting`).toBeGreaterThan(4);
    expect(distance(rest, hover), `${side}, hover`).toBeGreaterThan(4);
    expect(distance(acting, both), `${side}, acting, hover`).toBeGreaterThan(1.5);
  }
});
