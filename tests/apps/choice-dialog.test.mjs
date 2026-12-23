import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeWindow, fakeFoundry, settled } from "./fake-window.mjs";
import { languages, sayIn } from "./language.mjs";

vi.stubGlobal("foundry", fakeFoundry());
const { chooseFor } = await import("../../src/apps/choice-dialog.mjs");
const { choiceView, readChoice } = await import("../../src/apps/choice-view.mjs");

const ask = (more) => ({
  ...{ name: "Mood", text: "Which?", about: null, kind: "options", options: ["Rage", "", "Calm"], least: 1, most: 1 },
  ...{ index: 0, path: ["after", 0], isWrong: false, ...more },
});
const number = (least, most) => ask({ kind: "number", options: [], least, most });
const show = (one, refusal = "") => choiceView(one, refusal, sayIn("pt-BR"));

describe("what is asked", () => {
  it("has the card, the words of the GM, and each option, by its number when it has no name", () => {
    const { head, body } = show(ask());
    expect([head.name, head.facts, body.text]).toEqual(["Mood", [], "Which?"]);
    expect(body.rows).toEqual([
      { value: 0, name: "Rage" },
      { value: 1, name: "Opção 2" },
      { value: 2, name: "Calm" },
    ]);
    expect([body.isOne, show(ask({ most: 2 })).body.isOne, show(ask({ least: 0 })).body.isOne]).toEqual([
      ...[true, false, false],
    ]);
  });

  it("says whom it is about, but no name of a unit that players do not see", () => {
    expect(show(ask({ about: "Drone" })).head.facts).toEqual(["Sobre Drone"]);
    expect(show(ask({ about: "" })).head.facts).toEqual(["Sobre Desconhecido"]);
  });

  it("says how many are to be chosen", () => {
    const rules = [ask(), ask({ least: 2, most: 2 }), ask({ least: 0, most: 2 }), ask({ most: 3 }), number(0, 2)];
    expect(rules.map((one) => show(one).body.rule)).toEqual([
      "Escolha uma opção",
      "Escolha 2 opções",
      "Escolha até 2, ou nenhuma",
      "Escolha de 1 a 3 opções",
      "Escolha um número de 0 a 2",
    ]);
  });

  it("has a button for each of a few numbers, and a field for one of many", () => {
    expect(show(number(1, 3)).body).toMatchObject({ tiles: [1, 2, 3], written: null, isOne: true });
    expect(show(number(0, 8)).body).toMatchObject({ tiles: [], written: { least: 0, most: 8 } });
  });

  it("has every text in both languages", () => {
    const keys = (value) =>
      typeof value === "string" ? [] : Object.entries(value).flatMap(([k, v]) => [k, ...keys(v)]);
    expect(keys(languages["pt-BR"].ANIMAPRIME.Choice)).toEqual(keys(languages.en.ANIMAPRIME.Choice));
  });
});

it("marks every option as one that can be picked, by a sign and not for who listens", () => {
  const template = readFileSync(new URL("../../templates/dialogs/choice.hbs", import.meta.url), "utf8");
  // The frame of the focus is on the first one before anything is chosen, so a number needs the sign as well.
  const options = template.match(/<label .*<\/label>/g);
  expect(options.map((one) => /question__(\w+)/.exec(one)[1])).toEqual(["tile", "row"]);
  // Styles fill it once the control right before it is chosen.
  for (const option of options)
    expect(option).toMatch(/<input [^>]*name="choice"[^>]*><i class="ap-diamond" aria-hidden="true"><\/i>/);
  const styles = readFileSync(new URL("../../styles/windows/options-dialog.css", import.meta.url), "utf8");
  expect(styles).toMatch(/\.question__body label \{[^}]*[^]*?> :checked \+ \.ap-diamond/);
});

it("takes only what the card offers", () => {
  const read = (one, ...values) => readChoice(one, values);
  expect([read(ask(), "2"), read(ask()), read(ask(), "0", "1")]).toEqual([[2], null, null]);
  expect([read(ask({ least: 0, most: 2 })), read(ask({ least: 0, most: 2 }), "0", "2")]).toEqual([[], [0, 2]]);
  expect([read(number(0, 2), "0"), read(number(0, 2), "3"), read(number(0, 2)), read(number(0, 9), "")]).toEqual([
    ...[0, null, null, null],
  ]);
  expect([read(number(0, 9), "1.5"), read(number(0, 9), "x")]).toEqual([null, null]);
});

describe("the dialog", () => {
  let values;
  beforeEach(() => {
    values = [];
    vi.stubGlobal("game", { i18n: { localize: sayIn("pt-BR") } });
    vi.stubGlobal(
      "FormData",
      class {
        getAll = () => values;
      },
    );
  });

  const opened = async (one) => {
    const answer = chooseFor(one);
    await settled();
    return { answer, dialog: FakeWindow.last };
  };

  it("stays open with the reason until the choice fits, and never draws the fields again", async () => {
    const { answer, dialog } = await opened(ask());
    expect(dialog.focused).toEqual(['[name="choice"]']);
    expect(dialog.drawn.body.rootId).toBe(dialog.id);
    await dialog.submit();
    expect(dialog.drawn.refusal.text).toBe(languages["pt-BR"].ANIMAPRIME.Choice.DoesNotFit);
    expect([dialog.isOpen, dialog.lastParts]).toEqual([true, ["refusal"]]);
    // Nothing was chosen, so it cannot say that a choice was wrong.
    for (const { ANIMAPRIME } of Object.values(languages))
      expect(ANIMAPRIME.Choice.DoesNotFit).not.toMatch(/Essa escolha|^That/);
    values = ["2"];
    await dialog.input({ name: "choice" });
    expect([dialog.drawn.refusal.text, dialog.lastParts]).toEqual(["", ["refusal"]]);
    await dialog.submit();
    expect(await answer).toEqual([2]);
  });

  it("says when it asks again because things have changed, and stops when it is closed", async () => {
    const { answer, dialog } = await opened(ask({ isWrong: true }));
    expect(dialog.drawn.refusal.text).toBe(languages["pt-BR"].ANIMAPRIME.Choice.Changed);
    await dialog.click("cancel");
    expect(await answer).toBeNull();
  });
});
