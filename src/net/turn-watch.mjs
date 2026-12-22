/**
 * Keeps the turn order in step with what is changed elsewhere: a unit that joins, is taken out, hidden or deleted, or
 * changes side during its turn. The active GM's client looks after each such change, and asks for the correction like for
 * any other step. GM's client only.
 */
import { SYSTEM_ID } from "../config/constants.mjs";
import { unitOfCombatant } from "../documents/units.mjs";
import { needsSettling } from "./fight.mjs";
import { askGM } from "./queries.mjs";

/** Of a token only what makes it another being or gives it another side, or every move on the map would be looked at. */
const TOKEN_FIELDS = ["disposition", "actorId", "actorLink"];

/** An active effect can change the side of a token without any update of the token. */
const CHANGES = [
  ...["updateCombat", "createCombatant", "updateCombatant", "deleteToken", "deleteScene", "deleteActor"],
  ...["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"],
  // The active GM may have left before it was done.
  "userConnected",
];

let isLooking = false;
/** Units that a GM has taken out since the last look, by fight. */
let taken = [];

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
  const gone = taken;
  taken = [];
  for (const fight of game.combats) {
    const left = gone.filter((one) => one.fight === fight).map(({ unit }) => unit);
    if (!needsSettling(fight) && !left.length) continue;
    // Nobody waits for this. When it fails, the next change or step puts it right.
    askGM("settleFight", { combat: fight.uuid, left }).catch((error) =>
      console.warn(`${SYSTEM_ID} | The turn order was not adjusted yet.`, error),
    );
  }
}

/** Call when the GM's part has loaded. Called twice it only looks twice: the second request finds nothing to do. */
export function watchTurns() {
  for (const change of CHANGES) Hooks.on(change, lookSoon);
  Hooks.on("deleteCombatant", (combatant, _options, userId) => {
    // Without its token, a linked actor is still the same being.
    const unit = unitOfCombatant(combatant)?.id ?? combatant.actor?.uuid;
    if (unit && game.users.get(userId)?.isGM) taken.push({ fight: combatant.parent, unit });
    lookSoon();
  });
  Hooks.on("updateToken", (_token, changed) => {
    if (TOKEN_FIELDS.some((field) => field in changed)) lookSoon();
  });
  lookSoon();
}
