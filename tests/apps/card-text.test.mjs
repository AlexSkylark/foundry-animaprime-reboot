import { describe, expect, it, vi } from "vitest";
import { BOXES, hasBlocks, isOwnText, proposalView, textFor, textView } from "../../src/apps/card-text.mjs";
import { n, pool, script } from "../scripting/helpers.mjs";
import { sayIn } from "./language.mjs";

// The text of the automation as the windows show it: below the boxes of a card, and in the script editor.

const en = sayIn("en");
const pt = sayIn("pt-BR");
const note = { type: "note", text: "Loud." };
const both = script({ after: [pool("self", "add", 2, "threat"), pool("target", "add", 1, "edge"), note] });
const power = { actionType: "power", hasEffect: true, targetSide: "friendly" };
const TEXTS = ["Add 2 THREAT to self.", "Add 1 EDGE die to a friendly target."];

describe("the view of the text", () => {
  it("is none for a card without automation", () => {
    expect(textView(script({}), power, en)).toBe(null);
    expect(textView(undefined, power, en)).toBe(null);
    expect([hasBlocks(script({})), hasBlocks(both), hasBlocks(null)]).toEqual([false, true, false]);
  });

  it("has the boxes of the card with their names, and says what it leaves out, where, and why", () => {
    const view = textView(both, power, en);
    expect(view).toEqual({
      isFaulty: false,
      first: "system.effect",
      folded: "",
      boxes: [
        { id: "effect", path: BOXES.effect, label: "Effect", text: TEXTS[0], leftOut: [] },
        {
          ...{ id: "also", path: BOXES.also, label: "Also (additional effect)", text: TEXTS[1] },
          leftOut: [`Effects, block 3: Show a note on the card. ${en("ANIMAPRIME.CardText.Untold.note")}`],
        },
      ],
    });
    const [, { leftOut }] = textView(both, power, pt).boxes;
    expect(leftOut).toEqual([`Efeitos, bloco 3: Mostrar uma nota no cartão. ${pt("ANIMAPRIME.CardText.Untold.note")}`]);
  });

  it("has one box for a type of card that has one, and names the part of the script as its editor does", () => {
    const strike = { actionType: "strike", targets: "1", cost: "" };
    const view = textView(script({ before: [note], after: both.after }), strike, en);
    expect(view.first).toBe("system.additionalEffect");
    expect(view.boxes.map(({ id }) => id)).toEqual(["also"]);
    expect(view.boxes[0].leftOut.map((line) => line.split(":")[0])).toEqual([
      "Before the roll, block 1",
      "After the roll, block 3",
    ]);
  });

  it("goes by what sets the card off, what it costs and what it boosts", () => {
    const struck = textView(
      script({ after: [pool("cause", "add", 1, "threat")] }),
      { actionType: "reaction", fires: "struck" },
      en,
    );
    expect(struck.boxes[0].text).toBe("Fires by itself after a STRIKE against you. Add 1 THREAT to the attacker.");
    const boost = { actionType: "boost", hasEffect: true, actionTypes: new Set(["strike"]) };
    const dice = { type: "addDice", what: "dice", amount: n(2) };
    expect(textView(script({ before: [dice] }), boost, en).boxes[0].text).toBe("Add 2 bonus dice to a STRIKE.");
  });

  it("is none, with the mistake in the console, when a word is missing: the window of the card goes on", () => {
    const told = vi.spyOn(console, "error").mockImplementation(() => {});
    const mute = (key, data) =>
      key.startsWith("ANIMAPRIME.CardText.Pool.") ? en("ANIMAPRIME.Nowhere") : en(key, data);
    expect(textView(both, power, mute)).toBe(null);
    expect(told).toHaveBeenCalledOnce();
    expect(proposalView(null, BOXES.effect, { isOwn: true, typed: "", hasKept: false }, en).isShown).toBe(false);
    told.mockRestore();
  });

  it("is told to be missing for a script with a problem", () => {
    const view = textView(script({ after: [pool("self", "add", 5000, "threat")] }), power, en);
    expect(view).toEqual({ isFaulty: true, first: "system.effect", boxes: [], folded: "" });
  });
});

describe("whose words a box holds", () => {
  it.each([
    [true, "", "Made.", true],
    [false, "Written.", "Made.", false],
    [null, "", "Made.", false],
    [undefined, " Made.\n", "Made.", false],
    [null, "Written.", "Made.", true],
    // A card that had words before it had an automation, and one whose automation cannot be read.
    [null, "Written.", null, true],
    [null, " ", null, false],
  ])("said %o, held %o, made %o", (said, held, made, expected) => {
    expect(isOwnText(said, held, made)).toBe(expected);
  });
});

describe("what stands below a box", () => {
  const view = textView(both, power, en);
  const faulty = textView(script({ after: [pool("self", "add", 5000, "threat")] }), power, en);
  const word = (key) => en(`ANIMAPRIME.Item.Text.${key}`);
  const below = (path, box, of = view) =>
    proposalView(of, path, { isOwn: false, typed: "", hasKept: false, ...box }, en);
  const automatic = {
    ...{ label: word("Automatic"), text: "", note: "", leftOut: [] },
    ...{ canOwn: true, canFollow: false, canUndo: false, isShown: true },
  };
  const own = { ...automatic, label: word("Own"), canOwn: false, canFollow: true };

  it("does not repeat the text that the box holds, and says what it leaves out", () => {
    expect(below(BOXES.effect, {})).toEqual(automatic);
    const { leftOut } = view.boxes[1];
    expect(leftOut).toHaveLength(1);
    expect(below(BOXES.also, {})).toEqual({ ...automatic, leftOut });
    expect(below(BOXES.effect, { hasKept: true })).toEqual({ ...automatic, canUndo: true });
  });

  it("is what the automation says while the box holds other words", () => {
    expect(below(BOXES.effect, { isOwn: true, typed: "My words." })).toEqual({ ...own, text: TEXTS[0] });
    expect(below(BOXES.effect, { isOwn: true, typed: ` ${TEXTS[0]}\n` })).toEqual({ ...own, note: word("Same") });
  });

  it("says that the automation gives the box nothing, or has a problem", () => {
    const one = textView(script({ after: [pool("self", "add", 2, "threat")] }), power, en);
    expect(textFor(one, BOXES.also)).toBe("");
    expect(below(BOXES.also, {}, one)).toEqual({ ...automatic, note: word("Nothing") });
    expect(below(BOXES.also, { isOwn: true, typed: "x" }, one)).toEqual({ ...own, note: word("Nothing") });
    expect(textFor(faulty, BOXES.effect)).toBe(null);
    expect(below(BOXES.effect, {}, faulty)).toEqual({ ...automatic, note: word("Faulty") });
  });

  it("is not there without an automation, or for another field", () => {
    expect(below(BOXES.effect, {}, null).isShown).toBe(false);
    expect(below("system.description", {}).isShown).toBe(false);
  });
});
