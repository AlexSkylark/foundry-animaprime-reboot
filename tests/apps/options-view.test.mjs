import { describe, expect, it } from "vitest";
import { optionsOf, skillOptions } from "../../src/apps/action-options.mjs";
import { firstChoices, optionsView, stepChoice } from "../../src/apps/options-view.mjs";
import { achievementCard, goal, maneuverCard, otherCard, strikeCard, unit } from "../net/action-helpers.mjs";
import { sayIn } from "./language.mjs";

const hero = unit("hero");
const foe = (id, rest) => unit(id, { type: "adversity", ...rest });
const show = (options, { choices = firstChoices(options), refusal = "", language = "pt-BR" } = {}) =>
  optionsView(options, choices, refusal, sayIn(language));
const strike = (targets, { card, ...reader } = {}) =>
  optionsOf({ card: strikeCard({ maxTargets: 5, ...card }), owner: hero, targets }, reader);

describe("the numbers of a strike", () => {
  const options = strike(["a", "b", "c"].map((id) => foe(id)));
  const press = (names) =>
    names.reduce((all, name) => ({ ...all, ...stepChoice(options, all, `step.${name}`) }), firstChoices(options));
  const valuesOf = (choices, field) => ["0", "1", "2"].map((i) => choices[`${field}.${i}`]);

  it("share strike and focus dice among all targets, however fast somebody clicks", () => {
    const choices = press([...Array(5).fill("strikeDice.0.1"), "strikeDice.1.1", ...Array(3).fill("focusDice.2.1")]);
    expect(valuesOf(choices, "strikeDice")).toEqual([3, 0, 0]);
    expect(valuesOf(choices, "focusDice")).toEqual([0, 0, 2]);
    const { free, targets } = show(options, { choices }).body;
    expect(free.map(({ left, isUsedUp }) => [left, isUsedUp])).toEqual([
      [0, true],
      [0, true],
    ]);
    // Off for everybody, and − only where there is something to give back.
    expect(targets.map(({ counters }) => counters[0].more.isDisabled)).toEqual([true, true, true]);
    expect(targets.map(({ counters }) => counters[0].less.isDisabled)).toEqual([false, true, true]);
  });

  it("come down to 0 at most when fewer dice are free by now than are chosen", () => {
    const choices = press([...Array(2).fill("strikeDice.0.1"), "strikeDice.1.1"]);
    const poorer = { ...options, budget: { strikeDice: 1, focusDice: 0 } };
    const [{ left, isUsedUp }] = show(poorer, { choices }).body.free;
    expect([left, isUsedUp]).toEqual([0, true]);
    const [first, second] = show(poorer, { choices }).body.targets.map(({ counters }) => counters[0]);
    expect([first.value, first.more.isDisabled, second.value, second.more.isDisabled]).toEqual([2, true, 1, true]);
    expect(stepChoice(poorer, choices, "step.strikeDice.0.-1")).toEqual({ "strikeDice.0": 0 });
    expect(stepChoice(poorer, choices, "step.strikeDice.1.-1")).toEqual({ "strikeDice.1": 0 });
  });

  it("do not go below 0, and bonus dice and extra successes have no pool", () => {
    const choices = press(["bonusDice.0.-1", "bonusDice.1.1", "bonusDice.1.1", "modifier.0.1"]);
    expect(valuesOf(choices, "bonusDice")).toEqual([0, 2, 0]);
    expect(choices["modifier.0"]).toBe(1);
  });

  it("have a spoken name that says of whom and how many", () => {
    const [{ label, more }] = show(options, { choices: press(["strikeDice.0.1"]) }).body.targets[0].counters;
    expect([label, more.label, more.name]).toEqual(["Golpe, a: 1", "Golpe, a: mais um", "step.strikeDice.0.1"]);
  });

  it("have a line for every target, one or five, and no focus for who has none", () => {
    for (const count of [1, 3, 5]) {
      const targets = Array.from({ length: count }, (_, i) => foe(`t${i}`));
      expect(show(strike(targets)).body.targets).toHaveLength(count);
    }
    const npc = optionsOf({ card: strikeCard(), owner: foe("a"), targets: [hero] });
    const { free, targets } = show(npc).body;
    expect([free.length, targets[0].counters.length]).toEqual([1, 3]);
  });

  it("leave a focus counter at the targets that have one when there are no focus dice any more", () => {
    const poorer = { ...options, budget: { strikeDice: 3, focusDice: 0 } };
    const { free, targets } = show(poorer, { choices: { ...firstChoices(poorer), "focusDice.1": 1 } }).body;
    expect(free.map(({ sign, left, isUsedUp }) => [sign, left, isUsedUp])).toEqual([
      ["strike", 3, false],
      ["focus", 0, true],
    ]);
    expect(targets.map(({ counters }) => counters.length)).toEqual([3, 4, 3]);
  });
});

describe("what is said of a target", () => {
  const told = (options) => show(options).body.targets.map(({ facts, need }) => [facts, need]);

  it("of an enemy, to a player: its wounds and a word for its threat, and never what is needed", () => {
    expect(told(strike([foe("a", { pools: { wounds: 1, threatDice: 3 } })]))).toEqual([
      [["1 ferimento", "Exposto"], ""],
    ]);
    expect(told(strike([foe("a", { pools: { wounds: 3 } })]))[0][0][0]).toBe("A nocaute");
  });

  it("of an enemy, to the Gamemaster: the numbers and the total that hits, scale included", () => {
    const facts = ["Ferimentos 0 / 3", "Ameaça 0", "Defesa 5"];
    expect(told(strike([foe("a")], { known: [true] }))).toEqual([[facts, "Acerta com 6 sucessos"]]);
    const need = (powerScale) => told(strike([foe("a", { powerScale })], { known: [true] }))[0][1];
    expect(need(-1)).toBe("Acerta com 6 sucessos · Escala de poder: cada sucesso conta\u00a0×2");
    expect(need(2)).toBe("Acerta com 6 sucessos · Escala de poder: cada sucesso conta\u00a0÷4");
  });

  it("of an enemy of another power scale, to a player: that too, in the same words, without the total (Q46)", () => {
    const secret = {
      defense: 4321,
      maxWounds: 9191,
      conditions: { shielded: 7171 },
      pools: { wounds: 1, threatDice: 0 },
    };
    const at = (powerScale) => strike([foe("a", { ...secret, powerScale })]);
    const need = (powerScale, language) => show(at(powerScale), { language }).body.targets[0].need;
    expect([-1, 0, 2].map((powerScale) => need(powerScale))).toEqual([
      "Escala de poder: cada sucesso conta\u00a0×2",
      "",
      "Escala de poder: cada sucesso conta\u00a0÷4",
    ]);
    expect(need(1, "en")).toBe("Power scale: each success counts\u00a0÷2");
    expect(JSON.stringify(show(at(2)))).not.toMatch(/4321|11492|11493|9191|7171|Acerta/);
  });

  it("of a goal: how far it is, or that the roll hampers it", () => {
    const achieve = (target) =>
      optionsOf({ card: achievementCard(), owner: hero, targets: [target] }, { known: [target.side === "friendly"] });
    expect(told(achieve(goal("g", { pools: { progressDice: 2 } })))).toEqual([
      [["Objetivo do grupo", "2 / 6"], "Conclui com 6 sucessos"],
    ]);
    expect(told(achieve(goal("g", { side: "hostile" })))).toEqual([
      [["Objetivo dos inimigos", "Você atrapalha: ele perde progresso"], ""],
    ]);
  });
});

describe("the lines around them", () => {
  const added = (action) => show(optionsOf({ owner: hero, ...action })).body.added;

  it("say which dice are added without being chosen", () => {
    const owner = unit("hero", { conditions: { empowered: true }, pools: { edgeDice: 2 } });
    expect(added({ card: strikeCard(), owner, targets: [foe("a"), foe("b")] })).toBe(
      "Entram sozinhos: a ameaça de cada alvo, 2 dados de vantagem, 1 dado de Fortalecido.",
    );
    expect(added({ card: achievementCard(), targets: [goal("g")] })).toBe("Entram sozinhos: o progresso do objetivo.");
    expect(added({ card: achievementCard(), targets: [goal("g", { side: "hostile" })] })).toBe("");
    expect(added({ card: otherCard("power"), targets: [foe("a")] })).toBe("");
  });

  it("say what the owner adds to a maneuver", () => {
    const owner = unit("hero", { conditions: { quickened: 2, supported: 1 }, pools: { edgeDice: 1 } });
    expect(added({ card: maneuverCard(), owner, targets: [] })).toBe(
      "Entram sozinhos: 2 dados de Acelerado, 1 dado de Apoiado, 1 dado de vantagem.",
    );
  });

  it("say what scripts and an armed boost have given, by target only where it differs", () => {
    const given = (dice, abilityFactor = dice.map(() => 1), modifier = dice.map(() => 0)) => ({
      ...{ dice, abilityFactor, modifier },
    });
    const said = (options) => show(options).body.added.replace(/^Entram sozinhos: (a ameaça [^,.]*(, )?)?/, "");
    const at = (amounts) => said(strike([foe("a"), foe("b")], { given: amounts }));
    expect(at(given([2, 2]))).toBe("2 dados de efeitos.");
    expect(at(given([0, 1]))).toBe("1 dado de efeitos contra b.");
    expect(at(given([1, 0], [3, 1]))).toBe("1 dado de efeitos contra a, os dados da própria carta ×3 contra a.");
    expect(at(given([0, 0]))).toBe(".");
    expect(at(given([1, 1], undefined, [2, 2]))).toBe("1 dado de efeitos, 2 sucessos extras de efeitos.");
    // Taken are only those that are there.
    const fewer = strike([foe("a"), foe("b")], { given: given([0, 0], undefined, [0, -2]) });
    const byHand = (count) => show(fewer, { choices: { ...firstChoices(fewer), "modifier.1": count } }).body.added;
    expect(byHand(0)).toBe("Entram sozinhos: a ameaça de cada alvo.");
    expect(byHand(1)).toMatch(/, 1 sucesso a menos por efeitos contra b\.$/);
    expect(byHand(5)).toMatch(/, 2 sucessos a menos por efeitos contra b\.$/);
    const maneuver = optionsOf({ card: maneuverCard(), owner: hero, targets: [] }, { given: given([3]) });
    expect(said(maneuver)).toBe("3 dados de efeitos.");
    // They do not count where the rules leave them out (Q38).
    const onGoal = (side) =>
      optionsOf(
        { card: achievementCard(), owner: hero, targets: [goal("g", { side })] },
        { given: given([2], [1], [1]) },
      );
    expect(said(onGoal("friendly"))).toBe("o progresso do objetivo, 2 dados de efeitos, 1 sucesso extra de efeitos.");
    expect(said(onGoal("hostile"))).toBe("");
  });

  it("say what the card costs and rolls, and what the gold button does", () => {
    const said = (options) => {
      const { head, foot } = show(options);
      return [...head.facts, head.aside, foot.buttons.map(({ label }) => label).join(" / ")];
    };
    const pair = strike([foe("a"), foe("b")], { card: { cost: 2, roll: { dice: 3, modifier: 0 } } });
    expect(said(pair)).toEqual(["Custa 2 de carga", "rola 3d por alvo", "", "Cancelar / Rolar golpe"]);
    expect(said(strike([foe("a")], { isPaid: true }))[0]).toBe("Carga já paga");
    const power = optionsOf({ card: otherCard("power"), owner: hero, targets: [] });
    expect(said(power)).toEqual(["Sem custo", "", "Cancelar / Usar"]);
    expect(said(skillOptions("Forte", { rating: 1 }))).toEqual(["1 dado", "Cancelar / Rolar 1 dado"]);
    const { buttons } = show(pair).foot;
    expect(buttons.map(({ isMain, isSubmit }) => [Boolean(isMain), Boolean(isSubmit)])).toEqual([
      [false, false],
      [true, true],
    ]);
  });
});

describe("the styles", () => {
  const styles = (targets) => show(optionsOf({ card: maneuverCard(), owner: hero, targets })).body;

  it("say what they do, and those that cannot be chosen whom to mark first", () => {
    const { styles: all, aimed } = styles([]);
    expect(all.filter(({ isDisabled }) => isDisabled).map(({ id, hint }) => [id, hint])).toEqual([
      ["cunning", "Marque um inimigo"],
      ["methodical", "Marque um objetivo"],
      ["supportive", "Marque um aliado"],
    ]);
    expect([all.every(({ effect }) => effect), all[0].isChosen(), aimed]).toEqual([true, true, ""]);
  });

  it("ask nobody to mark another target for a card that is paid", () => {
    const paid = (targets) => {
      const card = { ...maneuverCard(), isPaid: true };
      const { styles: all } = show(optionsOf({ card, owner: hero, targets }, { isPaid: true })).body;
      return all.find(({ id }) => id === "methodical").hint;
    };
    expect(paid([])).toBe("Uma carta já paga não aceita alvo novo.");
    expect(paid([foe("a")])).toBe("Esta ação não pode ser usada nesse alvo.");
  });

  it("name who is marked, and give any other reason in full", () => {
    const { styles: all, aimed, targets } = styles([foe("a"), foe("b")]);
    expect([aimed, targets]).toEqual(["Marcado: a, b", []]);
    expect(all.find(({ id }) => id === "cunning").hint).toBe("Alvos demais: no máximo 1.");
    expect(styles([hero]).styles.find(({ id }) => id === "supportive").hint).toMatch(/si mesma/);
  });
});

it("has every text in both languages", () => {
  const owner = unit("hero", { conditions: { empowered: 2, supported: 2 }, pools: { edgeDice: 1 } });
  const targets = [foe("a", { powerScale: 1 }), foe("b")];
  const all = [
    ...[true, false].flatMap((isKnown) => [
      optionsOf({ card: strikeCard({ cost: 1, maxTargets: 2 }), owner, targets }, { known: [isKnown, isKnown] }),
      optionsOf({ card: achievementCard(), owner, targets: [goal("g")] }, { known: [isKnown, isKnown] }),
      optionsOf(
        { card: achievementCard(), owner, targets: [goal("g", { side: "hostile" })] },
        { known: [isKnown], isPaid: true },
      ),
    ]),
    optionsOf({ card: maneuverCard(), owner, targets: [] }),
    optionsOf({ card: otherCard("boost"), owner, targets }),
    skillOptions("Forte"),
  ];
  for (const language of ["en", "pt-BR"])
    for (const options of all) expect(() => show(options, { language })).not.toThrow();
});
