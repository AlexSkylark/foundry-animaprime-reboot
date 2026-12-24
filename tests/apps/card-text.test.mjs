import { describe, expect, it, vi } from "vitest";
import { BOXES, hasBlocks, proposalView, textView } from "../../src/apps/card-text.mjs";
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
    expect(proposalView(null, BOXES.effect, "", false, en).isShown).toBe(false);
    told.mockRestore();
  });

  it("is told to be missing for a script with a problem", () => {
    const view = textView(script({ after: [pool("self", "add", 5000, "threat")] }), power, en);
    expect(view).toEqual({ isFaulty: true, first: "system.effect", boxes: [], folded: "" });
  });
});

describe("what stands below a box", () => {
  const view = textView(both, power, en);
  const below = (path, typed, hasKept = false, of = view) => proposalView(of, path, typed, hasKept, en);
  const none = { text: "", note: "", leftOut: [], canCopy: false, canUndo: false, isShown: false };

  it("is the text with a way to copy it, and what the text leaves out", () => {
    expect(below(BOXES.effect, "")).toEqual({ ...none, text: TEXTS[0], canCopy: true, isShown: true });
    expect(below(BOXES.effect, "My words.")).toEqual({ ...none, text: TEXTS[0], canCopy: true, isShown: true });
    const { leftOut } = view.boxes[1];
    expect(below(BOXES.also, "")).toEqual({ ...none, text: TEXTS[1], leftOut, canCopy: true, isShown: true });
  });

  it("says so, and offers nothing to copy, when the box holds that text already", () => {
    const same = { ...none, note: en("ANIMAPRIME.Item.Text.Same"), isShown: true };
    expect(below(BOXES.effect, TEXTS[0])).toEqual(same);
    expect(below(BOXES.effect, ` ${TEXTS[0]}\n`)).toEqual(same);
    expect(below(BOXES.effect, TEXTS[0], true)).toEqual({ ...same, canUndo: true });
  });

  it("is nothing where the automation gives the box nothing, but what was replaced can still be put back", () => {
    const one = textView(script({ after: [pool("self", "add", 2, "threat")] }), power, en);
    expect(below(BOXES.also, "", false, one)).toEqual(none);
    expect(below(BOXES.also, "", true, one)).toEqual({ ...none, canUndo: true, isShown: true });
    expect(below(BOXES.effect, "", false, null)).toEqual(none);
    expect(below(BOXES.effect, "", true, null)).toEqual({ ...none, canUndo: true, isShown: true });
    // A box that the text has no part for.
    expect(below("system.description", "", false)).toEqual(none);
    // Only what it leaves out.
    const untold = textView(script({ after: [note] }), power, en);
    expect(below(BOXES.effect, "", false, untold)).toMatchObject({ text: "", canCopy: false, isShown: true });
    expect(below(BOXES.effect, "", false, untold).leftOut).toHaveLength(1);
  });

  it("says once that a script with a problem has no text", () => {
    const faulty = textView(script({ after: [pool("self", "add", 5000, "threat")] }), power, en);
    const note = en("ANIMAPRIME.Item.Text.Faulty");
    expect(below(BOXES.effect, "", false, faulty)).toEqual({ ...none, note, isShown: true });
    expect(below(BOXES.also, "", false, faulty)).toEqual(none);
    const strike = textView(script({ after: [pool("self", "add", 5000, "threat")] }), { actionType: "strike" }, en);
    expect(below(BOXES.also, "", false, strike)).toEqual({ ...none, note, isShown: true });
  });
});
