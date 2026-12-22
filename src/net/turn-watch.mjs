/**
 * Keeps the turn order in step with what is changed elsewhere: a unit that is hidden, deleted or changes side during its
 * turn. The active GM's client looks after each such change, and asks for the correction like for any other step.
 */
import { SYSTEM_ID } from "../config/constants.mjs";
import { askGM } from "./queries.mjs";

/** Of a token only what makes it another being or gives it another side, or every move on the map would be looked at. */
const TOKEN_FIELDS = ["disposition", "actorId", "actorLink"];

/** An active effect can change the side of a token without any update of the token. */
const CHANGES = [
  ...["updateCombat", "updateCombatant", "deleteCombatant", "deleteToken", "deleteScene", "deleteActor"],
  ...["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"],
];

let isLooking = false;

/** Foundry calls the hooks of an effect before it gives a token its new side, but does both without a pause. */
function lookSoon() {
  if (isLooking || !game.user.isActiveGM) return;
  isLooking = true;
  queueMicrotask(() => {
    isLooking = false;
    settleFights();
  });
}

function settleFights() {
  for (const fight of game.combats) {
    if (!fight.needsSettling) continue;
    // Nobody waits for this. When it fails, the next change or step puts it right.
    askGM("settleFight", { combat: fight.uuid }).catch((error) =>
      console.warn(`${SYSTEM_ID} | The turn order was not adjusted yet.`, error),
    );
  }
}

/** Call once, in `ready`. */
export function watchTurns() {
  for (const change of CHANGES) Hooks.on(change, lookSoon);
  Hooks.on("updateToken", (_token, changed) => {
    if (TOKEN_FIELDS.some((field) => field in changed)) lookSoon();
  });
  lookSoon();
}
