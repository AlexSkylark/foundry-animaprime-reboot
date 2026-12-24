/**
 * Asks a GM who puts neutral NPCs into a fight on which side they are. A fight has two, so until somebody says otherwise they
 * count as adversaries, and nothing waits for the answer. GM's client only.
 */
import { distinctUnits, sideOnSheet, unitOfCombatant } from "../documents/units.mjs";

/** Foundry tells of combatants one by one, also when many are added at once. */
const QUIET_MS = 200;

/** Added a moment ago. For the whole page, though `src/gm.mjs` may be loaded twice: see number-notice.mjs. */
const added = new Set();
let timer;

const isNeutral = ({ actor }) => sideOnSheet(actor) === "neutral";

/** @param {(name: string, styles: string) => Promise<object|null>} open */
export function watchNeutral(open) {
  Hooks.on("createCombatant", (combatant, _options, userId) => {
    if (userId !== game.user.id) return;
    added.add(combatant);
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const units = distinctUnits([...added].map(unitOfCombatant)).filter(isNeutral);
      added.clear();
      if (units.length) (await open("neutral-sides", "options-dialog"))?.chooseSides(units);
    }, QUIET_MS);
  });
}
