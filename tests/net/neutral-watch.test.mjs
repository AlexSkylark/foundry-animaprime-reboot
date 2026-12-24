import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { watchNeutral } from "../../src/net/neutral-watch.mjs";

let created;
const chooseSides = vi.fn();
const open = vi.fn(async () => ({ chooseSides }));

function combatantOf(name, type, disposition) {
  const actor = { uuid: `Actor.${name}`, type, prototypeToken: { disposition }, getDependentTokens: () => [] };
  return { tokenId: null, token: null, actor };
}

beforeEach(() => {
  vi.useFakeTimers();
  open.mockClear();
  chooseSides.mockClear();
  vi.stubGlobal("Hooks", { on: (_name, hook) => (created = hook) });
  vi.stubGlobal("game", { user: { id: "gm" } });
  watchNeutral(open);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("asks once for all neutral NPCs that were put into a fight together", async () => {
  const cast = [
    combatantOf("a", "npc", 0),
    combatantOf("b", "npc", -1),
    combatantOf("c", "npc", -2),
    combatantOf("van", "vehicle", 0),
    combatantOf("hero", "character", 1),
  ];
  for (const one of cast) created(one, {}, "gm");
  await vi.runAllTimersAsync();
  expect(open.mock.calls).toEqual([["neutral-sides", "options-dialog"]]);
  expect(chooseSides.mock.calls[0][0].map(({ id }) => id)).toEqual(["Actor.a", "Actor.c"]);
});

it("asks nothing when there is none, when it is gone by then, or when somebody else put it there", async () => {
  created(combatantOf("b", "npc", 1), {}, "gm");
  created({ ...combatantOf("d", "npc", 0), actor: null }, {}, "gm");
  created(combatantOf("a", "npc", 0), {}, "other");
  await vi.runAllTimersAsync();
  expect(open).not.toHaveBeenCalled();
});
