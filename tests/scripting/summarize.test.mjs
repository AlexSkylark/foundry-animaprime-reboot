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
  it("needs no singular or plural", () => {
    expect(after(repeat(1, pool("self", "add", 1, "strike"), condition("self", "remove", "dazed")))).toBe(
      "repeat (times: 1): (the user's strike dice: gain 1; the user's conditions: remove Dazed)",
    );
  });
});
