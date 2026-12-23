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

const lift = Number(tracker.match(/var\(--ap-text-on-dark\) ([\d.]+)%, var\(--rest/)[1]) / 100;
const lifted = (ground) => mix(colour("text-on-dark"), ground, lift);

const SIDES = ["friendly", "allies", "hostile"];
const queue = colour("side-none-rest");
/** What a row of the tracker can stand on: of a goal, of a turn that is over, and of the units of each side. */
const grounds = {
  goal: colour("surface-panel"),
  "goal, hover": lifted(colour("surface-panel")),
  queue,
  "queue, hover": lifted(queue),
};
for (const side of SIDES) {
  const rest = colour(`side-${side}-rest`);
  Object.assign(grounds, {
    [side]: rest,
    [`${side}, hover`]: lifted(rest),
  });
}

it("can read the lower line in the colour of its threat on every ground a row of the tracker has", () => {
  for (const [name, ground] of Object.entries(grounds))
    levels.forEach((level, i) => expect(contrast(level, ground), `level ${i} on ${name}`).toBeGreaterThanOrEqual(4.5));
  expect(contrast(levels[5], colour("surface-base")), "the box of the worst").toBeGreaterThanOrEqual(4.5);
});

it("keeps the three worst levels clearly apart", () => {
  expect(distance(levels[3], levels[4])).toBeGreaterThan(9);
  expect(distance(levels[4], levels[5])).toBeGreaterThan(9);
});

it("can read the names and the small grey text of a row, and see its drop and its circles", () => {
  for (const [name, ground] of Object.entries(grounds)) {
    for (const kind of ["text-on-dark", "text-on-dark-muted"])
      expect(contrast(colour(kind), ground), `${kind} on ${name}`).toBeGreaterThanOrEqual(4.5);
    // The lines of a wound that is taken and of one that is not.
    for (const kind of ["wound-sign", "wound-line", "accent"])
      expect(contrast(colour(kind), ground), `${kind} on ${name}`).toBeGreaterThanOrEqual(
        name.startsWith("goal") ? 2.8 : 3,
      );
  }
});

it("has between the rows a line in the colour of the side, and quiet ones between turns that are over and goals", () => {
  const edges = SIDES.map((side) => colour(`side-${side}-line`));
  for (const [i, side] of SIDES.entries()) {
    // The same colour is the line of a portrait, in the queue too.
    for (const ground of [side, `${side}, hover`, "queue", "queue, hover"])
      expect(contrast(edges[i], grounds[ground]), `${side} on ${ground}`).toBeGreaterThanOrEqual(3);
    expect(contrast(edges[i], grounds[side]), `${side}, quieter than its lit border`).toBeLessThan(5);
    expect(distance(edges[i], edges[(i + 1) % 3]), side).toBeGreaterThan(9);
    expect(distance(edges[i], colour("line")), `${side} and the gold`).toBeGreaterThan(9);
  }
  for (const [line, ground] of [
    ["side-none-line", "queue"],
    ["line-on-dark", "goal"],
  ]) {
    expect(contrast(colour(line), grounds[ground]), ground).toBeGreaterThan(1.7);
    expect(contrast(colour(line), grounds[ground]), ground).toBeLessThan(3);
  }
});

it("has darker lines between the rows than around a block, which are still seen", () => {
  const part = tracker.match(/border-block-end: [^;]*\bcolor-mix\([^;]*\) (\d+)%, transparent\);/)[1] / 100;
  for (const [line, ground] of [
    ...SIDES.map((side) => [`side-${side}-line`, side]),
    ["side-none-line", "queue"],
    ["line-on-dark", "goal"],
  ]) {
    const [whole, below] = [colour(line), grounds[ground]];
    const row = contrast(mix(whole, below, part), below);
    expect(row, line).toBeGreaterThan(1.3);
    expect(row, line).toBeLessThan(contrast(whole, below) - 0.2);
  }
});

it("has a queue on a grey that is no side's and not the blue-green of the window", () => {
  expect(Math.max(...queue) - Math.min(...queue)).toBeLessThan(0.03);
  for (const other of ["surface-panel", "surface-base", ...SIDES.map((side) => `side-${side}-rest`)])
    expect(distance(queue, colour(other)), other).toBeGreaterThan(3.5);
});

it("tells the sides apart", () => {
  for (const [i, side] of SIDES.entries()) {
    const next = SIDES[(i + 1) % SIDES.length];
    expect(distance(grounds[side], grounds[next]), `${side} and ${next}`).toBeGreaterThan(5);
    expect(distance(grounds[side], grounds[`${side}, hover`]), `${side}, hover`).toBeGreaterThan(4);
  }
});

/** The coloured ground of the heading of who chooses, at both its ends. */
const bands = ["maneuver", "achievement", "strike"].flatMap((type) =>
  tokens.match(new RegExp(`--ap-card-${type}: linear-gradient\\(90deg, (#[0-9a-f]{6}), (#[0-9a-f]{6})\\)`)).slice(1, 3),
);

it("can read the headings, quiet and lit", () => {
  for (const side of SIDES) expect(contrast(colour(`side-${side}-lit`), grounds[side]), side).toBeGreaterThan(4.5);
  expect(contrast(colour("text-on-dark-muted"), queue)).toBeGreaterThan(4.5);
  for (const band of bands) expect(contrast(colour("text-on-dark"), channels(band)), band).toBeGreaterThan(4.5);
});

it("has around who acts a border that is seen without its hue, as strong for each side, and like no other frame", () => {
  const lit = SIDES.map((side) => colour(`side-${side}-lit`));
  for (const [i, side] of SIDES.entries()) {
    const own = contrast(lit[i], queue);
    expect(own, side).toBeGreaterThan(7);
    expect(Math.abs(own - contrast(lit[0], queue)), side).toBeLessThan(0.5);
    for (const [name, ground] of Object.entries(grounds)) expect(contrast(lit[i], ground), name).toBeGreaterThan(3);
    for (const band of bands) expect(contrast(lit[i], channels(band)), band).toBeGreaterThan(3);
    expect(distance(lit[i], lit[(i + 1) % 3]), side).toBeGreaterThan(9);
    // The gold of the focus, and the red of a portrait at the worst stage.
    expect(distance(lit[i], colour("accent")), side).toBeGreaterThan(9);
    expect(distance(lit[i], levels[5]), side).toBeGreaterThan(9);
    // The portrait beside it has the colour of the side as well, and is quieter.
    expect(contrast(lit[i], colour(`side-${side}-line`)), side).toBeGreaterThan(1.8);
  }
});
