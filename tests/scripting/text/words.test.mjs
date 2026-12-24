import { readFileSync, readdirSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { ACTION_TYPES } from "../../../src/config/constants.mjs";
import { CONDITIONS } from "../../../src/rules/conditions.mjs";
import { TARGET_SIDES } from "../../../src/rules/targets.mjs";
import { TRIGGER_IDS } from "../../../src/rules/triggers.mjs";
import { BLOCKS, SLOTS, STATS, TESTS, VALUES } from "../../../src/scripting/registry.mjs";
import { composeCardText } from "../../../src/scripting/text/compose.mjs";
import { languages, sayIn } from "../../apps/language.mjs";
import { n, pool, script, when } from "../helpers.mjs";
import { SAMPLES, WITH_EFFECT } from "./samples.mjs";

// The dictionary of the text of a card: that it has words for everything a script can hold, in both languages, and that no
// text it makes is broken. `sayIn` throws for a key without text and for a place in a text that gets nothing.

const LANGUAGES = ["en", "pt-BR"];
const read = (path) => JSON.parse(readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8"));
const ENTRIES = { block: BLOCKS, value: VALUES, test: TESTS };
const LISTS = { blocks: "block", tests: "test" };

/** Every entry of the registry that a script names, and every option it takes of those an entry offers. */
function mark(found, kind, node) {
  const entry = ENTRIES[kind][node?.type];
  if (!entry) return;
  found.add(`${kind} ${entry.id}`);
  const walk = (fields, holder) => {
    for (const field of fields ?? []) {
      const held = holder[field.name];
      if (held === undefined) continue;
      if (field.kind === "choice") found.add(`${kind} ${entry.id}, ${field.name}: ${held}`);
      else if (field.kind in ENTRIES) mark(found, field.kind, held);
      else if (field.kind in LISTS) for (const one of held) mark(found, LISTS[field.kind], one);
      else if (field.kind === "branches") for (const one of held) walk(field.fields, one);
    }
  };
  walk(entry.fields, node);
}

/** What makes a text one that nobody wrote: a key, a place left open, a value that is none, spaces and stops that double. */
const BROKEN = /ANIMAPRIME|TYPES\.|[{}]|\s\s|\.\.|undefined|null|NaN|\[object|\s[.,;:!?]|^\s|\s$|,,|[.,;:]\.|\(\)/;
const texts = (card, language) => {
  const made = composeCardText(card, sayIn(language));
  return made && [...made.boxes.map(({ text }) => text), made.folded].filter(Boolean);
};
const broken = (cards) =>
  cards.flatMap(({ name, card }) =>
    LANGUAGES.flatMap((language) => {
      const made = texts(card, language);
      if (!made) return [`${name}: no text in ${language}`];
      const isWhole = (text) => /^["“(]?[\p{Lu}\d]/u.test(text) && /[.!?]["”)]?$/.test(text);
      return made.filter((text) => BROKEN.test(text) || !isWhole(text)).map((text) => `${name} (${language}): ${text}`);
    }),
  );

describe("the samples", () => {
  const found = new Set();
  for (const { card } of SAMPLES)
    for (const slot of Object.keys(SLOTS)) for (const block of card.script[slot]) mark(found, "block", block);

  // A new block, value, test or option needs a sample here, and so its words in the dictionary: see the next test.
  it("name every block, value and test of the registry, and every option of each", () => {
    const wanted = Object.entries(ENTRIES).flatMap(([kind, entries]) =>
      Object.values(entries).flatMap((entry) => [
        `${kind} ${entry.id}`,
        ...(entry.fields ?? [])
          .filter((field) => field.kind === "choice")
          .flatMap((field) => field.options.map(({ id }) => `${kind} ${entry.id}, ${field.name}: ${id}`)),
      ]),
    );
    expect(wanted.filter((one) => !found.has(one))).toEqual([]);
    // And nothing the registry does not know.
    expect([...found].filter((one) => !wanted.includes(one))).toEqual([]);
    const taken = (fieldOf, ...names) =>
      names.flatMap((name) =>
        fieldOf(name)
          .options.map(({ id }) => id)
          .filter((id) => !found.has(`${name}: ${id}`)),
      );
    const field = (kind, id, name) => () => ENTRIES[kind][id].fields.find((one) => one.name === name);
    expect(taken(field("block", "changePool", "pool"), "block changePool, pool")).toEqual([]);
    expect(STATS.map(({ id }) => id).filter((id) => !found.has(`value stat, stat: ${id}`))).toEqual([]);
    expect(
      CONDITIONS.map(({ id }) => id).filter((id) => !found.has(`block changeCondition, condition: ${id}`)),
    ).toEqual([]);
  });

  it("are of every type of card, with every side of a target and everything that sets a card off", () => {
    const seen = (key, usual) => new Set(SAMPLES.map(({ card }) => card[key] ?? usual));
    expect([...seen("type")].sort()).toEqual([...ACTION_TYPES].sort());
    expect(TARGET_SIDES.filter((side) => !seen("targetSide", "any").has(side))).toEqual([]);
    expect(TRIGGER_IDS.filter((id) => !seen("fires", "").has(id))).toEqual([]);
    for (const { card } of SAMPLES) expect(card.hasEffect).toBe(WITH_EFFECT.includes(card.type));
  });

  it("all have a text in both languages, with every word found and nothing broken", () => {
    expect(SAMPLES.length).toBeGreaterThan(2000);
    expect(broken(SAMPLES)).toEqual([]);
  });

  it("say the same in both languages about what is left out", () => {
    for (const { card } of SAMPLES) {
      const [en, pt] = LANGUAGES.map((language) => composeCardText(card, sayIn(language)));
      const shape = (made) => made.boxes.map(({ id, text, untold }) => [id, Boolean(text), untold]);
      expect(shape(pt)).toEqual(shape(en));
      for (const { untold } of en.boxes)
        for (const { reason } of untold)
          for (const language of LANGUAGES) sayIn(language)(`ANIMAPRIME.CardText.Untold.${reason}`);
    }
  });
});

describe("the excerpts", () => {
  const leaves = (node, key = "") =>
    typeof node === "string"
      ? [[key, node]]
      : Object.entries(node).flatMap(([name, inner]) => leaves(inner, `${key}.${name}`));
  const [english, portuguese] = LANGUAGES.map((language) => new Map(leaves(languages[language].ANIMAPRIME.CardText)));
  // A unit comes in several forms, and each language takes the one its sentence needs: "the target's" and "do alvo".
  const FORMS = { whose: "who", into: "to" };
  const places = (text) => [...text.matchAll(/\{(\w+)\}/g)].map(([, name]) => FORMS[name] ?? name).sort();

  it("are the same ones in both languages, with the same places to fill", () => {
    expect([...portuguese.keys()]).toEqual([...english.keys()]);
    const odd = [...english].filter(([key, text]) => places(text).join() !== places(portuguese.get(key)).join());
    expect(odd.map(([key]) => key)).toEqual([]);
  });

  it("are nearly all used by a sample: the rest are names and forms that complete a set", () => {
    const used = new Set();
    const say = (key, values) => {
      used.add(key.replace("ANIMAPRIME.CardText", ""));
      return sayIn("en")(key, values);
    };
    for (const { card } of SAMPLES) composeCardText(card, say);
    const unused = [...english.keys()].filter((key) => !used.has(key) && !key.startsWith(".Untold."));
    const known = /^\.(Term\.\w+|Who\.\w+A\.to|Who\.again\.subj|Require\.fires|Stat\.wounds\.all)$/;
    expect(unused.filter((key) => !known.test(key))).toEqual([]);
    expect(english.size).toBeGreaterThan(450);
  });
});

describe("what is new in the registry", () => {
  const trial = { id: "trial", label: "x", summary: "x", fields: [] };
  afterEach(() => {
    for (const entries of Object.values(ENTRIES)) delete entries.trial;
  });
  const power = (after) => ({ type: "power", hasEffect: true, script: script({ after }) });
  const say = sayIn("en");

  it("has no text until it has words: a block, a value and a test", () => {
    BLOCKS.trial = trial;
    expect(() => composeCardText(power([{ type: "trial" }]), say)).toThrow('No words for the block "trial"');
    VALUES.trial = trial;
    const amount = power([pool("self", "add", { type: "trial" }, "threat")]);
    expect(() => composeCardText(amount, say)).toThrow('No words for the value "trial"');
    TESTS.trial = trial;
    const asked = power([when({ type: "trial" }, [pool("self", "add", n(1), "threat")])]);
    expect(() => composeCardText(asked, say)).toThrow('No words for the test "trial"');
  });
});

describe("what is shipped", () => {
  const PACKS = ["basic-actions", "basic-vehicle-actions"];
  const hasBlocks = ({ script: held }) => Object.keys(SLOTS).some((slot) => held?.[slot]?.length);
  const cardOf = ({ type, system: { script: held, fires, targetSide, targets, cost, actionTypes } }) => ({
    ...{ type, script: held, hasEffect: WITH_EFFECT.includes(type), fires, targetSide, targets, cost, actionTypes },
  });

  it("has a text for every card of the compendia that does something by itself", () => {
    const cards = PACKS.flatMap((pack) =>
      readdirSync(new URL(`../../../packs-src/${pack}`, import.meta.url)).map((file) =>
        read(`packs-src/${pack}/${file}`),
      ),
    )
      .map((item) => ({ name: item.name, card: cardOf(item) }))
      .filter(({ card }) => hasBlocks(card));
    expect(cards.length).toBeGreaterThan(0);
    expect(broken(cards)).toEqual([]);
    // Nothing of them is left out.
    for (const { card } of cards) expect(composeCardText(card, say).boxes.flatMap(({ untold }) => untold)).toEqual([]);
  });
  const say = sayIn("en");

  it("has a text for every script that was ever saved, on its type of card", () => {
    const cards = read("tests/scripting/saved-v1.json").map(({ name, actionType: type, fires, script: held }) => ({
      name,
      card: { type, script: held, hasEffect: WITH_EFFECT.includes(type), fires },
    }));
    expect(broken(cards.filter(({ card }) => hasBlocks(card)))).toEqual([]);
  });

  it("has a text for every example of the editor, on every type of card it fits", () => {
    const examples = Object.entries(read("templates/scripts/examples.json"));
    const cards = LANGUAGES.flatMap((language) =>
      examples.flatMap(([id, slots]) => {
        const words = (_key, value) => (/^ANIMAPRIME\./.test(value) ? sayIn(language)(value) : value);
        const held = JSON.parse(JSON.stringify(script(slots)), words);
        return ACTION_TYPES.flatMap((type) =>
          ["", ...TRIGGER_IDS].map((fires) => ({
            name: `${id} on ${type} ${fires}`,
            card: { type, script: held, hasEffect: WITH_EFFECT.includes(type), fires },
          })),
        );
      }),
    ).filter(({ card }) => composeCardText(card, say));
    expect(cards.length).toBeGreaterThan(examples.length * 4);
    expect(broken(cards)).toEqual([]);
    const fitting = new Set(cards.map(({ name }) => name.split(" ")[0]));
    expect(examples.map(([id]) => id).filter((id) => !fitting.has(id))).toEqual([]);
  });
});
