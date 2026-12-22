/**
 * Keeps the turn order in step with what is changed elsewhere: a unit that joins, is taken out, hidden or deleted, or
 * changes side during its turn. The active GM's client looks after each such change, and asks for the correction like for
 * any other step. GM's client only.
 */
import { SYSTEM_ID } from "../config/constants.mjs";
import { nameOf, unitOfCombatant } from "../documents/units.mjs";
import { needsSettling, rosterOf } from "./fight.mjs";
import { askGM } from "./queries.mjs";

/** Of a token only what makes it another being or gives it another side, or every move on the map would be looked at. */
const BEING_FIELDS = ["actorId", "actorLink"];
const TOKEN_FIELDS = ["disposition", ...BEING_FIELDS];

/** An active effect can change the side of a token without any update of the token. */
const CHANGES = [
  ...["updateCombat", "deleteCombat", "updateCombatant", "deleteToken", "deleteScene", "deleteActor"],
  ...["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"],
  // The active GM may have left before it was done.
  "userConnected",
];

let isLooking = false;
/** Units of which a GM has added or taken out a combatant since the last look. Only on the active GM's page. */
let touched = [];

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
  const news = touched;
  touched = [];
  for (const fight of game.combats) {
    const ids = news.filter((one) => one.fight === fight).map(({ id }) => id);
    if (!needsSettling(fight) && !ids.length) continue;
    // Nobody waits for this. When it fails, the next change or step puts it right, but not what only a GM can do.
    askGM("settleFight", { combat: fight.uuid, touched: ids }).catch((error) =>
      console.warn(`${SYSTEM_ID} | The turn order was not adjusted yet.`, error),
    );
  }
}

/** A unit is there that was not. The hook tells every page who did it: some come in by a GM's doing only. */
function noteArrival(combatant, userId) {
  const { parent: fight } = combatant;
  const unit = unitOfCombatant(combatant);
  if (!unit || !game.user.isActiveGM) return;
  if (game.users.get(userId)?.isGM) touched.push({ fight, id: unit.id });
  else if (fight.system.hasBegun && unit.role !== "goal" && !rosterOf(fight).members.includes(unit.id)) {
    ui.notifications.warn(game.i18n.localize("ANIMAPRIME.Turn.NotLetIn", { name: nameOf(unit) }), { console: false });
  }
}

/** Call when the GM's part has loaded. Called twice it only looks twice: the second request finds nothing to do. */
export function watchTurns() {
  for (const change of CHANGES) Hooks.on(change, lookSoon);
  Hooks.on("deleteCombatant", (combatant, _options, userId) => {
    // Without its token, a linked actor is still the same being.
    const id = unitOfCombatant(combatant)?.id ?? combatant.actor?.uuid;
    if (id && game.user.isActiveGM && game.users.get(userId)?.isGM) touched.push({ fight: combatant.parent, id });
    lookSoon();
  });
  Hooks.on("createCombatant", (combatant, _options, userId) => {
    noteArrival(combatant, userId);
    lookSoon();
  });
  Hooks.on("updateToken", (token, changed, _options, userId) => {
    if (BEING_FIELDS.some((field) => field in changed)) {
      const own = game.combats.contents.flatMap(({ combatants }) => combatants.filter((one) => one.token === token));
      for (const combatant of own) noteArrival(combatant, userId);
    }
    if (TOKEN_FIELDS.some((field) => field in changed)) lookSoon();
  });
  lookSoon();
}
