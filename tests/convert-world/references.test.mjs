import { describe, expect, it } from "vitest";
import { makeReferences, mapTexts } from "../../tools/convert-world/references.mjs";

const { rewrite } = makeReferences({
  systemId: "animaprime-reboot",
  assets: ["icons/blood.svg", "dice/d6-forbidden.svg", "script-gear.png"],
  oldWorld: "old-world",
  newWorld: "new-world",
});
const FORGE = "https://assets.forge-vtt.com";

it.each([
  // Files of the system, also after they moved, and also from The Forge.
  ["systems/animaprime/assets/icons/blood.svg", "systems/animaprime-reboot/assets/icons/blood.svg"],
  ["../../systems/animaprime/assets/d6-forbidden.svg", "../../systems/animaprime-reboot/assets/dice/d6-forbidden.svg"],
  [
    `${FORGE}/0123456789abcdef/systems/animaprime/assets/icons/blood.svg`,
    "systems/animaprime-reboot/assets/icons/blood.svg",
  ],
  [
    '<img src="systems/animaprime/assets/script-gear.png">',
    '<img src="systems/animaprime-reboot/assets/script-gear.png">',
  ],
  // Cards.
  ["Compendium.animaprime.basic-actions.Item.abc", "Compendium.animaprime-reboot.basic-actions.Item.abc"],
  [
    "@Compendium[animaprime.basic-vehicle-actions.abc]{x}",
    "@Compendium[animaprime-reboot.basic-vehicle-actions.abc]{x}",
  ],
  ['{"animaprime.basic-actions":{}}', '{"animaprime-reboot.basic-actions":{}}'],
  // The folder of the world, not one with a longer name, and not on another computer.
  ["worlds/old-world/art/a.webp", "worlds/new-world/art/a.webp"],
  ["/worlds/old-world/a.webp and worlds/old-world/b.webp", "/worlds/new-world/a.webp and worlds/new-world/b.webp"],
  // Foundry's own files.
  [`${FORGE}/bazaar/core/icons/svg/skull.svg`, "icons/svg/skull.svg"],
  [`src="${FORGE}/bazaar/core/sounds/dice.wav"`, 'src="sounds/dice.wav"'],
])("%s", (text, expected) => {
  expect(rewrite(text)).toBe(expected);
  expect(rewrite(expected)).toBe(expected);
});

it.each([
  "worlds/old-world-two/a.webp",
  "worlds/very-old-world/a.webp",
  "my-worlds/old-world/a.webp",
  `${FORGE}/0123456789abcdef/worlds/old-world/a.webp`,
  "https://example.com/worlds/old-world/a.webp",
  `${FORGE}/0123456789abcdef/portraits/face.webp`,
  `${FORGE}/bazaar/modules/other/icons/a.svg`,
  "systems/animaprime-extra/assets/icons/blood.svg",
  "Compendium.my-animaprime.basic-actions.abc",
  "Compendium.world.animaprime.abc",
  "Anima Prime and animaprime are names, too.",
])("leaves %s alone", (text) => {
  expect(rewrite(text)).toBe(text);
});

it("tells of a file the new system does not have, and keeps its address", () => {
  const seen = [];
  const address = "systems/animaprime/assets/icons/gone.svg";
  expect(rewrite(`url(${address})`, (...one) => seen.push(one))).toBe(`url(${address})`);
  expect(seen).toEqual([["missingFile", address]]);
});

it("changes nothing in the folder when the world keeps its id", () => {
  const same = makeReferences({ systemId: "animaprime-reboot", assets: [], oldWorld: "w", newWorld: "w" });
  expect(same.rewrite("worlds/w/animaprime.png")).toBe("worlds/w/animaprime.png");
});

it("treats the id of a world as plain text", () => {
  const odd = makeReferences({ systemId: "animaprime-reboot", assets: [], oldWorld: "a.c+", newWorld: "$&" });
  expect(odd.rewrite("worlds/abc+/x worlds/a.c+/x")).toBe("worlds/abc+/x worlds/$&/x");
});

describe("mapTexts", () => {
  it("reaches every text, and keeps what did not change", () => {
    const value = { a: ["x", { b: "x" }], c: { d: 1, e: null } };
    const mapped = mapTexts(value, (text) => text.toUpperCase());
    expect(mapped).toEqual({ a: ["X", { b: "X" }], c: { d: 1, e: null } });
    expect(mapped.c).toBe(value.c);
    expect(value.a[0]).toBe("x");
  });
});
