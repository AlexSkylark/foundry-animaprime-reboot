import { afterEach, expect, it, vi } from "vitest";
import { questionOf } from "../../src/documents/going-back.mjs";
import { sayIn } from "../apps/language.mjs";

afterEach(() => vi.unstubAllGlobals());

const NAMES = { A: "Toren", B: "Garra", C: "Garra" };
/** The paragraphs of the question and its labels, as the GM reads them. */
function read(ids, isRestart = false, { language = "pt-BR", messages = [] } = {}) {
  const localize = sayIn(language);
  const getListFormatter = () => new Intl.ListFormat(language);
  vi.stubGlobal("game", { i18n: { localize, getListFormatter }, messages: { contents: messages } });
  vi.stubGlobal("foundry", { utils: { escapeHTML: (text) => text.replaceAll("<", "&lt;") } });
  const { window, content, yes } = questionOf(ids, isRestart, (id) => NAMES[id] ?? null);
  const texts = content.split("</p>").map((text) => text.replace("<p>", ""));
  return { title: localize(window.title), yes: localize(yes), first: texts[0], turns: texts[1].split(":")[0] };
}

it("speaks of one turn and of several, and of each unit once", () => {
  expect(read(["A", "A"])).toEqual({
    title: "Voltar a este turno",
    yes: "Voltar ao turno",
    first: "Toren volta a agir, no início do turno e sem nada usado ainda.",
    turns: "O turno de Toren é desfeito",
  });
  expect(read(["A", "A", "B"]).turns).toBe("Os 2 turnos de Toren e Garra são desfeitos");
  expect(read(["A", "A", "B", "A"]).turns).toBe("Os 3 turnos de Toren e Garra são desfeitos");
  // Two of one name are two.
  expect(read(["B", "B", "C"]).turns).toBe("Os 2 turnos de Garra e Garra são desfeitos");
  expect(read(["A", "A"], false, { language: "en" }).turns).toBe("The turn of Toren is undone");
  expect(read(["A", "A", "B"], false, { language: "en" }).turns).toBe("The 2 turns of Toren and Garra are undone");
});

it("says that a turn in progress starts over", () => {
  expect(read(["A", "A"], true)).toEqual({
    title: "Recomeçar este turno",
    yes: "Recomeçar o turno",
    first: "Toren continua agindo, do início do turno e sem nada usado ainda.",
    turns: "O turno de Toren é desfeito",
  });
  expect(read(["A", "A"], true, { language: "en" })).toMatchObject({
    title: "Start this turn over",
    yes: "Start the turn over",
  });
});

it("names a unit that is gone by its last card, and never calls it unknown", () => {
  const card = (alias, unit, actor = null) => ({ speaker: { alias }, system: { unit, actor } });
  const plain = [{ speaker: { alias: "GM" }, system: {} }, { speaker: { alias: "GM" } }];
  const turnsOf = (id, ...messages) => read(["A", "A", id], false, { messages: [...messages, ...plain] }).turns;
  const COPY = "Scene.s.Token.t1.Actor.a";
  expect(turnsOf(COPY, card("Lobo", "Scene.s.Token.t1"), card("Lobo Cinzento", "Scene.s.Token.t1"))).toBe(
    "Os 2 turnos de Toren e Lobo Cinzento são desfeitos",
  );
  expect(turnsOf("Actor.w", card("Lira", "Scene.s.Token.t2", "Actor.w"))).toContain("Toren e Lira");
  expect(turnsOf("Actor.w", card("Lira", "Actor.w"))).toContain("Toren e Lira");
  // The cards of another token, and one that was hidden.
  const others = [card("Outro", "Scene.s.Token.t11"), card("", "Scene.s.Token.t1")];
  expect(turnsOf(COPY, ...others)).toBe("Os 2 turnos de Toren e uma unidade que saiu do combate são desfeitos");
});
