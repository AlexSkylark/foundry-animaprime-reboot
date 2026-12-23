import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { convertLegacyScripts } from "../../src/scripting/convert.mjs";
import { summarize } from "../../src/scripting/summarize.mjs";
import * as t from "./helpers.mjs";

const { always, compare, condition, forEach, n, pool, repeat, script, stat, when } = t;

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const languages = { en: read("../../lang/en.json"), pt: read("../../lang/pt-BR.json") };
/** As game.i18n.format does. */
const formatIn = (language) => (key, data) => {
  const text = key.split(".").reduce((inner, part) => inner?.[part], languages[language]);
  if (typeof text !== "string") throw new Error(`No text for ${key}`);
  return text.replace(/\{(\w+)\}/g, (_match, name) => data[name]);
};
const both = (value, slot) => [summarize(value, slot, formatIn("en")), summarize(value, slot, formatIn("pt"))];
const after = (...blocks) =>
  summarize(script({ after: blocks }), "after", formatIn("en")).replace("After the roll: ", "");
const saved = (name) => read("saved-v1.json").find((card) => card.name === name).script;

it("a choice, in English and Portuguese", () => {
  const value = script({
    after: [
      t.choose({ Tribute: [pool("target", "remove", 2, "strike")], Wrath: [] }, { text: "Your answer?" }),
      t.chooseNumber(0, stat("self", "charge")),
      pool("self", "remove", t.chosen, "charge"),
    ],
  });
  expect(both(value, "after")).toEqual([
    "After the roll: the user chooses \"Your answer?\" (at least 1, at most 1): [Tribute] the target's strike dice: lose 2; [Wrath] do nothing; the user chooses a number from 0 to the user's charge dice; the user's charge dice: lose the number chosen",
    'Depois da rolagem: o usuário escolhe "Your answer?" (no mínimo 1, no máximo 1): [Tribute] dados de golpe do alvo: perder 2; [Wrath] não fazer nada; o usuário escolhe um número de 0 a dados de carga do usuário; dados de carga do usuário: perder número escolhido',
  ]);
});

describe("the surveyed cards, in English and Portuguese", () => {
  it("Tactical Assist", () => {
    expect(both(saved("Tactical Assist"), "requirements")).toEqual([
      'Before using the action: require: number of targets = 1, or refuse with "This ACTION needs a single target!"; require: the user\'s focus dice > 0, or refuse with "Not enough FOCUS dice to use this ACTION."',
      'Antes de usar a ação: exigir: número de alvos = 1, ou recusar com "This ACTION needs a single target!"; exigir: dados de foco do usuário > 0, ou recusar com "Not enough FOCUS dice to use this ACTION."',
    ]);
    expect(both(saved("Tactical Assist"), "after")).toEqual([
      "After the roll: the user's focus dice: lose 1; the target's conditions: add Supported",
      "Depois da rolagem: dados de foco do usuário: perder 1; condições do alvo: adicionar Apoiado",
    ]);
  });
  it("Focus Mind", () => {
    expect(both(saved("Focus Mind"), "after")).toEqual([
      "After the roll: the user's focus dice: set to the user's maximum focus dice",
      "Depois da rolagem: dados de foco do usuário: mudar para máximo de dados de foco do usuário",
    ]);
  });
  it("Power Strike", () => {
    expect(both(saved("Power Strike"), "before")).toEqual([
      "Before the roll: for each target, add bonus dice: 2",
      "Antes da rolagem: para cada alvo, adicionar dados de bônus: 2",
    ]);
  });
  it("the one that takes a strike die", () => {
    const { script: value } = convertLegacyScripts({ type: "extra", scriptAfterResolve: "target.strikeDice -= 1;" });
    expect(both(value, "after")).toEqual([
      "After the roll: the target's strike dice: lose 1",
      "Depois da rolagem: dados de golpe do alvo: perder 1",
    ]);
  });
});

describe("how sentences are put together", () => {
  const note = (text) => ({ type: "note", text });
  it("leaves out what is empty", () => {
    expect(after()).toBe("do nothing");
    expect(after(note("  "), note("Hi"))).toBe('show a note; show a note: "Hi"');
    expect(after(forEach(), when(always, []))).toBe("for each target, do nothing; if 1 = 1: do nothing");
    const bare = { version: 1, requirements: [{ type: "require", test: always }] };
    expect(both(bare, "requirements")).toEqual([
      "Before using the action: require: 1 = 1",
      "Antes de usar a ação: exigir: 1 = 1",
    ]);
    expect(both(bare, "after")).toEqual(["After the roll: do nothing", "Depois da rolagem: não fazer nada"]);
  });
  it("says of a transfer that it is up to the amount", () => {
    expect(both(script({ after: [t.transfer("target", "self", 2, "strike")] }), "after")).toEqual([
      "After the roll: transfer strike dice from the target to the user: up to 2",
      "Depois da rolagem: transferir dados de golpe do alvo para o usuário: até 2",
    ]);
  });
  it("shows what stands inside a block, whatever follows", () => {
    const [a, b] = [note("a"), note("b")];
    expect(after(forEach(a), b)).toBe('for each target, show a note: "a"; show a note: "b"');
    expect(after(forEach(a, b))).toBe('for each target, (show a note: "a"; show a note: "b")');
    expect(after(when(always, [when(always, [a])], [b]))).toBe(
      'if 1 = 1: (if 1 = 1: show a note: "a"); otherwise: show a note: "b"',
    );
  });
  it("goes through branches and tests in order", () => {
    const branch = (left) => ({ test: compare(n(left), "less", stat("target", "wounds")), blocks: [{ type: "stop" }] });
    expect(after({ type: "if", branches: [branch(1), branch(2)] })).toBe(
      "if 1 < the target's wounds: stop here; otherwise, if 2 < the target's wounds: stop here",
    );
    const tests = [{ type: "roll", result: "hit" }, { type: "not", test: always }, always];
    expect(after(when({ type: "all", tests }, []))).toBe(
      "if (the strike hit and it is not true that 1 = 1 and 1 = 1): do nothing",
    );
    expect(after(when({ type: "any", tests }, []))).toBe(
      "if (the strike hit or it is not true that 1 = 1 or 1 = 1): do nothing",
    );
  });
  it("says what is optional only where it matters", () => {
    const wound = pool("target", "add", 1, "wounds");
    expect(after(wound, { ...wound, keep: "everything" })).toBe(
      "the target's wounds: gain 1 (a wound takes threat, strike, edge and guard dice, the counter and all conditions); the target's wounds: gain 1 (a wound takes nothing else)",
    );
    const lost = { ...pool("target", "remove", 1, "wounds"), keep: "both" };
    expect(after(lost, { ...pool("target", "add", 1, "charge"), keep: "both" })).toBe(
      "the target's wounds: lose 1; the target's charge dice: gain 1",
    );
    const daze = condition("self", "add", "dazed", n(2));
    expect(after(daze, { ...daze, change: "remove" })).toBe(
      "the user's conditions: add Dazed (strength: 2); the user's conditions: remove Dazed",
    );
    const brief = { ...condition("target", "add", "dazed"), lasts: "rounds", length: n(2) };
    expect(after(brief, { ...brief, change: "remove" })).toBe(
      "the target's conditions: add Dazed (ends after rounds, this one included: 2); the target's conditions: remove Dazed",
    );
    expect(after({ ...brief, condition: "burning" })).toBe("the target's conditions: add Burning");
  });
  it("says that a division is rounded down", () => {
    const half = { type: "divide", left: stat("self", "charge"), right: n(2) };
    expect(both(script({ before: [{ type: "addDice", amount: half }] }), "before")).toEqual([
      "Before the roll: add bonus dice: (the user's charge dice ÷ 2, rounded down)",
      "Antes da rolagem: adicionar dados de bônus: (dados de carga do usuário ÷ 2, arredondado para baixo)",
    ]);
  });
  it("reads the newer blocks", () => {
    const blocks = [
      t.rollDice(1, 6),
      when(compare(t.total, "atMost", t.pick("smaller", n(3), t.unitCount("allies"))), [
        { ...t.forEachUnit("enemies", condition("unit", "remove", "shielded")), condition: "marked" },
      ]),
      { type: "disarmBoost", who: "target" },
    ];
    expect(both(script({ after: blocks }), "after")).toEqual([
      "After the roll: roll dice (how many: 1, sides: 6); if total of the script's dice ≤ the smaller of (3, number of allies): (for each one of the enemies (only those with Marked), the unit in question's conditions: remove Shielded); the target's armed boost is lost",
      "Depois da rolagem: rolar dados (quantos: 1, lados: 6); se total dos dados do script ≤ o menor entre (3, número de aliados): (para cada um dos inimigos (só os que têm Marcado), condições do combatente em questão: remover Protegido); o reforço armado do alvo é perdido",
    ]);
    const before = [
      t.changeRoll("ignoredResistance", t.roundNumber),
      when(t.lookAt("target", "vulnerable"), [t.changeRoll("dice", 2)]),
    ];
    expect(both(script({ before }), "before")).toEqual([
      "Before the roll: ignore points of resistance: round number; if the target looks at least vulnerable: add bonus dice: 2",
      "Antes da rolagem: ignorar pontos de resistência: número da rodada; se o alvo parece no mínimo vulnerável: adicionar dados de bônus: 2",
    ]);
  });
  it("needs no singular or plural", () => {
    expect(after(repeat(1, pool("self", "add", 1, "strike"), condition("self", "remove", "dazed")))).toBe(
      "repeat (times: 1): (the user's strike dice: gain 1; the user's conditions: remove Dazed)",
    );
  });
});
