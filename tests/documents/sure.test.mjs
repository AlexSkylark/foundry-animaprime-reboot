import { afterEach, expect, it, vi } from "vitest";
import { isSure } from "../../src/documents/sure.mjs";
import { lateDialog } from "../late-dialog.mjs";

afterEach(() => vi.unstubAllGlobals());

const stub = (DialogV2) => vi.stubGlobal("foundry", { applications: { api: { DialogV2 } } });

it.each([
  [true, true],
  [false, false],
  // Escape and the button of the window.
  [null, false],
])("answers %s with %s, and only once the page can be used again", async (given, expected) => {
  const { DialogV2, page, button } = lateDialog(given);
  stub(DialogV2);
  expect(await isSure({ yes: "Yes!" })).toBe(expected);
  expect(page.isInert).toBe(false);
  button.focus();
  expect(page.activeElement).toBe(button);
});

it("has labels of our own, and hands the rest on", async () => {
  const { DialogV2, asked } = lateDialog(true);
  stub(DialogV2);
  await isSure({ yes: "Go", modal: true, content: "?" });
  await isSure({ yes: "Go", no: "Stay" });
  expect(asked).toMatchObject([
    { yes: { label: "Go" }, no: { label: "ANIMAPRIME.Dialog.Cancel" }, modal: true, content: "?" },
    { yes: { label: "Go" }, no: { label: "Stay" } },
  ]);
});

it("answers when the dialog never came to be shown", async () => {
  stub({ confirm: async () => null });
  expect(await isSure({ yes: "Go" })).toBe(false);
});
