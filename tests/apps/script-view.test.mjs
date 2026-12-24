import { readFileSync, readdirSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { patternsIn } from "../../src/apps/script-examples.mjs";
import * as tree from "../../src/apps/script-tree.mjs";
import * as view from "../../src/apps/script-view.mjs";
import { ACTION_TYPES } from "../../src/config/constants.mjs";
import { DOT_CLEANSE_FACE } from "../../src/rules/conditions.mjs";
import { BLOCKS, SLOTS, TESTS, VALUES, isOffered, isSlotShown, matters } from "../../src/scripting/registry.mjs";
import { validateScript } from "../../src/scripting/validate.mjs";
import {
  always,
  choose,
  chooseNumber,
  compare,
  forEach,
  n,
  need,
  pool,
  rollDice,
  script,
  when,
} from "../scripting/helpers.mjs";
import { languages } from "./language.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const saved = JSON.parse(read("tests/scripting/saved-v1.json"));
/** As game.i18n.localize: without data the places stay as they are. */
const sayIn = (language) => (key, data) => {
  const text = key.split(".").reduce((node, part) => node?.[part], languages[language]);
  if (typeof text !== "string") throw new Error(`No text in ${language}: ${key}`);
  return data ? text.replace(/\{(\w+)\}/g, (_, name) => data[name]) : text;
};
const pt = sayIn("pt-BR");
const examples = patternsIn(JSON.parse(read("templates/scripts/examples.json")), pt);
const draw = (value, actionType = "strike", say = pt, canEdit = true, fires = undefined) =>
  view.scriptView({ script: value, card: { actionType, fires }, canEdit }, say);

/** Every block that is drawn, and every control with what it shows, by path. */
function collect(drawn) {
  const blocks = new Map();
  const controls = [];
  const inParts = (parts) => {
    for (const part of parts) {
      const [[kind, it]] = Object.entries(part);
      if (kind === "text") continue;
      if (kind !== "node") controls.push({ kind, ...it });
      else {
        controls.push({ ...it.kinds, kind: "type" });
        inParts(it.parts);
      }
    }
  };
  const inList = (list) => {
    for (const block of list.blocks) {
      blocks.set(block.path, block);
      for (const row of block.rows) {
        if (row.parts) inParts(row.parts);
        else if (row.list) inList(row.list);
        else controls.push({ kind: "more", ...row.more });
      }
    }
  };
  for (const { list } of drawn.slots) inList(list);
  return { blocks, controls };
}

const shown = ({ kind, value, options }) => {
  if (kind === "number" || kind === "area") return value;
  return kind === "select" || kind === "type" ? options.find(({ isChosen }) => isChosen).id : undefined;
};

/** Every word, number and type of a script by its path, without what does not matter. */
function leaves(value, path = [], root = value, found = {}) {
  if (typeof value !== "object" || value === null) {
    const field = tree.fieldAt(root, path);
    const holder = tree.read(root, path.slice(0, -1));
    if (path.length < 2 || !matters(field ?? {}, holder)) return found;
    // The type of a node belongs to the node; that of a block is its label.
    const isType = path.at(-1) === "type";
    if (!isType || tree.fieldAt(root, path.slice(0, -1)).kind !== "block")
      found[view.pathText(isType ? path.slice(0, -1) : path)] = value;
    return found;
  }
  for (const [key, inner] of Object.entries(value))
    leaves(inner, [...path, Array.isArray(value) ? Number(key) : key], root, found);
  return found;
}

describe("a script on the screen", () => {
  it.each([...saved, ...examples.map((each) => ({ ...each, actionType: "strike" }))].map((each) => [each.name, each]))(
    "%s: every word and number of it can be read and changed",
    (_name, { script: value, actionType }) => {
      const before = structuredClone(value);
      for (const language of Object.keys(languages)) {
        const { controls, blocks } = collect(draw(value, actionType, sayIn(language)));
        const read = Object.fromEntries(
          controls.map((each) => [each.path, shown(each)]).filter(([, it]) => it !== undefined),
        );
        expect(read).toMatchObject(leaves(value));
        for (const [path, block] of blocks)
          expect(JSON.parse(block.about)[1]).toBe(tree.read(value, JSON.parse(path)).type);
        for (const each of [...controls, ...blocks.values()]) {
          const names = [each.label, each.word, each.grip].filter((text) => text !== undefined);
          for (const text of names) expect(text).toMatch(/^[^{}]*\p{L}[^{}]*$|^[^{}]*[+×]?[^{}]+$/u);
          expect(each.isFaulty ?? false).toBe(false);
        }
      }
      expect(value).toEqual(before);
    },
  );

  it("gives every control a name of its own in its block", () => {
    for (const { script: value, actionType } of saved)
      for (const block of collect(draw(value, actionType)).blocks.values()) {
        const parts = block.rows.flatMap((row) => row.parts ?? []);
        const names = collect({ slots: [{ list: { blocks: [{ path: "", rows: [{ parts }] }] } }] }).controls;
        const said = names.filter(({ kind }) => !["drop", "more"].includes(kind)).map(({ label }) => label);
        // Two cases of one `if` say the same, and are told apart by where they stand.
        if (block.rows.filter((row) => row.parts).length < 3) expect(new Set(said).size).toBe(said.length);
      }
  });

  it("marks the block and the control that have a problem, and only those", () => {
    const wrong = script({ after: [forEach(pool("target", "add", 5000, "threat")), pool("self", "add", 1, "x")] });
    const { blocks, controls } = collect(draw(wrong));
    const faulty = [...blocks].filter(([, { problems }]) => problems.length).map(([path]) => JSON.parse(path));
    expect(faulty).toEqual([
      ["after", 0, "blocks", 0],
      ["after", 1],
    ]);
    expect(blocks.get('["after",0,"blocks",0]').problems[0].text).toBe(
      "Número: Digite um número inteiro de -999 a 999.",
    );
    expect(controls.filter(({ isFaulty }) => isFaulty).map(({ path }) => JSON.parse(path))).toEqual([
      ["after", 0, "blocks", 0, "amount", "number"],
      ["after", 1, "pool"],
    ]);
    // The choice that does not exist is still shown, so that nothing is changed without a word.
    expect(shown(controls.find(({ path }) => path === '["after",1,"pool"]'))).toBe("x");
  });

  it("names a choice that exists but does not fit this card, and keeps it chosen", () => {
    const value = script({ before: [{ type: "addDice", what: "extraWounds", amount: n(1) }] });
    const what = collect(draw(value, "achievement")).controls[0];
    expect([what.isFaulty, what.options.find(({ isChosen }) => isChosen).label]).toEqual([
      true,
      "somar ferimentos se acertar",
    ]);
  });

  it("leaves out a field that does not matter now", () => {
    const fields = (block) =>
      collect(draw(script({ after: [block] }))).controls.map(({ path }) => JSON.parse(path).slice(2).join("."));
    expect(fields({ ...pool("self", "add", 1, "wounds"), keep: "both" })).toContain("keep");
    expect(fields({ ...pool("self", "remove", 1, "wounds"), keep: "both" })).not.toContain("keep");
    const daze = { type: "changeCondition", who: "self", change: "add", condition: "dazed" };
    expect(fields(daze)).toContain("strength");
    expect(fields({ ...daze, change: "remove", strength: n(1) })).not.toContain("strength");
  });

  it("draws a sign over the list beside a number, whose own words are not to be seen", () => {
    const [value] = read("templates/scripts/parts.hbs").match(/<span class="script-from".*?<\/span>/);
    expect(value).toContain('data-tooltip-text="{{node.kinds.label}}"');
    expect(value).toMatch(
      /node\.kinds does="kind".*<i class="fa-solid fa-calculator" aria-hidden="true">.*fa-caret-down/,
    );
    // Chromium draws the arrow of a list in the colour of its words: with the one the other is gone.
    const css = read("styles/windows/script-editor.css");
    const hidden = css.split("{").filter((rule) => /[^-]color: transparent/.test(rule));
    expect(hidden).toHaveLength(1);
    expect(hidden[0]).toContain("appearance: none");
  });

  it("puts no quotes around a box to write in, and tells in words that a note is no rule", () => {
    const card = { actionType: "strike" };
    const note = script({ after: [{ type: "note", text: "O chão treme." }] });
    for (const language of Object.keys(languages)) {
      const say = sayIn(language);
      const { parts } = collect(draw(note, "strike", say)).blocks.get('["after",0]').rows[0];
      expect(parts.map(({ text }) => text ?? "[]").join("")).toMatch(/^[^"]*\[\]$/);
      const { parts: told, leftOut } = view.wordsOf(note, card, say);
      expect([told, leftOut.length]).toEqual([[], 1]);
      expect(leftOut[0]).toContain(say("ANIMAPRIME.CardText.Untold.note"));
    }
  });

  it("puts what can be done with a block in pairs that belong together", () => {
    const { actions } = view.asideView({ script: script({}), card: {}, at: ["after"], ways: [], canEdit: true }, pt);
    const ways = actions.map(({ way }) => way);
    expect(ways).toEqual(["up", "down", "in", "out", "duplicate", "copy", "paste", "remove"]);
  });

  it("shows every problem somewhere, whatever is damaged", () => {
    const places = (drawn) => [
      ...drawn.others,
      ...drawn.slots.flatMap(({ problems }) => problems),
      ...[...collect(drawn).blocks.values()].flatMap(({ problems }) => problems),
    ];
    const damaged = [
      ...[null, 5, "x", [], {}, { type: "gone", a: { b: 1 } }, { type: "if", branches: 5, else: {} }],
      ...[
        { type: "if", branches: [5, { test: null }] },
        { type: "require", test: { type: "all", tests: "x" } },
      ],
      ...[
        { ...pool("self", "add", 1, "threat"), who: 5, amount: "1", "x.y": 1 },
        { type: "note", text: { a: 1 } },
      ],
      ...[{ type: "forEachUnit", group: "enemies", condition: null, blocks: [need(always)] }],
    ];
    for (const block of damaged)
      for (const value of [script({ after: [block] }), { ...script({ before: [forEach(block)] }), extra: 1 }]) {
        const problems = validateScript(value, { actionType: "strike" });
        expect(problems.length).toBeGreaterThan(0);
        expect(places(draw(value))).toHaveLength(problems.length);
      }
    expect(places(draw(script({ after: "x" })))).toHaveLength(1);
  });

  it("says why it cannot show something that is no script of this version", () => {
    for (const value of ["x", [], { version: 2 }, 5]) {
      expect(draw(value).unreadable).toHaveLength(1);
      expect(view.asideView({ script: value, at: ["after"], ways: [] }, pt)).toEqual({});
    }
  });

  it("has nothing to press when it is only to be read", () => {
    for (const { script: value, actionType } of saved) {
      const { controls } = collect(draw(value, actionType, pt, false));
      expect(controls.every(({ isOff, kind }) => isOff && !["add", "drop", "more"].includes(kind))).toBe(true);
    }
  });

  it("shows only the parts a card has, and one it lacks when there is something in it", () => {
    const slots = (value, type) => view.slotsFor(value, { actionType: type }).map(({ id }) => id);
    expect(slots(script({}), "strike")).toEqual(["requirements", "before", "after"]);
    expect(slots(script({}), "power")).toEqual(["requirements", "after"]);
    expect(slots(script({ before: [{ type: "stop" }] }), "power")).toEqual(["requirements", "before", "after"]);
  });

  it("shows one list of effects, and no roll in its name, for a card that rolls nothing itself", () => {
    const labels = (value, type) => view.slotsFor(value, { actionType: type }).map(({ label }) => pt(label));
    const isOne = (type) => expect(labels(script({}), type), type).toEqual(["Requisitos", "Efeitos"]);
    for (const type of ["power", "extra", "reaction", "boost"]) isOne(type);
    for (const type of ["maneuver", "strike", "achievement"])
      expect(labels(script({}), type)).toEqual(["Requisitos", "Antes da rolagem", "Depois da rolagem"]);
    expect(draw(script({}), "boost").slots.map(({ as }) => as)).toEqual(["requirements", "effects"]);
    // Those of a boost run before the roll of the action it goes with.
    expect(view.slotsFor(script({}), { actionType: "boost" }).at(-1).id).toBe("before");
    // What is stored in the other part stays to be seen, and then both need their names.
    const both = ["Requisitos", "Antes da rolagem", "Depois da rolagem"];
    const stop = [{ type: "stop" }];
    expect(labels(script({ after: stop }), "boost")).toEqual(both);
    expect(view.targetOf("changePool", script({ after: stop }), ["after"], { actionType: "boost" })).toEqual([
      "before",
    ]);
  });
});

describe("a card that fires by itself", () => {
  const value = script({ after: [pool("cause", "add", { type: "eventWounds" }, "threat")] });
  const whoOf = (fires) => {
    const { controls } = collect(draw(value, "reaction", pt, true, fires));
    const { options, isFaulty } = controls.find(({ kind, path }) => kind === "select" && path.endsWith('"who"]'));
    return { offered: options.map(({ id }) => id), isFaulty };
  };
  it("offers what its event has: who caused it, a target, the wounds", () => {
    expect(whoOf("wounded")).toEqual({ offered: ["self", "target", "cause"], isFaulty: false });
    // What is chosen stays to be seen, and is marked.
    expect(whoOf("")).toEqual({ offered: ["cause", "self", "target"], isFaulty: true });
    expect(whoOf("roundEnd")).toEqual({ offered: ["cause", "self"], isFaulty: true });
  });
  it("has a new block with what fits, and may take one that can be put right there", () => {
    const card = { actionType: "reaction", fires: "turnStart" };
    const added = tree.put(
      script({}),
      { list: ["after"], index: 0 },
      [tree.newBlock(script({}), "changePool", ["after"], card)],
      card,
    );
    expect(validateScript(added.script, card)).toEqual([]);
    expect(tree.whyNot(script({}), ["after"], value.after, card)).toBeNull();
  });
  it("says for how long a condition is given, once it is asked for", () => {
    const card = { actionType: "power" };
    const block = tree.newBlock(script({}), "changeCondition", ["after"], card);
    let next = script({ after: [{ ...block, condition: "dazed" }] });
    const at = ["after", 0, "lasts"];
    const parts = () => collect(draw(next, "power")).controls.map(({ kind, path }) => [kind, path]);
    expect(parts()).toContainEqual(["add", view.pathText(at)]);
    expect(parts().some(([, path]) => path.includes("length"))).toBe(false);
    next = tree.write(next, at, tree.wanted(tree.fieldAt(next, at), tree.placeOf(next, at, card)));
    expect(parts()).toContainEqual(["drop", view.pathText(at)]);
    expect(parts().some(([, path]) => path.includes("length"))).toBe(true);
    expect(validateScript(next, card)).toEqual([]);
    expect(view.wordsOf(next, card, pt).parts[0].text).toContain("até o fim desta rodada");
  });
  it("offers no time for one that ends by its roll and says why, whatever time was chosen before", () => {
    const card = { actionType: "power" };
    const daze = { type: "changeCondition", who: "self", change: "add", condition: "dazed", lasts: "turns" };
    // A mistake in a field that is not shown any more.
    const timed = script({ after: [{ ...daze, length: n(5000) }] });
    expect(validateScript(timed, card)).toHaveLength(1);
    const why = "sem prazo: termina na rolagem do começo do turno";
    const seen = (value) => {
      const { blocks, controls } = collect(draw(value, "power"));
      const [block] = blocks.values();
      const text = block.rows[0].parts.map((part) => part.text ?? "").join("");
      return [text.includes(why), controls.some(({ path }) => /lasts|length/.test(path)), block.problems.length];
    };
    expect(seen(timed)).toEqual([false, true, 1]);
    for (const id of Object.keys(DOT_CLEANSE_FACE)) {
      const next = tree.write(timed, ["after", 0, "condition"], id);
      expect(seen(next)).toEqual([true, false, 0]);
      expect(validateScript(next, card)).toEqual([]);
      expect(view.wordsOf(next, card, pt).parts[0].text).not.toMatch(/termina|prazo|até/);
      // Nothing is given, so nothing ends.
      expect(seen(tree.write(next, ["after", 0, "change"], "remove"))).toEqual([false, false, 0]);
      // Nor is what was typed lost by a look at another one.
      expect(tree.write(next, ["after", 0, "condition"], "dazed")).toEqual(timed);
    }
  });
});

describe("a choice", () => {
  const card = { actionType: "power" };
  const picked = pool("self", "remove", { type: "chosen" }, "strike");
  const value = script({
    after: [
      choose({ Tributo: [pool("target", "add", 1, "threat")], "": [] }, { text: "E aí?" }),
      chooseNumber(0, 3),
      picked,
    ],
  });
  const rowsOf = (it, more = {}) => {
    const { blocks } = collect(draw(it, "power", pt, more.canEdit, more.fires));
    return blocks.get('["after",0]').rows;
  };
  const wordsIn = ({ parts }) => parts.map(({ text, area, number }) => text ?? (area ?? number)?.value ?? "").join("");

  it("reads as its question, then each option with its name and what it does", () => {
    const rows = rowsOf(value);
    expect(rows.map((row) => (row.parts ? wordsIn(row) : row.list ? row.list.path : row.more.word))).toEqual([
      "O usuário escolhe E aí? (no mínimo 1, no máximo 1): ",
      "Opção 1: Tributo",
      '["after",0,"branches",0,"blocks"]',
      "Opção 2: ",
      '["after",0,"branches",1,"blocks"]',
      "Outra opção",
    ]);
    const [, first] = rows;
    expect(first.parts[1].area.label).toBe("Opção 1, Nome");
    expect(first.parts[2].drop).toMatchObject({ path: '["after",0,"branches",0]', label: "Excluir esta opção" });
    // The last one cannot be taken away, and who may not edit gets no buttons.
    expect(rowsOf(script({ after: [choose({ A: [] })] }))[1].parts.some(({ drop }) => drop)).toBe(false);
    expect(rowsOf(value, { canEdit: false }).some(({ more }) => more)).toBe(false);
    // Cases keep their words.
    const cases = rowsOf(script({ after: [when(always, [])] }));
    expect(cases.find(({ more }) => more).more.word).toBe("Outro caso");
  });
  it("names an option as the place of the next block", () => {
    const place = (i) => view.placeName(value, ["after", 0, "branches", i, "blocks"], pt);
    expect([place(0), place(1)]).toEqual(["Escolher de uma lista › Tributo", "Escolher de uma lista › Opção 2"]);
  });
  it("is drawn, and marked, when an option is damaged", () => {
    const damaged = script({ after: [{ ...choose({ A: [] }), branches: [null, { name: 5, blocks: [] }] }] });
    const { blocks } = collect(draw(damaged, "power"));
    expect(blocks.get('["after",0]').problems).toHaveLength(2);
  });
  it("marks an option without a name at its name, and what that is for is not made up", () => {
    const { blocks, controls } = collect(draw(value, "power"));
    const reason = "ANIMAPRIME.Script.Problem.noName";
    expect(blocks.get('["after",0]').problems).toEqual([expect.objectContaining({ reason, repair: "" })]);
    const names = controls.filter(({ path }) => path.endsWith('"name"]'));
    expect(names.map(({ isFaulty }) => isFaulty)).toEqual([false, true]);
  });
  it("says which option has no name", () => {
    const both = script({
      after: [{ ...choose({ A: [] }), branches: ["", " "].map((name) => ({ name, blocks: [] })) }],
    });
    const { blocks } = collect(draw(both, "power"));
    expect(blocks.get('["after",0]').problems.map(({ text }) => text)).toEqual([
      "Opção 1: Dê um nome a esta opção: é ele que aparece na pergunta.",
      "Opção 2: Dê um nome a esta opção: é ele que aparece na pergunta.",
    ]);
  });
  it("gives a further option that is valid but for its name", () => {
    const at = ["after", 0, "branches"];
    const items = tree.wanted(tree.fieldAt(value, at), tree.placeOf(value, at, card));
    const next = tree.insert(value, tree.spotAt(value, at), items).script;
    expect(next.after[0].branches).toHaveLength(3);
    expect(validateScript(next, card).map(({ path, reason }) => [path[3], reason.split(".").at(-1)])).toEqual([
      [1, "noName"],
      [2, "noName"],
    ]);
  });
  it("offers the number that was chosen as an amount, but not in the requirements", () => {
    const kinds = (it, path) => collect(draw(it, "power")).controls.find((each) => each.path === path).options;
    const has = (options) => options.some(({ id }) => id === "chosen");
    expect(has(kinds(value, '["after",2,"amount"]'))).toBe(true);
    const asking = script({ requirements: [need(compare(n(1), "equal", n(1)))] });
    expect(has(kinds(asking, '["requirements",0,"test","left"]'))).toBe(false);
  });
  it("is marked at itself when it comes after dice, wherever it stands", () => {
    const reason =
      "Uma escolha não pode vir depois de dados que a mesma parte do script rola. Pergunte primeiro, role depois.";
    const { blocks } = collect(draw(script({ after: [rollDice(1, 6), forEach(chooseNumber(0, 3))] }), "power"));
    const late = blocks.get('["after",1,"blocks",0]');
    expect(late.problems).toMatchObject([
      { text: reason, repair: "", reason: "ANIMAPRIME.Script.Problem.choiceAfterDice", at: late.path },
    ]);
    // Whoever hears the handle hears the reason.
    expect([late.said, late.isFaulty]).toEqual([reason, true]);
    expect(blocks.get('["after",1]').problems).toEqual([]);
    const { blocks: before } = collect(draw(script({ after: [chooseNumber(0, 3), rollDice(1, 6)] }), "power"));
    expect([...before.values()].flatMap(({ problems }) => problems)).toEqual([]);
  });
  it("is not for a card that fires: not offered, refused, and marked where it already stands", () => {
    const fires = "struck";
    const offered = (more) =>
      view
        .paletteView({ script: script({}), card: { ...card, ...more }, at: ["after"], query: "" }, pt)
        .groups.flatMap(({ id, items }) => items.map((item) => [item.id, id]));
    expect(offered({})).toEqual(
      expect.arrayContaining([
        ["choose", "flow"],
        ["chooseNumber", "flow"],
      ]),
    );
    expect(offered({ fires }).filter(([id]) => id.startsWith("choose"))).toEqual([]);
    const why = "ANIMAPRIME.Script.Problem.nobodyChooses";
    expect(tree.whyNot(script({}), ["after"], [value.after[0]], { ...card, fires })).toBe(why);
    const { blocks, controls } = collect(draw(value, "power", pt, true, fires));
    const reasons = (path) =>
      blocks
        .get(path)
        .problems.map(({ reason }) => reason)
        .filter((reason) => !reason.endsWith("noName"));
    expect([0, 1, 2].map((i) => reasons(`["after",${i}]`))).toEqual([[why], [why], [why]]);
    expect(controls.find(({ path }) => path === '["after",2,"amount"]').isFaulty).toBe(true);
  });
  it("stands in patterns whose texts are in the language of the GM", () => {
    const texts = JSON.stringify(examples.map(({ script: it }) => it));
    expect(texts).toContain("Quanto foco quer gastar?");
    expect(texts).not.toContain("ANIMAPRIME.");
  });
});

describe("a warning", () => {
  const defense = { type: "stat", who: "target", stat: "defense" };
  const reason = "A pergunta mostra este número ao jogador que usa a carta. De um inimigo, ele é secreto.";
  it("stands at its block and its control, and is no mistake", () => {
    const value = script({ after: [chooseNumber(0, defense)] });
    const { blocks, controls } = collect(draw(value, "power"));
    const block = blocks.get('["after",0]');
    const text = `No máximo: ${reason}`;
    expect(block.problems).toMatchObject([{ text, isWarning: true, at: '["after",0,"most"]', repair: "" }]);
    expect([block.isFaulty, block.said]).toEqual([false, text]);
    const told = controls.filter(({ said }) => said);
    expect(told.map(({ path, said, isFaulty }) => [path, said, isFaulty])).toEqual([
      ['["after",0,"most"]', reason, false],
    ]);
    // It is read in words all the same.
    expect(view.wordsOf(value, { actionType: "power" }, pt).parts[0].text).toContain("defesa");
  });
  it("waits until there is no mistake", () => {
    const value = script({ after: [chooseNumber(0, defense), pool("self", "add", 5000, "threat")] });
    const { blocks, controls } = collect(draw(value, "power"));
    expect([...blocks.values()].map(({ problems }) => problems.map(({ isWarning }) => isWarning))).toEqual([
      [],
      [false],
    ]);
    expect(controls.filter(({ said }) => said).every(({ isFaulty }) => isFaulty)).toBe(true);
  });
});

describe("turns", () => {
  it("are given and taken in one sentence, on every card and also when it fires", () => {
    const at = '["after",0]';
    for (const [actionType, fires] of [
      ["power", ""],
      ["strike", undefined],
      ["extra", "roundEnd"],
    ]) {
      const card = { actionType, fires };
      const value = script({ after: [tree.newBlock(script({}), "changeTurns", ["after"], card)] });
      const { blocks, controls } = collect(draw(value, actionType, pt, true, fires));
      expect(blocks.get(at).problems).toEqual([]);
      expect(controls.map(({ path }) => JSON.parse(path).at(-1))).toEqual(["who", "amount", "number", "change"]);
      const { options } = controls.at(-1);
      expect(options.map(({ label }) => label)).toEqual([
        "a mais nesta rodada",
        "a perder",
        "ação a mais no turno em andamento",
      ]);
    }
  });
});

describe("what is drawn again", () => {
  /** A drawing in which the blocks to draw again are drawn again. */
  const patched = (value, blocks) => {
    if (Array.isArray(value)) return value.map((each) => patched(each, blocks));
    if (typeof value !== "object" || value === null) return value;
    const next = value.rows && blocks.find(({ path }) => path === value.path);
    return next ?? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, patched(inner, blocks)]));
  };
  it("is nothing without a change, and only the block with a change in it", () => {
    for (const { script: value, actionType } of saved) {
      const before = draw(value, actionType);
      expect(view.changedBlocks(before, draw(value, actionType))).toEqual([]);
      for (const { kind, path } of collect(before).controls.filter((each) => each.kind === "number")) {
        const after = draw(tree.write(value, JSON.parse(path), 5000), actionType);
        const blocks = view.changedBlocks(before, after);
        expect(
          blocks.map((block) => block.path),
          `${kind} ${path}`,
        ).toEqual([view.pathText(tree.nearest(value, JSON.parse(path)))]);
        expect(patched(before, blocks)).toEqual(after);
      }
    }
  });
  it("is all when nothing is drawn yet, or blocks came, went or changed places", () => {
    const [a, b] = [pool("self", "add", 1, "threat"), pool("self", "add", 2, "threat")];
    const before = draw(script({ after: [a, b] }));
    expect(view.changedBlocks(undefined, before)).toBeNull();
    expect(view.changedBlocks(before, draw(script({ after: [a] })))).toBeNull();
    expect(view.changedBlocks(before, draw({ version: 7 }))).toBeNull();
    expect(view.changedBlocks(before, draw(script({ after: [b, a] })))).toHaveLength(2);
  });
  it("is the outer block alone when it changed too", () => {
    // The inner change comes first, then one of the block around it.
    const branches = (amount, ...rest) => {
      const block = when(always, [pool("self", "add", amount, "threat")]);
      return draw(script({ after: [{ ...block, else: rest }] }));
    };
    const blocks = view.changedBlocks(branches(1), branches(2, pool("self", "add", 1, "threat")));
    expect(blocks.map(({ path }) => path)).toEqual(['["after",0]']);
  });
  it("is the block around a list that got longer", () => {
    const loop = (...blocks) => draw(script({ after: [forEach(...blocks), pool("self", "add", 1, "threat")] }));
    const inner = pool("target", "add", 1, "threat");
    const blocks = view.changedBlocks(loop(inner), loop(inner, inner));
    expect(blocks.map(({ path }) => path)).toEqual(['["after",0]']);
    expect(patched(loop(inner), blocks)).toEqual(loop(inner, inner));
  });
});

describe("a block added to the registry", () => {
  afterEach(() => delete BLOCKS.trial);
  it("is refused where what sets the card off does not have it", () => {
    BLOCKS.trial = { id: "trial", label: "x", summary: "x", fields: [], events: ["struck"] };
    const why = (fires) => tree.whyNot(script({}), ["after"], [{ type: "trial" }], { actionType: "extra", fires });
    expect([why("struck"), why("")]).toEqual([null, "ANIMAPRIME.Script.Problem.wrongTrigger"]);
  });
  it("is drawn, offered and explained without a line here", () => {
    const texts = {
      label: "Trial",
      summary: "try {who} with {amount}, then {blocks}",
      about: "What it does.",
    };
    const label = "ANIMAPRIME.Script.Field.";
    BLOCKS.trial = {
      id: "trial",
      label: "x.label",
      summary: "x.summary",
      slots: ["after"],
      fields: [
        { name: "who", kind: "choice", label: `${label}who`, options: [{ id: "me", label: "x.label" }] },
        { name: "amount", kind: "value", label: `${label}amount` },
        { name: "blocks", kind: "blocks", label: `${label}blocks` },
      ],
    };
    const say = (key, data) => {
      if (key.startsWith("x.")) return texts[key.slice(2)];
      return key.endsWith("About.block.trial") ? texts.about : pt(key, data);
    };
    const value = script({ after: [{ type: "trial", who: "me", amount: n(3), blocks: [{ type: "stop" }] }] });
    const drawn = draw(value, "strike", say);
    const { blocks, controls } = collect(drawn);
    expect(blocks.size).toBe(2);
    expect(controls.map((each) => [JSON.parse(each.path).slice(2).join("."), shown(each)])).toEqual([
      ["who", "me"],
      ["amount", "number"],
      ["amount.number", 3],
    ]);
    expect(blocks.get('["after",0]').rows[0].parts[0].text).toBe("Try ");
    const { groups } = view.paletteView(
      { script: value, card: { actionType: "strike" }, at: ["after"], query: "trial" },
      say,
    );
    expect(groups.flatMap(({ items }) => items)).toEqual([
      { id: "trial", group: "flow", label: "Trial", about: "What it does.", elsewhere: "" },
    ]);
  });
});

describe("the texts", () => {
  it.each(Object.keys(languages))("explain every block, value and test in %s", (language) => {
    for (const [kind, entries] of Object.entries({ block: BLOCKS, value: VALUES, test: TESTS }))
      for (const id of Object.keys(entries))
        expect(sayIn(language)(`ANIMAPRIME.ScriptEditor.About.${kind}.${id}`)).toMatch(/\p{L}.*\.$/u);
  });
});

describe("what may be added", () => {
  const palette = (more) =>
    view.paletteView({ script: script({}), card: { actionType: "strike" }, at: ["after"], query: "", ...more }, pt);
  const items = (more) => palette(more).groups.flatMap((group) => group.items);

  it("is what the registry offers this card, and says where it goes", () => {
    for (const actionType of ACTION_TYPES)
      for (const slot of Object.values(SLOTS)) {
        if (!isSlotShown(slot.id, { actionType })) continue;
        for (const { id, elsewhere } of items({ card: { actionType }, at: [slot.id] })) {
          const target = view.targetOf(id, script({}), [slot.id], { actionType });
          expect(tree.whyNot(script({}), target, [{ type: id }], { actionType })).toBeNull();
          expect(Boolean(elsewhere)).toBe(target[0] !== slot.id);
        }
        const offered = Object.values(BLOCKS).filter((entry) =>
          Object.values(SLOTS).some(
            (each) => isSlotShown(each.id, { actionType }) && isOffered(entry, { slot: each.id, actionType }),
          ),
        );
        expect(items({ card: { actionType }, at: [slot.id] })).toHaveLength(offered.length);
      }
    expect(items({ card: { actionType: "power" } }).map(({ id }) => id)).not.toContain("addDice");
  });
  it("can be searched, without accents and in the explanations too", () => {
    const found = (query) => items({ query }).map(({ id }) => id);
    expect(found("condicao")).toContain("changeCondition");
    expect(found("RESISTÊNCIA rolagem")).toEqual(["addDice"]);
    expect(found("curar")).toEqual(["changePool"]);
    // What has the words in its name comes alone, although others mention it.
    expect(found("para cada alvo")).toEqual(["forEachTarget"]);
    expect(palette({ query: "zzz" }).isEmpty).toBe(true);
  });
  it("names the place", () => {
    const value = script({ after: [when(always, [forEach()])] });
    const place = (at) => palette({ script: value, at }).place;
    expect(place(["after"])).toBe("Depois da rolagem");
    expect(place(["after", 0])).toBe("Depois da rolagem");
    expect(place(["after", 0, "branches", 0, "blocks"])).toBe("Se … senão");
    expect(place(["after", 0, "else"])).toBe("Se … senão › Senão");
    expect(place(["after", 0, "branches", 0, "blocks", 0, "blocks"])).toBe("Para cada alvo");
  });
  it("offers the examples that run on this card, told in words", () => {
    const offered = (actionType, query = "", fires = "") =>
      view.examplesView(examples, { card: { actionType, fires }, query }, pt).groups[0].items.map(({ label }) => label);
    expect(offered("strike")).toHaveLength(examples.length - 1);
    // It asks who set the card off.
    const spikes = "Espinhos: quem ataca ganha ameaça";
    expect(offered("reaction")).not.toContain(spikes);
    expect(offered("reaction", "", "struck")).toContain(spikes);
    expect(offered("power")).not.toContain("Dados de bônus contra cada alvo");
    expect(offered("power")).toContain("Curar um ferimento");
    expect(offered("strike", "ultimo suspiro")).toEqual(["Último Suspiro"]);
    const shipped = [{ name: "Empty", script: script({}) }, { name: "Old" }, saved[1]];
    expect(view.examplesView(shipped, { card: { actionType: "boost" }, query: "" }, pt).groups[0].items).toEqual([
      { index: 2, label: "Power Strike", about: "Adicione 2 dados de bônus à AÇÃO reforçada." },
    ]);
    // As this card would say it: a card that fires by itself says so, and names who set it off.
    const told = (actionType, fires) =>
      view.examplesView(examples, { card: { actionType, fires }, query: "ganha ameaca" }, pt).groups[0].items[0]?.about;
    expect(told("reaction", "struck")).toBe(
      "Dispara automaticamente depois de um GOLPE contra você. Adicione 1 de AMEAÇA ao atacante.",
    );
    // Both boxes of a card in one line.
    const both = [
      { name: "Both", script: script({ after: [pool("self", "add", 1, "threat"), pool("self", "add", 1, "strike")] }) },
    ];
    const card = { actionType: "power", hasEffect: true };
    expect(view.examplesView(both, { card, query: "golpe" }, pt).groups[0].items[0].about).toBe(
      "Adicione 1 de AMEAÇA a si mesmo. Adicione 1 dado de GOLPE a si mesmo.",
    );
  });
});

describe("in words", () => {
  const none = { faulty: [], parts: [], folded: "", leftOut: [] };
  const words = (value, card) => view.wordsOf(value, card, pt);

  it("has no text for a script with a problem, and tells which part to fix", () => {
    const value = script({ requirements: [need(always)], after: [pool("self", "add", 5000, "threat")] });
    const faulty = ["Depois da rolagem: corrija os problemas para ler isto em palavras."];
    expect(words(value, { actionType: "strike" })).toEqual({ ...none, faulty });
    expect(words(script({}), { actionType: "strike" })).toEqual(none);
  });
  it("is the text that the button copies into the boxes of the card, under their names where there are two", () => {
    const value = script({ after: [pool("self", "add", 2, "threat"), pool("target", "remove", 1, "strike")] });
    const one = "Adicione 2 de AMEAÇA a si mesmo";
    expect(words(value, { actionType: "strike" }).parts).toEqual([
      {
        label: "",
        text: `Depois que este GOLPE for resolvido, adicione 2 de AMEAÇA a si mesmo, e remova até 1 dado de GOLPE do alvo.`,
      },
    ]);
    const card = { actionType: "power", hasEffect: true, targetSide: "hostile" };
    expect(words(value, card).parts).toEqual([
      { label: "Efeito", text: `${one}.` },
      { label: "Além disso (efeito adicional)", text: "Remova até 1 dado de GOLPE de um alvo hostil." },
    ]);
    // By the card as it is typed.
    expect(words(value, { ...card, targetSide: "friendly" }).parts[1].text).toContain("um alvo amigável");
    const text = view.asideView({ script: value, card, at: ["after"], ways: [], canEdit: true }, pt).words;
    expect(text).toEqual({ ...words(value, card), hasAny: true });
  });
  it("tells what the requirements ask when the text says it another way, and what the text cannot say", () => {
    const focus = { type: "stat", who: "self", stat: "focus" };
    const paid = [need(compare(focus, "atLeast", n(1))), need(compare({ type: "targetCount" }, "equal", n(1)))];
    const value = script({
      requirements: paid,
      after: [pool("self", "remove", 1, "focus"), pool("target", "add", 1, "threat"), { type: "note", text: "x" }],
    });
    const told = words(value, { actionType: "power" });
    expect(told.parts).toEqual([{ label: "", text: "Gaste 1 dado de FOCO e adicione 1 de AMEAÇA a um alvo." }]);
    expect(told.folded).toBe("Use somente se você tiver pelo menos 1 dado de FOCO e houver exatamente 1 alvo.");
    expect(told.leftOut).toEqual([
      "Efeitos, bloco 3: Mostrar uma nota no cartão. Uma nota aparece no cartão do chat e não é regra.",
    ]);
    const empty = view.asideView({ script: script({}), card: { actionType: "power" }, at: ["after"], ways: [] }, pt);
    expect(empty.words).toEqual({ ...none, hasAny: false });
  });
  it("explains the chosen block, or the value the focus is in", () => {
    const value = script({ after: [when(compare(n(1), "less", n(2)), [])] });
    const chosen = (more) =>
      view.asideView({ script: value, card: {}, ways: [], canEdit: true, ...more }, pt).chosen?.label;
    expect(chosen({ at: ["after", 0] })).toBe("Se … senão");
    expect(chosen({ at: ["after", 0], about: ["test", "compare"] })).toBe("Comparar números");
    expect(chosen({ at: ["after"] })).toBeUndefined();
  });
});

// The clicks themselves need a page: everything between them is what the page says and what a click does.
it("lets a GM build Power Strike from nothing by what is on the screen", () => {
  const card = { actionType: "boost" };
  let value = script({});
  let at = ["after"];
  const says = () => view.paletteView({ script: value, card, at, query: "" }, pt).place;
  const add = (label) => {
    const { groups } = view.paletteView({ script: value, card, at, query: "" }, pt);
    const offer = groups.flatMap(({ items }) => items).find((item) => item.label === label);
    const spot = tree.spotAt(value, view.targetOf(offer.id, value, at, card));
    ({ script: value, path: at } = tree.put(value, spot, [tree.newBlock(value, offer.id, spot.list, card)]));
  };

  // "+ Adicionar bloco" below "Efeitos".
  at = JSON.parse(draw(value, card.actionType).slots.find(({ label }) => label === "Efeitos").list.path);
  expect(says()).toBe("Efeitos");
  add("Para cada alvo");
  expect(says()).toBe("Para cada alvo");
  add("Alterar esta rolagem");
  const { blocks, controls } = collect(draw(value, card.actionType));
  /** As it is read: the words, and what the controls between them show. */
  const reads = (part) => {
    const [[kind, it]] = Object.entries(part);
    if (kind === "text") return it;
    if (kind === "node") return it.parts.map(reads).join("");
    return kind === "select" ? it.options.find(({ isChosen }) => isChosen).label : it.value;
  };
  expect(blocks.get(view.pathText(at)).rows[0].parts.map(reads).join("")).toBe("adicionar dados de bônus: 1");
  const [amount, ...others] = controls.filter(({ kind }) => kind === "number");
  expect([amount.value, others]).toEqual([1, []]);
  value = tree.write(value, JSON.parse(amount.path), 2);

  expect(view.wordsOf(value, card, pt).parts).toEqual([
    { label: "", text: "Adicione 2 dados de bônus à AÇÃO reforçada." },
  ]);
  expect(validateScript(value, card)).toEqual([]);
  const shipped = saved.find(({ name }) => name === "Power Strike");
  const words = view.wordsOf(shipped.script, { actionType: shipped.actionType }, pt);
  expect(view.wordsOf(value, card, pt)).toEqual(words);
  expect(value.before[0].blocks[0]).toEqual({ what: "dice", ...shipped.script.before[0].blocks[0] });
});

it("is for the GM alone: nothing that others load knows of it", () => {
  const files = (folder) =>
    readdirSync(new URL(`../../src/${folder}`, import.meta.url), { recursive: true }).filter((name) =>
      name.endsWith(".mjs"),
    );
  for (const name of files(""))
    if (!/[\\/]script-[a-z]+\.mjs$/.test(name))
      expect(read(`src/${name.replaceAll("\\", "/")}`), name).not.toMatch(/apps\/script-|\.\/script-/);
});
