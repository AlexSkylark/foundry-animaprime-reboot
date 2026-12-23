import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lists, unitRow } from "../../src/apps/tracker-parts.mjs";
import { languages, sayIn } from "./language.mjs";

/*
 * There is no layout in these tests, so the widest lines are added up: every line that can occur in the tracker, against the
 * room beside a scroll bar. In WP-036j a line that was 6 px too long let a circle cover the "1" of "10 of 12".
 */
const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");
const css = read("styles/windows/combat-tracker.css");
const found = (pattern) => Number(css.match(pattern)[1]);

/** Inter at 12 px, plain, medium and bold, measured in a browser. "To" stands closer. Another letter in a word needs its width here. */
const WIDTHS = Object.fromEntries(
  Object.entries({
    " .:": [3.22, 3.27, 3.22],
    "/": [4.32, 4.44, 4.66],
    "·": [3.46, 3.64, 4.01],
    AÀ: [8.45, 8.68, 9.13],
    C: [8.77, 8.8, 8.88],
    D: [8.66, 8.66, 8.67],
    E: [7.21, 7.24, 7.29],
    F: [7.08, 7.07, 7.04],
    G: [8.95, 8.97, 9.01],
    I: [3.22, 3.27, 3.37],
    O: [9.18, 9.2, 9.25],
    R: [7.72, 7.78, 7.88],
    S: [7.7, 7.75, 7.86],
    T: [7.75, 7.83, 8.01],
    V: [8.45, 8.68, 9.13],
    aáã: [6.74, 6.81, 6.97],
    bdp: [7.35, 7.42, 7.56],
    cç: [6.86, 6.93, 7.06],
    eê: [7, 7.05, 7.15],
    f: [4, 4.09, 4.3],
    g: [7.36, 7.44, 7.58],
    hnu: [7.1, 7.22, 7.47],
    ijl: [2.91, 3.02, 3.25],
    k: [6.59, 6.71, 6.96],
    m: [10.51, 10.66, 10.95],
    oóõ: [7.2, 7.25, 7.36],
    r: [4.7, 4.79, 4.97],
    s: [6.33, 6.46, 6.72],
    t: [3.93, 4.04, 4.28],
    vy: [6.74, 6.9, 7.22],
    x: [6.55, 6.69, 6.96],
    "+−": [7.94, 8.01, 8.14],
    1: [4.88, 4.98, 5.17],
    2: [7.32, 7.39, 7.56],
    4: [7.75, 7.88, 8.12],
    "0356789": [7.57, 7.75, 8.09],
  }).flatMap(([letters, widths]) => [...letters].map((letter) => [letter, widths])),
);
const PLAIN = 0;
const MEDIUM = 1;
const BOLD = 2;
const widthOf = (text, weight = PLAIN) =>
  [...text].reduce((sum, letter) => {
    if (!WIDTHS[letter]) throw new Error(`No width for "${letter}" of "${text}"`);
    return sum + WIDTHS[letter][weight];
  }, 0) - (text.startsWith("To") ? 0.9 : 0);

const GAP = 3;
/** 300 px, less the paddings, of which the one at the right has the room of a scroll bar in it, and the portrait with the gap beside it, which goes into both by a little. */
const [, ...PORTRAIT] = css.match(
  /\.ap-unit__picture \{[^}]*inline-size: (\d+)px[^}]*margin-inline: (-\d+)px (-\d+)px/s,
);
const ROOM = 300 - 8 - found(/--end: calc\((\d+)px/) - PORTRAIT.reduce((sum, part) => sum + Number(part), 8);
const DROP = 13.3;
const TRIANGLE = 11;
/** The figures of the threat have one width: bold at 13 px, and plain at 12. */
const DIGIT = 8.41;
const SMALL_DIGIT = 7.79;
const CIRCLE = 11;
/** Below 7 px from one to the next they cannot be counted. */
const STEP = found(/inline-size: 0;\s+min-inline-size: ([\d.]+)px;/);
/** Its square, or its word in each language. */
const BUTTON = { sign: 24, en: 48, "pt-BR": 68.9 };

const parts = ({ numbers: { wounds, threat }, below, take }, language) => ({
  wounds:
    DROP +
    (wounds.circles.length && (wounds.circles.length - 1) * STEP + CIRCLE + (wounds.circles.length > 7 ? GAP : 0)) +
    widthOf(wounds.total, BOLD) +
    widthOf(wounds.quiet),
  threat:
    TRIANGLE + threat.value.length * DIGIT + (threat.of ? widthOf("/") + String(threat.of).length * SMALL_DIGIT : 0),
  // The word is 4 px from its numbers.
  word: widthOf(threat.word, MEDIUM) + 1,
  // Of several notes the last ones may end in an ellipsis.
  note: below ? widthOf(below.notes[0].value) + (below.notes.length > 1 ? 18 : 0) : 0,
  button: take ? BUTTON[take.label ? language : "sign"] : 0,
});

function* lines(reader, language) {
  const none = { left: 0, extra: 0, lost: 0, more: 0 };
  const turns = [
    none,
    ...["left", "extra", "lost", "more"].map((key) => ({ ...none, [key]: 3 })),
    { ...none, lost: 2, more: 2 },
  ];
  for (const side of ["friendly", "hostile"])
    for (const maxWounds of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 24])
      for (let wounds = 0; wounds < maxWounds; wounds++)
        for (const defense of [5, 10, 13])
          for (const threat of [0, 2, defense - 2, defense, defense + 1, defense + 2, 28])
            for (const turn of turns)
              for (const states of [[], ["acting"], ["free"]]) {
                const entry = { id: "a", name: "A", img: "", side, wounds, maxWounds, threat, defense, states };
                const more = { scale: 2, turns: turn, conditions: [], places: [], isAlly: false, isOnScene: true };
                const isOwner = states[0] === "free";
                yield [entry, unitRow({ ...entry, ...more, isOwner }, reader, sayIn(language))];
              }
}

describe.each(Object.keys(languages))("the lower line of a unit in the tracker, in %s", (language) => {
  it.each([
    ["the GM", true],
    ["a player", false],
  ])("has room for all its numbers, its word and its button, for %s", (_, isGM) => {
    let widest = [0];
    for (const [entry, row] of lines({ isGM, canPing: true }, language)) {
      const all = Object.values(parts(row, language)).filter(Boolean);
      const width = all.reduce((sum, part) => sum + part, (all.length - 1) * GAP);
      if (width > widest[0]) widest = [width, entry];
    }
    expect(widest[0], JSON.stringify(widest[1])).toBeLessThanOrEqual(ROOM);
  });
});

it("has on the portrait room for a power scale of two digits, and the picture is still seen", () => {
  const [, right, left, line] = css
    .match(/\.ap-unit__scale \{[^}]*padding: 0 (\d+)px 0 (\d+)px;\s+border: (\d+)px/s)
    .map(Number);
  // The widths are those of 12 px.
  const [, size] = read("styles/tokens.css").match(/--ap-size-plate: (\d+)px/);
  for (const value of ["+10", "−10"])
    expect((widthOf(value, BOLD) * size) / 12 + left + right + 2 * line).toBeLessThan(Number(PORTRAIT[0]) - 5);
});

it("leaves the circles far enough apart to be counted", () => {
  expect(STEP).toBeGreaterThanOrEqual(7);
});

it("begins the threat at one place for up to three circles, by those that are drawn", () => {
  const [, least, fixed, each] = css.match(/max\((\d+)px, (\d+)px \+ var\(--count\) \* (\d+)px\)/).map(Number);
  expect(least).toBeGreaterThanOrEqual(fixed + 3 * each);
  // Not by how many wounds the unit can take: for an enemy a player would read it from the width.
  expect(read("templates/combat/row.hbs")).toContain('style="--count: {{wounds.circles.length}}"');
});

describe.each(Object.keys(languages))("the first line of a turn in the queue, in %s", (language) => {
  const say = sayIn(language);
  const [, size] = read("styles/tokens.css").match(/--ap-size-window: (\d+)px/);
  const NAME = found(/\.ap-unit__name \{[^}]*min-inline-size: ([\d.]+)em/) * Number(size);
  const GAP = 6;
  const ICON = 16;
  const SQUARE = 24;
  /** With what stands in it beside the name: at rest, and while the row is used. */
  function* firstLines(reader) {
    const none = { left: 0, extra: 0, lost: 0, more: 0 };
    for (const count of [0, 1, 2, 3, 4, 24])
      for (const turns of [none, ...["left", "extra", "more"].map((key) => ({ ...none, [key]: 3 }))])
        for (const [wounds, threat] of [
          [0, 0],
          [9, 28],
        ])
          for (const states of [["acting"], ["acted"], ["again"], ["hidden", "acted"]]) {
            const entry = {
              ...{ id: "a", name: "A", img: "", side: "friendly", isAlly: false, isOwner: false, isOnScene: true },
              ...{ wounds, maxWounds: 12, threat, defense: 5, scale: 2, states, turns, places: [0] },
              conditions: Array.from({ length: count }, () => ({ id: "dazed", icon: "" })),
            };
            const [row] = lists([entry], [], reader, say).turns;
            yield [[count, turns, wounds, states], row];
          }
  }

  it.each([
    ["the GM", true],
    ["a player", false],
  ])("has room for a short name and all signs, for %s", (_, isGM) => {
    let widest = [0];
    for (const [what, { conditions = [], more, above, controls = [] }] of firstLines({ isGM, canPing: true })) {
      const always = [NAME, ...conditions.map(() => ICON), more && widthOf(more.value)];
      // A word like "hidden" may end in an ellipsis; its room is what is left. Buttons stand 4 px in the padding.
      const atRest = above && widthOf(above.value) + (above.icon ? 3.3 + 12 : 0);
      const inUse = controls.length && controls.length * SQUARE - 4;
      for (const between of [atRest, inUse]) {
        const all = [...always, between].filter(Boolean);
        const width = all.reduce((sum, part) => sum + part, (all.length - 1) * GAP);
        if (width > widest[0]) widest = [width, what];
      }
    }
    expect(widest[0], JSON.stringify(widest[1])).toBeLessThanOrEqual(ROOM);
  });
});
