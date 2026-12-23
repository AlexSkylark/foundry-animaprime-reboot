/**
 * What connects Foundry's hotbar with our cards, for every client. What it does is in hotbar-row.mjs, loaded on demand.
 *
 * A shortcut is a chat macro, `/card <uuid>`: unlike a script it needs no permission that using the card does not need.
 */
import { loadWindow, openWindow } from "./windows.mjs";

/** @returns {Item|null} null for one that is gone, or that belongs to nobody in the world. */
function findCard(uuid) {
  try {
    const found = foundry.utils.fromUuidSync(uuid);
    return found?.documentName === "Item" && found.actor ? found : null;
  } catch {
    // Typed by hand, or of an actor in a compendium.
    return null;
  }
}

/** Call once, in `init`. */
export function connectHotbar() {
  const act = async (name, ...data) => (await openWindow("hotbar-row"))?.[name](...data);

  CONFIG.ui.chat.CHAT_COMMANDS.card = {
    rgx: /^(\/card )(\S+)$/i,
    fn: (_command, [, , uuid]) => {
      act("useShortcut", findCard(uuid));
      return false;
    },
  };
  // Foundry asks only when the bar is not locked, and makes its own macro unless the answer is false.
  Hooks.on("hotbarDrop", (_hotbar, { type, uuid }, slot) => {
    const item = type === "Item" && findCard(uuid);
    if (item) act("addShortcut", item, slot);
    return !item;
  });

  // While the world is being drawn, a slow computer may take too long to load it. Nobody would click to try again.
  const showRow = async () => {
    if (!game.combats.some(({ system }) => system.hasBegun)) return;
    await loadWindow("hotbar-row").catch(() => {});
    await act("startRow");
  };
  Hooks.on("updateCombat", showRow);
  Hooks.once("ready", showRow);
}
