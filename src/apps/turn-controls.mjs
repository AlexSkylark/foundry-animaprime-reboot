/**
 * A button to take the turn, in Foundry's own tracker, whose other buttons begin, end and cancel (src/documents/combat.mjs).
 * It stands where the initiative would be. Until the real tracker (WP-036).
 */
import { unitOfCombatant } from "../documents/units.mjs";

function drawButtons({ viewed: fight }, element, ask) {
  if (!fight) return;
  const free = new Set(fight.unitsToGo);
  for (const row of element.querySelectorAll("[data-combatant-id]")) {
    const combatant = fight.combatants.get(row.dataset.combatantId);
    const mayGo = combatant?.isOwner && free.has(unitOfCombatant(combatant)?.id);
    row.querySelector(".token-initiative")?.replaceChildren(...(mayGo ? [createButton(combatant, ask)] : []));
  }
}

function createButton(combatant, ask) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.takeTurn = "";
  button.textContent = game.i18n.localize("ANIMAPRIME.Turn.Take");
  button.addEventListener("click", async (event) => {
    // A click on the row selects the token.
    event.stopPropagation();
    button.disabled = true;
    await ask("takeTurn", { combatant: combatant.uuid }).finally(() => (button.disabled = false));
  });
  return button;
}

/** @param {(query: string, data: object) => Promise<object|null>} ask  Call once, in `init`. */
export function addTurnControls(ask) {
  Hooks.on("renderCombatTracker", (tracker, element) => drawButtons(tracker, element, ask));
  // Foundry draws its tracker anew for combatants, but not for what makes a unit fall or change side.
  const redraw = foundry.utils.debounce(() => {
    // The tracker shows the fight that is looked at, whichever it is.
    // eslint-disable-next-line no-restricted-syntax
    if (ui.combat?.viewed) ui.combat.render({ parts: ["tracker"] });
  }, 50);
  for (const change of ["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"])
    Hooks.on(change, () => redraw());
  Hooks.on("updateToken", (_token, changed) => "disposition" in changed && redraw());
  Hooks.on("updateActor", (_actor, changed) => changed.system?.health && redraw());
}
