import { describe, expect, it } from "vitest";
import { ACTION_TYPES } from "../../../src/config/constants.mjs";
import { CONDITIONS } from "../../../src/rules/conditions.mjs";
import { STATS } from "../../../src/scripting/registry.mjs";
import { composeCardText } from "../../../src/scripting/text/compose.mjs";
import { languages, sayIn } from "../../apps/language.mjs";
import * as t from "../helpers.mjs";
import { SAMPLES, WITH_EFFECT } from "./samples.mjs";

// The text of a card as its automation makes it: which part goes into which box, and what the owner decided about its
// words. The sentences here are the ones a GM reads; the Portuguese ones are checked where the two languages differ in more
// than their words.

const { compare, condition, forEach, forEachUnit, has, n, need, pool, script, stat, transfer, when } = t;
const [en, pt] = [sayIn("en"), sayIn("pt-BR")];
const made = (type, slots, more = {}, say = en) =>
  composeCardText({ type, hasEffect: WITH_EFFECT.includes(type), script: script(slots), ...more }, say);
/** The boxes of the card by name, and the requirements that the text says another way. */
const read = (...card) => {
  const { boxes, folded } = made(...card);
  return { ...Object.fromEntries(boxes.map(({ id, text }) => [id, text])), ...(folded && { folded }) };
};
const inPortuguese = (type, slots, more) => {
  const { boxes } = made(type, slots, more, pt);
  return Object.fromEntries(boxes.map(({ id, text }) => [id, text]));
};
const leftOut = (...card) =>
  made(...card).boxes.flatMap(({ id, untold }) => untold.map(({ index, reason }) => [id, index, reason]));
const hit = { type: "roll", result: "hit" };
const not = (test) => ({ type: "not", test });
const onSide = (who) => ({ type: "isOnSide", who });
const has1 = (name) => need(compare(stat("self", name), "atLeast", n(1)));
const has2 = (name) => need(compare(stat("self", name), "atLeast", n(2)));

describe("the boxes", () => {
  const blocks = [
    pool("self", "add", 2, "threat"),
    pool("target", "add", 1, "edge"),
    condition("target", "add", "marked"),
  ];

  it("are Effect for the first block and Also for those below it, on a card that has both", () => {
    for (const type of ["power", "extra"])
      expect(read(type, { after: blocks })).toEqual({
        effect: "Add 2 THREAT to self.",
        also: "Add 1 EDGE die to a target, then apply the MARKED condition to the target.",
      });
    expect(inPortuguese("power", { after: blocks })).toEqual({
      effect: "Adicione 2 de AMEAÇA a si mesmo.",
      also: "Adicione 1 dado de VANTAGEM a um alvo, então aplique a condição MARCADO ao alvo.",
    });
    // In the order in which the card runs: what is before the roll comes first.
    const boost = { before: [t.changeRoll("dice", 1)], after: [pool("self", "add", 1, "threat")] };
    expect(read("boost", boost, { actionTypes: ["strike", "achievement"] })).toEqual({
      effect: "Add 1 bonus die to a STRIKE or an ACHIEVEMENT.",
      also: "Add 1 THREAT to self after the boosted ACTION resolves.",
    });
  });

  it("keep conditions in a row together, when they go to the same unit in the same way", () => {
    const [poisoned, hexed] = ["poisoned", "hexed"].map((id) => condition("target", "add", id));
    const after = [poisoned, hexed, pool("self", "add", 1, "threat")];
    expect(read("power", { after }, { targetSide: "hostile" })).toEqual({
      effect: "Apply the POISONED and HEXED conditions to a hostile target.",
      also: "Add 1 THREAT to self.",
    });
    expect(inPortuguese("power", { after }, { targetSide: "hostile" }).effect).toBe(
      "Aplique as condições ENVENENADO e AMALDIÇOADO a um alvo hostil.",
    );
    for (const other of [condition("self", "add", "hexed"), condition("target", "remove", "hexed")])
      expect(read("power", { after: [poisoned, other] }).also).toContain("HEXED");
    // What runs only in another case is another clause.
    const stop = when(has("target", "marked"), [{ type: "stop" }]);
    expect(read("power", { after: [poisoned, stop, hexed] }).also).toContain("HEXED");
    // Left out together, each with its place.
    const strength = { type: "math", operator: "subtract", left: n(5), right: stat("self", "charge") };
    const wrong = [poisoned, hexed].map((block) => ({ ...block, strength }));
    expect(leftOut("power", { after: wrong }).map(([box, index]) => [box, index])).toEqual([
      ["effect", 0],
      ["effect", 1],
    ]);
  });

  it("is Also alone on a maneuver and a strike, which have no other", () => {
    const slots = {
      before: [t.changeRoll("dice", 2)],
      after: [pool("self", "add", 1, "threat"), when(hit, [pool("target", "add", 2, "threat")])],
    };
    const also =
      "Add 2 bonus dice to this STRIKE. Add 1 THREAT to self after this STRIKE resolves. If the STRIKE hits, add 2 THREAT to the target.";
    expect(read("strike", slots)).toEqual({ also });
    expect(read("maneuver", { after: [pool("self", "add", 1, "charge")] })).toEqual({
      also: "Add 1 CHARGE die to self after this MANEUVER resolves.",
    });
    expect(inPortuguese("maneuver", { after: [pool("self", "add", 1, "charge")] })).toEqual({
      also: "Adicione 1 dado de CARGA a si mesmo depois que esta MANOBRA for resolvida.",
    });
  });

  it("begin with what the card asks, which is no effect of its own", () => {
    const marked = need(has("target", "marked"));
    const slots = {
      requirements: [marked],
      after: [pool("target", "add", 1, "wounds"), pool("self", "add", 1, "threat")],
    };
    expect(read("power", slots)).toEqual({
      effect: "Usable only if the target has the MARKED condition. Deal 1 wound to the target.",
      also: "Add 1 THREAT to self.",
    });
    expect(read("power", { requirements: [has1("focus")] })).toEqual({
      effect: "Usable only if you have at least 1 FOCUS die.",
      also: "",
    });
    expect(inPortuguese("strike", { requirements: [marked], after: [pool("self", "add", 1, "threat")] })).toEqual({
      also: "Use somente se o alvo tiver a condição MARCADO. Adicione 1 de AMEAÇA a si mesmo depois que este GOLPE for resolvido.",
    });
  });

  it("keep blocks that change the same pool together, with what runs between them (owner, 2026-12-24)", () => {
    const gain = (name) => pool("self", "add", 1, name);
    const after = [gain("strike"), gain("focus"), when(has("self", "marked"), [gain("strike")]), gain("edge")];
    expect(inPortuguese("power", { after })).toEqual({
      effect:
        "Adicione 1 dado de GOLPE a si mesmo, então adicione 1 dado de FOCO a si mesmo. Se você tiver a condição MARCADO, adicione 1 dado de GOLPE a si mesmo.",
      also: "Adicione 1 dado de VANTAGEM a si mesmo.",
    });
    // One that came along brings its own pools with it.
    expect(read("power", { after: [...after.slice(0, 3), gain("focus")] }).also).toBe("");
    // Before the roll and after it.
    const around = { before: [gain("threat")], after: [gain("strike"), gain("threat")] };
    expect(read("achievement", around).also ?? "").toBe("");
    // Only what is changed counts, not what an amount goes by.
    expect(
      read("power", { after: [gain("strike"), pool("self", "add", stat("self", "strike"), "focus")] }).also,
    ).toMatch(/FOCUS/);
  });

  it("are joined with then the first time and with and after that (owner, 2026-12-24)", () => {
    const gain = (name) => pool("self", "add", 1, name);
    const three = [gain("strike"), gain("focus"), gain("edge")];
    const also =
      "adicione 1 dado de GOLPE a si mesmo, então adicione 1 dado de FOCO a si mesmo e adicione 1 dado de VANTAGEM a si mesmo";
    expect(inPortuguese("maneuver", { after: three }).also).toBe(`Depois que esta MANOBRA for resolvida, ${also}.`);
    expect(inPortuguese("strike", { after: [when(hit, three)] }).also).toBe(`Se o GOLPE acertar, ${also}.`);
    expect(read("maneuver", { after: three }).also).toBe(
      "After this MANEUVER resolves, add 1 STRIKE die to self, then add 1 FOCUS die to self and add 1 EDGE die to self.",
    );
    // A price and what it pays for are two already.
    const paid = {
      requirements: [has1("focus")],
      after: [pool("self", "remove", 1, "focus"), gain("strike"), gain("focus")],
    };
    expect(inPortuguese("power", paid).effect).toBe(
      "Gaste 1 dado de FOCO, então adicione 1 dado de GOLPE a si mesmo e adicione 1 dado de FOCO a si mesmo.",
    );
  });

  it("keep what a block does together with the number that is chosen or rolled for it", () => {
    const chosen = [pool("self", "add", 1, "threat"), t.chooseNumber(1, 3), pool("target", "add", t.chosen, "threat")];
    expect(read("power", { after: chosen })).toEqual({
      effect: "Add 1 THREAT to self, then add 1 to 3 THREAT to a target.",
      also: "",
    });
    expect(read("power", { after: [t.rollDice(1, 6), pool("target", "add", t.total, "threat")] })).toEqual({
      effect: "Roll 1d6, then add that much THREAT to a target.",
      also: "",
    });
  });

  it("each make sense alone: what Also takes from Effect is named again", () => {
    // Nobody can choose more than there is, so what was chosen is what was lost.
    const held = t.pick("smaller", stat("self", "strike"), n(2));
    const lost = [pool("self", "remove", t.chosen, "strike"), pool("self", "remove", t.chosen, "threat")];
    expect(read("power", { after: [t.chooseNumber(0, held), ...lost] })).toEqual({
      effect: "Remove up to 2 STRIKE dice from self.",
      also: "Remove up to 1 THREAT from self for each STRIKE die you removed.",
    });
    expect(inPortuguese("power", { after: [t.chooseNumber(0, held), ...lost] }).also).toBe(
      "Remova até 1 de AMEAÇA de si mesmo para cada dado de GOLPE que você removeu.",
    );
    // Who may choose more than there is loses less than was chosen, and the rest goes by the number chosen.
    expect(read("power", { after: [t.chooseNumber(0, 2), ...lost] })).toEqual({
      effect: "Remove up to 2 STRIKE dice from self.",
      also: "Remove THREAT from self, up to the number chosen for the effect.",
    });
    // Nor is at least 1 promised of somebody who may have none.
    expect(read("power", { after: [t.chooseNumber(1, 3), lost[0]] }).effect).toBe(
      "Choose a number from 1 to 3. Remove up to that many STRIKE dice from self.",
    );
    expect(inPortuguese("power", { after: [t.chooseNumber(1, 3), lost[0]] }).effect).toBe(
      "Escolha um número de 1 a 3. Remova até essa quantidade de dados de GOLPE de si mesmo.",
    );
    // What is gained is what was chosen.
    const gained = [
      t.chooseNumber(1, 3),
      pool("target", "add", t.chosen, "strike"),
      pool("self", "add", t.chosen, "threat"),
    ];
    expect(read("power", { after: gained })).toEqual({
      effect: "Add 1 to 3 STRIKE dice to a target.",
      also: "Add 1 THREAT to self for each STRIKE die you added.",
    });
    const lucky = when(compare(t.total, "atLeast", n(5)), [pool("self", "add", 1, "charge")]);
    expect(read("power", { after: [t.rollDice(1, 6), lucky, pool("target", "add", t.total, "threat")] })).toEqual({
      effect: "Roll 1d6. If the result is 5 or more, add 1 CHARGE die to self.",
      also: "Add THREAT to a target equal to the result of the dice rolled for the effect.",
    });
    // The target keeps its name over the boxes: named in the first, "the target" in the second.
    const two = [pool("target", "add", 2, "threat"), condition("target", "add", "marked")];
    expect(read("power", { after: two }, { targetSide: "hostile" })).toEqual({
      effect: "Add 2 THREAT to a hostile target.",
      also: "Apply the MARKED condition to the target.",
    });
  });
});

describe("what is lost", () => {
  const lose = (who, amount, name) => read("power", { after: [pool(who, "remove", amount, name)] }).effect;

  it("is always up to an amount, also 1 and also the user's own: who has less loses what is there", () => {
    expect(lose("self", 1, "focus")).toBe("Remove up to 1 FOCUS die from self.");
    expect(lose("target", 2, "strike")).toBe("Remove up to 2 STRIKE dice from a target.");
    expect(lose("self", 1, "threat")).toBe("Remove up to 1 THREAT from self.");
    const { effect } = inPortuguese("power", { after: [pool("target", "remove", 2, "strike")] });
    expect(effect).toBe("Remova até 2 dados de GOLPE de um alvo.");
    // Every pool, whoever loses it.
    const pools = STATS.filter((each) => each.pool && each.id !== "wounds").map(({ id }) => id);
    for (const id of pools)
      for (const who of ["self", "target"]) {
        expect(lose(who, 2, id)).toMatch(/\bup to 2\b/);
        expect(inPortuguese("power", { after: [pool(who, "remove", 2, id)] }).effect).toMatch(/\baté 2\b/);
      }
  });

  it("is a price when a requirement makes sure it is there: then it is spent", () => {
    const spent = {
      requirements: [has2("focus")],
      after: [pool("self", "remove", 2, "focus"), pool("target", "add", 1, "threat")],
    };
    expect(read("power", spent)).toEqual({
      effect: "Spend 2 FOCUS dice to add 1 THREAT to a target.",
      also: "",
      folded: "Usable only if you have at least 2 FOCUS dice.",
    });
    expect(inPortuguese("power", spent).effect).toBe("Gaste 2 dados de FOCO, então adicione 1 de AMEAÇA a um alvo.");
    // Less than is asked for is a price too, and what is asked is still said.
    expect(read("power", { requirements: [has2("focus")], after: [pool("self", "remove", 1, "focus")] }).effect).toBe(
      "Usable only if you have at least 2 FOCUS dice. Spend 1 FOCUS die.",
    );
    // What the card costs in charge is gone by then.
    const charge = need(compare(stat("self", "charge"), "atLeast", n(3)));
    const costly = { requirements: [charge], after: [pool("self", "remove", 2, "charge")] };
    expect(read("power", costly, { cost: 1 }).effect).toMatch(/Spend 2 CHARGE dice\.$/);
    expect(read("power", costly, { cost: 2 }).effect).toMatch(/Remove up to 2 CHARGE dice from self\.$/);
  });

  it("is no price when nothing makes sure of it", () => {
    const more = { requirements: [has1("focus")], after: [pool("self", "remove", 2, "focus")] };
    expect(read("power", more).effect).toBe(
      "Usable only if you have at least 1 FOCUS die. Remove up to 2 FOCUS dice from self.",
    );
    // Of somebody else, of another pool, or later than where the card starts.
    const others = {
      requirements: [has1("focus")],
      after: [pool("target", "remove", 1, "focus"), pool("self", "remove", 1, "strike")],
    };
    expect(read("power", others)).toMatchObject({
      effect: "Usable only if you have at least 1 FOCUS die. Remove up to 1 FOCUS die from a target.",
      also: "Remove up to 1 STRIKE die from self.",
    });
    const later = { requirements: [has1("focus")], after: [pool("self", "remove", 1, "focus")] };
    expect(read("strike", later).also).toBe(
      "Usable only if you have at least 1 FOCUS die. Remove up to 1 FOCUS die from self after this STRIKE resolves.",
    );
    const before = {
      requirements: [has1("focus")],
      before: [pool("self", "remove", 1, "focus"), t.changeRoll("dice", 2)],
    };
    expect(read("strike", before).also).toBe("Spend 1 FOCUS die to add 2 bonus dice to this STRIKE.");
  });

  it("has no limit to tell where all is lost, an amount is set, or something is gained", () => {
    const does = (...block) => read("power", { after: [pool(...block)] }).effect;
    expect(does("target", "set", 0, "strike")).toBe("Remove all STRIKE dice from a target.");
    expect(does("self", "set", 3, "charge")).toBe("Leave yourself with 3 CHARGE dice.");
    expect(does("self", "add", 3, "charge")).toBe("Add 3 CHARGE dice to self.");
    expect(read("power", { after: [condition("self", "remove", "burning")] }).effect).toBe(
      "Remove the BURNING condition from self.",
    );
    const texts = SAMPLES.flatMap(({ card }) => composeCardText(card, en).boxes.map(({ text }) => text));
    expect(texts.filter((text) => /(Apply|Leave|Remove all|[Aa]dd \d+ \w+ up to) up to/.test(text))).toEqual([]);
  });

  it("is healed when it is wounds: one wound as it is, more of them up to what there is", () => {
    const heal = (amount, say = en) =>
      made("power", { after: [pool("target", "remove", amount, "wounds")] }, { targetSide: "friendly" }, say).boxes[0]
        .text;
    expect([heal(1), heal(2)]).toEqual([
      "Heal 1 wound from a friendly target.",
      "Heal up to 2 wounds from a friendly target.",
    ]);
    expect([heal(1, pt), heal(2, pt)]).toEqual([
      "Cure 1 ferimento de um alvo amigável.",
      "Cure até 2 ferimentos de um alvo amigável.",
    ]);
  });
});

describe("what goes from one unit to another", () => {
  const move = (from, to, more) => read("power", { after: [transfer(from, to, 2, "strike")] }, more).effect;

  it("is stolen, handed over or transferred, and always up to an amount", () => {
    expect(move("target", "self", { targetSide: "hostile" })).toBe("Steal up to 2 STRIKE dice from a hostile target.");
    expect(move("self", "target", { targetSide: "friendly" })).toBe(
      "Hand up to 2 STRIKE dice over to a friendly target.",
    );
    const round = [forEachUnit("allies", transfer("target", "unit", 1, "threat"))];
    expect(read("power", { after: round }).effect).toBe("Transfer up to 1 THREAT from a target to each ally.");
    const said = (from, to, more) => inPortuguese("power", { after: [transfer(from, to, 2, "strike")] }, more).effect;
    expect(said("target", "self", { targetSide: "hostile" })).toBe("Roube até 2 dados de GOLPE de um alvo hostil.");
    expect(said("self", "target", { targetSide: "friendly" })).toBe("Passe até 2 dados de GOLPE a um alvo amigável.");
    // From a unit to itself nothing moves.
    expect(read("power", { after: [transfer("self", "self", 2, "strike")] })).toEqual({ effect: "", also: "" });
  });

  it("is only what the block for it does: a loss and a gain are two things", () => {
    const two = [pool("target", "remove", 2, "strike"), pool("self", "add", 2, "strike")];
    expect(read("power", { after: two }, { targetSide: "hostile" })).toEqual({
      effect: "Remove up to 2 STRIKE dice from a hostile target, then add 2 STRIKE dice to self.",
      also: "",
    });
    const texts = SAMPLES.filter(({ card }) => !JSON.stringify(card.script).includes("transferPool")).flatMap(
      ({ card }) => composeCardText(card, en).boxes.map(({ text }) => text),
    );
    expect(texts.filter((text) => /Steal|Hand |Transfer/.test(text))).toEqual([]);
  });
});

describe("the side of the target", () => {
  const harm = [pool("target", "add", 1, "threat")];

  it("is in its name where it is first spoken of, as the card defines it", () => {
    const first = (targetSide, say) => made("power", { after: harm }, { targetSide }, say).boxes[0].text;
    expect(["any", "friendly", "hostile"].map((side) => first(side, en))).toEqual([
      "Add 1 THREAT to a target.",
      "Add 1 THREAT to a friendly target.",
      "Add 1 THREAT to a hostile target.",
    ]);
    expect(["any", "friendly", "hostile"].map((side) => first(side, pt))).toEqual([
      "Adicione 1 de AMEAÇA a um alvo.",
      "Adicione 1 de AMEAÇA a um alvo amigável.",
      "Adicione 1 de AMEAÇA a um alvo hostil.",
    ]);
    expect(read("power", { after: [forEach(...harm)] }, { targetSide: "hostile" }).effect).toBe(
      "Add 1 THREAT to each hostile target.",
    );
    expect(inPortuguese("power", { after: [forEach(...harm)] }, { targetSide: "hostile" }).effect).toBe(
      "Adicione 1 de AMEAÇA a cada alvo hostil.",
    );
    // A strike has its target already.
    expect(read("strike", { after: [when(hit, harm)] }, { targetSide: "hostile" }).also).toBe(
      "If the STRIKE hits, add 1 THREAT to the hostile target.",
    );
  });

  it("reads alike when a requirement asks for it, and is not said twice", () => {
    const hostile = { requirements: [need(not(onSide("target")))], after: harm };
    const asked = {
      effect: "Add 1 THREAT to a hostile target.",
      also: "",
      folded: "Usable only if the target is hostile.",
    };
    expect(read("power", hostile)).toEqual(asked);
    expect(read("power", hostile, { targetSide: "hostile" })).toEqual(asked);
    // Said as it is asked where no target is named.
    const friendly = { requirements: [need(onSide("target"))], after: [pool("self", "add", 1, "threat")] };
    expect(read("power", friendly).effect).toBe("Usable only if the target is friendly. Add 1 THREAT to self.");
    expect(inPortuguese("power", friendly).effect).toBe(
      "Use somente se o alvo for amigável. Adicione 1 de AMEAÇA a si mesmo.",
    );
  });

  it("is none for a goal, and that of the boosted action for a boost", () => {
    expect(read("achievement", { after: [pool("target", "add", 2, "progress")] }).effect).toBe(
      "Add 2 PROGRESS to the goal after this ACHIEVEMENT resolves.",
    );
    const marked = [forEach(when(has("target", "marked"), [t.changeRoll("dice", 2)]))];
    expect(read("boost", { before: marked }, { actionTypes: ["strike"] }).effect).toBe(
      "If a target of the boosted ACTION has the MARKED condition, add 2 bonus dice to a STRIKE against that target.",
    );
    expect(inPortuguese("boost", { before: marked }, { actionTypes: ["strike"] }).effect).toBe(
      "Se um alvo da AÇÃO reforçada tiver a condição MARCADO, adicione 2 dados de bônus a um GOLPE contra esse alvo.",
    );
  });
});

describe("when it happens", () => {
  it("is told on a card with a roll for what comes after it, and never where one list of effects is shown", () => {
    const gain = [pool("self", "add", 1, "threat")];
    expect(read("strike", { after: gain }).also).toBe("Add 1 THREAT to self after this STRIKE resolves.");
    expect(read("strike", { before: gain }).also).toBe("Add 1 THREAT to self before attempting this STRIKE.");
    for (const type of ["power", "extra", "reaction"])
      expect(read(type, { after: gain }).effect).toBe("Add 1 THREAT to self.");
    expect(read("boost", { before: gain }).effect).toBe("Add 1 THREAT to self.");
    expect(inPortuguese("strike", { before: gain }).also).toBe(
      "Adicione 1 de AMEAÇA a si mesmo antes de rolar este GOLPE.",
    );
  });

  it("is told for a card that fires by itself, with what it asks", () => {
    const slots = {
      requirements: [has1("focus")],
      after: [pool("self", "remove", 1, "focus"), pool("cause", "add", 1, "threat")],
    };
    expect(read("reaction", slots, { fires: "struck" })).toEqual({
      effect:
        "Fires by itself after a STRIKE against you, but only if you have at least 1 FOCUS die. Spend 1 FOCUS die to add 1 THREAT to the attacker.",
      also: "",
    });
    expect(inPortuguese("reaction", slots, { fires: "struck" }).effect).toBe(
      "Dispara automaticamente depois de um GOLPE contra você, mas só se você tiver pelo menos 1 dado de FOCO. Gaste 1 dado de FOCO, então adicione 1 de AMEAÇA ao atacante.",
    );
  });

  it("is told for a condition that ends", () => {
    const marked = { ...condition("target", "add", "marked"), lasts: "turns", length: n(1) };
    expect(read("power", { after: [marked] }).effect).toBe(
      "Apply the MARKED condition to a target until the end of its next turn.",
    );
    expect(inPortuguese("power", { after: [marked] }).effect).toBe(
      "Aplique a condição MARCADO a um alvo até o fim do próximo turno dele.",
    );
  });
});

describe("what the text does not say", () => {
  it("is a whole block, told with its place and the reason", () => {
    const after = [
      { type: "note", text: "x" },
      pool("self", "add", 1, "threat"),
      when(t.always, [{ type: "stop" }, pool("self", "add", 1, "charge")]),
      pool("self", "add", 1, "strike"),
    ];
    expect(read("power", { after })).toEqual({ effect: "Add 1 THREAT to self.", also: "" });
    expect(leftOut("power", { after })).toEqual([
      ["effect", 0, "note"],
      ["also", 2, "stop"],
      ["also", 3, "afterStop"],
    ]);
    // A way out at the top is a condition for what follows.
    const guarded = [when(has("target", "shielded"), [{ type: "stop" }]), pool("target", "add", 1, "wounds")];
    expect(read("power", { after: guarded }).effect).toBe(
      "If the target does not have the SHIELDED condition, deal 1 wound to the target.",
    );
    expect(leftOut("power", { after: guarded })).toEqual([]);
  });

  it("is everything for a script with a problem: such a card has no text", () => {
    expect(made("power", { after: [pool("self", "add", 5000, "threat")] })).toBe(null);
    expect(made("power", {})).toEqual({
      boxes: [
        { id: "effect", text: "", untold: [] },
        { id: "also", text: "", untold: [] },
      ],
      folded: "",
    });
  });
});

describe("the names of the system", () => {
  const TERMS = languages.en.ANIMAPRIME.CardText.Term;
  const lower = (language, words) => {
    const term = new RegExp(`(?<![\\p{L}])(${words.join("|")})(?![\\p{L}])`, "u");
    const say = sayIn(language);
    return SAMPLES.flatMap(({ card }) => composeCardText(card, say).boxes.map(({ text }) => text)).filter((text) =>
      term.test(text),
    );
  };

  it("are in capitals wherever a text names them: pools, action types and conditions", () => {
    expect(Object.keys(TERMS).sort()).toEqual(Object.keys(languages["pt-BR"].ANIMAPRIME.CardText.Term).sort());
    for (const language of ["en", "pt-BR"]) {
      const terms = Object.values(languages[language].ANIMAPRIME.CardText.Term);
      expect(terms.filter((term) => term !== term.toLocaleUpperCase(language))).toEqual([]);
    }
    expect(lower("en", ["strike", "charge", "threat", "focus", "progress", "edge", "guard"])).toEqual([]);
    expect(lower("en", ["action", "maneuver", "achievement", "power", "boost", "reaction"])).toEqual([]);
    expect(lower("pt-BR", ["golpe", "carga", "ameaça", "foco", "progresso", "vantagem", "guarda"])).toEqual([]);
    expect(lower("pt-BR", ["ação", "manobra", "proeza", "reforço", "reação"])).toEqual([]);
    for (const language of ["en", "pt-BR"]) {
      const names = CONDITIONS.map(({ id }) => languages[language].ANIMAPRIME.Condition[id]);
      const plain = names.filter((name) => name !== name.toLocaleUpperCase(language));
      expect(lower(language, plain)).toEqual([]);
    }
  });

  it("are there for every type of card", () => {
    for (const type of ACTION_TYPES)
      for (const say of [en, pt]) expect(say(`ANIMAPRIME.CardText.Term.${type}`)).toBeTruthy();
  });
});
