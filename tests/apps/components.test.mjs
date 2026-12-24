import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  COMPONENTS,
  actionCard,
  chatFrame,
  conditionChip,
  countChip,
  diceLegend,
  dieView,
  poolCounter,
  readouts,
  sufferedText,
  tabStrip,
  woundTrack,
} from "../../src/apps/components.mjs";
import { ACTION_TYPES, SYSTEM_ID } from "../../src/config/constants.mjs";
import { CONDITIONS } from "../../src/rules/conditions.mjs";
import { MANEUVER_DICE } from "../../src/rules/maneuver.mjs";
import { DIE_KINDS } from "../../src/rules/strike.mjs";

const file = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const languages = { en: JSON.parse(file("lang/en.json")), "pt-BR": JSON.parse(file("lang/pt-BR.json")) };

/** Throws for a key without text and for a value the text asks for and does not get. */
const sayIn = (language) => (key, values) => {
  const found = key.split(".").reduce((node, part) => node?.[part], languages[language]);
  if (typeof found !== "string") throw new Error(`No text in ${language}: ${key}`);
  return found.replace(/\{(\w+)\}/g, (_, name) => {
    if (values?.[name] === undefined) throw new Error(`No ${name} for ${key}`);
    return values[name];
  });
};
const en = sayIn("en");

describe.each(Object.keys(languages))("in %s", (language) => {
  const say = sayIn(language);

  it("tells a hostile reader no number but its wounds and how long a condition lasts", () => {
    for (let wounds = 0; wounds <= 8; wounds++) {
      for (let threat = 0; threat <= 14; threat++) {
        const seen = JSON.stringify(readouts({ threat, defense: 10, wounds, isFallen: wounds === 8 }, say));
        // The wounds it has suffered, while it stands (rules-spec Q69).
        expect(seen.match(/\d+/g)).toEqual(wounds > 0 && wounds < 8 ? [String(wounds)] : null);
      }
    }
    const time = { kind: "rounds", count: 7 };
    for (const { id } of CONDITIONS) {
      const chip = conditionChip({ id, strength: 5, time, icon: "icon.svg", isHostileToReader: true }, say);
      expect(JSON.stringify({ ...chip, time: null })).not.toMatch(/\d/);
      expect(chip.time.count).toBe("7");
    }
    for (const kind of ["edge", "guard", "counter", "boost"]) {
      const chip = countChip({ kind, value: 7, canEdit: true, isHostileToReader: true }, say);
      expect(JSON.stringify(chip)).not.toMatch(/\d/);
      expect(chip).not.toHaveProperty("less");
      expect(chip).not.toHaveProperty("more");
    }
  });

  it("says in words how long a condition still lasts", () => {
    const texts = ["rounds", "turns", "turnsAfter"].map((kind) => {
      const { time } = conditionChip({ id: "dazed", icon: "i", time: { kind, count: 2 } }, say);
      expect(time.count).toBe("2");
      expect(time.label).toMatch(/2/);
      return time.label;
    });
    expect(new Set(texts).size).toBe(3);
    expect(conditionChip({ id: "dazed", icon: "i" }, say).time).toBeNull();
  });

  it("has every word it asks for", () => {
    for (const pool of ["focus", "strike", "charge", "threat", "rerolls"])
      poolCounter({ pool, value: 1, canEdit: true }, say);
    woundTrack({ wounds: 1, max: 3, defense: 2, canEdit: true }, say);
    woundTrack({ wounds: 3, max: 3 }, say);
    for (const wounds of [0, 1, 2]) readouts({ threat: 0, defense: 1, wounds, isFallen: false }, say);
    readouts({ threat: 0, defense: 1, wounds: 3, isFallen: true }, say);
    for (const threat of [0, 2, 5, 8, 10, 13]) readouts({ threat, defense: 10, wounds: 0, isFallen: false }, say);
    for (const kind of ["edge", "guard", "counter", "boost"]) countChip({ kind, value: 1, canEdit: true }, say);
    for (const type of ACTION_TYPES) {
      const system = { description: "d", cost: 1, roll: "1d", sdl: 1, targets: 99, range: "short" };
      const extra = { trigger: "t", effect: "e", additionalEffect: "a", actionTypes: [], damage: "x" };
      const gain = { r1: 0, r2: 1, r3: 2, r4: 2, r5: 2, r6: 2 };
      const changed = { cost: 2, range: "long" };
      actionCard({ name: "n", img: "i", type, system: { ...system, ...extra, gain }, changed }, say);
    }
    const kinds = new Set([...DIE_KINDS, ...MANEUVER_DICE, "luck"]);
    const dice = [...kinds].map((kind) => ({ kind, face: "1" }));
    expect(diceLegend(dice, say)).toHaveLength(kinds.size);
  });
});

describe("the gallery", () => {
  it.each(Object.keys(languages))("builds all its samples in %s", async (language) => {
    const Base = class {};
    vi.stubGlobal("foundry", {
      applications: { api: { ApplicationV2: Base, HandlebarsApplicationMixin: (base) => class extends base {} } },
    });
    const { samples } = await import("../../src/apps/gallery.mjs");
    const context = samples(sayIn(language), new Map(), {});
    vi.unstubAllGlobals();
    expect(context.cards.length).toBeGreaterThan(ACTION_TYPES.length);
    expect(context.compare.map(({ type, isUsable }) => [type, isUsable])).toEqual([
      ["extra", true],
      ["strike", false],
    ]);
    // Focus goes back to the button pressed only if no two have the same name.
    const names = [...context.pools, ...context.rerolls, ...context.tracks, ...context.portraits]
      .flatMap(({ it: { less, more, circles, track } }) => [less, more, ...(circles ?? []), ...(track?.circles ?? [])])
      .map((button) => button?.name)
      .filter(Boolean);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe("a pool", () => {
  const pool = (input) => poolCounter({ pool: "focus", canEdit: true, ...input }, en);

  it("stops at 0 and at its maximum", () => {
    expect(pool({ value: 0, max: 2 })).toMatchObject({ less: { isDisabled: true }, more: { isDisabled: false } });
    expect(pool({ value: 2, max: 2 })).toMatchObject({ less: { isDisabled: false }, more: { isDisabled: true } });
    expect(pool({ value: 3, max: 2 }).more.isDisabled).toBe(true);
    expect(pool({ pool: "strike", value: 40 }).more.isDisabled).toBe(false);
  });

  it("has no buttons for who may not change it", () => {
    const view = poolCounter({ pool: "strike", value: 3 }, en);
    expect(view).not.toHaveProperty("less");
    expect(view).not.toHaveProperty("more");
  });

  it("names its buttons for screen readers and for the focus", () => {
    expect(pool({ value: 1, max: 2 }).more).toEqual({
      action: "stepPool",
      by: 1,
      label: "Focus Dice: one more",
      name: "stepPool.focus.1",
      isDisabled: false,
      pool: "focus",
    });
  });

  it("draws focus as diamonds while they can be counted", () => {
    const full = { isFull: true, isExtra: false };
    const empty = { isFull: false, isExtra: false };
    expect(pool({ value: 1, max: 2 }).diamonds).toEqual([full, empty]);
    expect(pool({ value: 3, max: 2 }).diamonds).toEqual([full, full, { isFull: true, isExtra: true }]);
    expect(pool({ value: 3, max: 2 }).limit).toBe("/ 2");
    expect(pool({ value: 7, max: 7 }).diamonds).toHaveLength(7);
    expect(pool({ value: 1, max: 8 }).diamonds).toEqual([]);
    expect(pool({ value: 0, max: 0 }).limit).toBe("/ 0");
  });

  it("shows the maximum of a vehicle's charge without diamonds", () => {
    expect(pool({ pool: "charge", value: 4, max: 10 })).toMatchObject({ value: "4", limit: "/ 10", diamonds: [] });
    expect(pool({ pool: "charge", value: 4 }).limit).toBe("");
  });
});

describe("wounds", () => {
  const track = (wounds, max, canEdit = true) => woundTrack({ wounds, max, defense: 4, canEdit }, en);

  it("are a circle each, smaller from the seventh", () => {
    expect(track(2, 6).circles.map(({ isTaken }) => isTaken)).toEqual([true, true, false, false, false, false]);
    expect(track(2, 6).isSmall).toBe(false);
    expect(track(2, 7)).toMatchObject({ isSmall: true, total: "" });
    expect(track(2, 9).circles).toHaveLength(9);
  });

  it("are one circle and the numbers from 10, with an empty one for who may take another", () => {
    expect(track(3, 12, false)).toMatchObject({ circles: [{ isTaken: true }], total: "3 / 12", isSmall: false });
    expect(track(3, 12).circles.map(({ by }) => by)).toEqual([-1, 1]);
    expect(track(0, 12).circles[0]).toMatchObject({ isTaken: false, by: -1, isDisabled: true });
    expect(track(0, 12, false).circles).toEqual([{ isTaken: false }]);
    expect(track(1, 10).circles).toHaveLength(2);
    expect(track(1, 10).total).toBe("1 / 10");
    expect(track(12, 12).circles[1].isDisabled).toBe(true);
  });

  it("are buttons only for who may change them", () => {
    expect(track(1, 3).circles.map(({ label }) => label)).toEqual(["Heal a wound", "Take a wound", "Take a wound"]);
    expect(track(1, 3, false).circles).toEqual([{ isTaken: true }, { isTaken: false }, { isTaken: false }]);
  });

  it("say when the unit is defeated", () => {
    expect(track(6, 6)).toMatchObject({ isDefeated: true, defeated: "Knocked out" });
    expect(track(5, 6)).toMatchObject({ isDefeated: false, defeated: "" });
  });

  it("have a diamond only with a defense", () => {
    expect(woundTrack({ wounds: 0, max: 2, defense: 0 }, en).hasDefense).toBe(true);
    expect(woundTrack({ wounds: 0, max: 2 }, en).hasDefense).toBe(false);
  });
});

describe("what a player sees of an enemy", () => {
  const lines = (threat, wounds, isFallen = false) => readouts({ threat, defense: 10, wounds, isFallen }, en).lines;

  it("has a colour for every band, by the key of its word", () => {
    const css = readFileSync(new URL("../../styles/components/unit.css", import.meta.url), "utf8");
    for (const key of Object.keys(languages.en.ANIMAPRIME.Component.Threat))
      expect(css).toContain(`[data-band="${key}"]`);
  });

  it("is the wounds suffered in words, and for the threat a word and its colour", () => {
    const [health, threat] = lines(8, 3);
    expect(health).toEqual({ id: "health", label: "Wounds", word: "3 wounds" });
    expect(threat).toEqual({ id: "threat", label: "Threat", word: "Vulnerable", band: "vulnerable" });
  });

  it("counts none and one rightly in both languages", () => {
    const words = (language) => [0, 1, 2].map((wounds) => sufferedText({ wounds, isFallen: false }, sayIn(language)));
    expect(words("en")).toEqual(["No wounds", "1 wound", "2 wounds"]);
    expect(words("pt-BR")).toEqual(["Nenhum ferimento", "1 ferimento", "2 ferimentos"]);
  });

  it("says of one that is knocked out only that", () => {
    expect(lines(13, 6, true)[0].word).toBe("Knocked out");
  });
});

describe("a condition chip", () => {
  const chip = (input) => conditionChip({ id: "shielded", icon: "i.svg", ...input }, en);

  it("shows a strength only when it is not the rules' own", () => {
    expect(chip({}).value).toBe("");
    expect(chip({ strength: true }).value).toBe("");
    expect(chip({ strength: 2 }).value).toBe("");
    expect(chip({ strength: 4 }).value).toBe("4");
    expect(chip({ id: "marked" }).value).toBe("");
  });

  it("knows which conditions help", () => {
    const helpful = CONDITIONS.filter(({ id }) => chip({ id }).isHelpful).map(({ id }) => id);
    expect(helpful.sort()).toEqual(["empowered", "quickened", "shielded", "supported"]);
  });
});

describe("an action card", () => {
  const card = (type, system, more = {}) =>
    actionCard({ name: "Laser", img: "l.webp", type, system: { cost: 0, ...system }, ...more }, en);
  const keys = (view) => view.cells.map(({ key }) => key);
  const strike = { roll: "2d+1", sdl: 3, targets: 1, range: "short", damage: "Physical" };

  it("has the cells of its type, the cost first and only above 0", () => {
    expect(keys(card("maneuver", { roll: "6d" }))).toEqual(["roll"]);
    expect(keys(card("strike", strike))).toEqual(["roll", "sdl", "targets", "range"]);
    expect(keys(card("achievement", { roll: "1d", sdl: 4 }))).toEqual(["roll", "sdl"]);
    expect(keys(card("power", {}))).toEqual([]);
    expect(keys(card("reaction", { cost: 2 }))).toEqual(["cost"]);
  });

  it("stacks more than four", () => {
    expect(card("strike", strike).isStacked).toBe(false);
    expect(card("strike", { ...strike, cost: 1 }).isStacked).toBe(true);
  });

  it("writes all targets and the range in words", () => {
    const { cells } = card("strike", { ...strike, targets: 99, range: "long" });
    expect(cells.map(({ value }) => value)).toEqual(["2d+1", "3", "All", "Long"]);
  });

  it("keeps the old value of what the GM changed for one use", () => {
    const view = card("strike", { ...strike, cost: 3 }, { changed: { cost: 0, roll: "3d" } });
    expect(view.cells[0]).toMatchObject({ key: "cost", value: "0", old: "3", was: "was 3" });
    expect(view.cells[1]).toMatchObject({ value: "3d", old: "2d+1" });
    expect(view.note).toBe("GM: this use only");
    expect(card("strike", strike).note).toBe("");
  });

  it("tells what else was changed, with what stands on the card", () => {
    const changed = { damage: "Ice", targetSide: "friendly", raisesFallen: true };
    const { lines, note } = card("strike", { ...strike, damage: "Fire", targetSide: "any" }, { changed });
    const texts = lines.map(({ text }) => text);
    expect(texts).toContain("Ice (was Fire)");
    expect(texts.filter((text) => /\(was .+\)/.test(text))).toHaveLength(2);
    expect(note).toBe("GM: this use only");
  });

  it("writes faces that give the same in a row as one range", () => {
    const gain = (faces) => {
      const table = Object.fromEntries(faces.map((given, i) => [`r${i + 1}`, given]));
      return card("maneuver", { roll: "6d", gain: table }).lines.at(-1);
    };
    expect(gain([0, 0, 1, 1, 1, 2])).toEqual({ label: "Gain", text: "1–2 fail, 3–5 strike, 6 charge" });
    expect(gain([0, 1, 0, 0, 0, 0]).text).toBe("1 fail, 2 strike, 3–6 fail");
    expect(gain([2, 2, 2, 2, 2, 2]).text).toBe("1–6 charge");
  });

  it("has its lines in order and leaves out the empty ones", () => {
    const system = { description: "D", trigger: "T", effect: "E", additionalEffect: "" };
    expect(card("reaction", system).lines).toEqual([
      { label: "", text: "D" },
      { label: "Trigger", text: "T" },
      { label: "Effect", text: "E" },
    ]);
    // What sets it off, of one that fires by itself.
    const [, fires] = card("reaction", { ...system, fires: "allyWounded" }).lines;
    expect(fires).toEqual({ label: "Fires by itself", text: "An ally is wounded" });
  });

  it("says what a boost serves", () => {
    const serves = (actionTypes) => card("boost", { actionTypes }).lines[0];
    expect(serves(new Set(["strike", "maneuver"]))).toEqual({ label: "For", text: "Strike, Maneuver" });
    expect(serves(new Set())).toEqual({ label: "For", text: "any action" });
  });

  it("has the gear when it is scripted and may be opened", () => {
    expect(card("power", {}, { isScripted: true, canOpen: true }).isGear).toBe(true);
    expect(card("power", {}, { isScripted: true }).isGear).toBe(false);
    expect(card("power", {}, { canOpen: true }).isGear).toBe(false);
  });

  it("says why it cannot be used, and marks the cost when that is why", () => {
    const view = card("power", { cost: 3 }, { isUsable: false, reason: "No charge", isCostShort: true });
    expect(view).toMatchObject({ isUsable: false, reason: "No charge", cells: [{ isCostShort: true }] });
    expect(card("power", { cost: 3 }, { reason: "old" }).reason).toBe("");
  });
});

describe("a die", () => {
  const die = (input) => dieView({ kind: "strike", face: "6", result: "success", label: "", type: "strike", ...input });

  it("marks a six only in a trait check (G3)", () => {
    expect(die({ kind: "ability", type: "skill" }).tone).toBe("six");
    for (const type of ["strike", "achievement", "condition", "maneuver", "luck"])
      expect(die({ type }).tone).toBe("success");
  });

  it.each([
    [{ face: "4" }, "success"],
    [{ face: "2", result: "none" }, "plain"],
    [{ kind: "base", face: "4", result: "strike" }, "strike"],
    [{ kind: "base", face: "6", result: "charge" }, "charge"],
    [{ face: "4", result: "voided" }, "lost"],
    [{ face: "×3", result: "voided" }, "unrolled"],
    [{ kind: "luck", face: "2", result: "negative", type: "luck" }, "plain"],
    [{ kind: "luck", face: "6", result: "positive", type: "luck" }, "success"],
    [{ isCancelled: true }, "plain"],
  ])("%j", (input, tone) => {
    expect(die(input).tone).toBe(tone);
  });

  it("has the sign of its kind, and a maneuver die the sign of what it gave", () => {
    expect(die({ kind: "ability" }).sign).toBe("");
    expect(die({ kind: "reckless", result: "strike" })).toMatchObject({ sign: "bonus", gain: "strike" });
    expect(die({ kind: "quickened" }).sign).toBe("condition");
    expect(die({ kind: "base", result: "charge", isCancelled: true }).gain).toBe("");
  });

  it("is counted by kind when there is more than one", () => {
    const dice = [
      { kind: "strike", face: "1" },
      { kind: "strike", face: "2" },
      { kind: "focus", face: "3" },
      { kind: "threat", face: "×3" },
    ];
    expect(diceLegend(dice, en)).toEqual([
      { sign: "strike", text: "2 strike" },
      { sign: "focus", text: "1 focus" },
    ]);
    expect(diceLegend(dice.slice(0, 2), en)).toEqual([]);
  });
});

describe("the simple shapes", () => {
  it("give a chat frame sections and nothing to wait for", () => {
    expect(chatFrame({ name: "n" })).toEqual({ name: "n", sections: [], waiting: null });
  });

  it("know when tabs are too many for their marks", () => {
    const tabs = (length) => tabStrip(Array.from({ length }, (_, i) => ({ id: `t${i}`, label: "l" })));
    expect(tabs(3)).toMatchObject({ group: "primary", isCrowded: false });
    expect(tabs(4).isCrowded).toBe(true);
  });
});

describe("the partials", () => {
  const prefix = `systems/${SYSTEM_ID}/`;
  const registered = Object.keys(COMPONENTS);

  it("are the files of templates/components, each registered", () => {
    const files = readdirSync(new URL("../../templates/components/", import.meta.url));
    const paths = Object.values(COMPONENTS).map((path) => path.replace(prefix, ""));
    expect(paths.sort()).toEqual(files.map((name) => `templates/components/${name}`).sort());
  });

  it("name only registered partials, as the gallery does", () => {
    const templates = [...Object.values(COMPONENTS), `${prefix}templates/gallery/gallery.hbs`];
    for (const path of templates) {
      const source = file(path.replace(prefix, ""));
      for (const [, name] of source.matchAll(/\{\{#?>\s*([^\s}]+)/g)) expect(registered).toContain(name);
    }
  });
});
