/**
 * Tells every GM on the screen when a player changes a number of a unit, on a sheet released to them (rules-spec Q53).
 * Nothing in the chat. Cards are no such change: what they do is written by a GM's client. GM's client only.
 */
import { nameOf } from "../documents/units.mjs";

const KEY = "ANIMAPRIME.";

/** Where the numbers are, below `system`, and what they are called. */
const NUMBERS = {
  actionDice: "Component.Pool.focus",
  actionDiceMax: "Sheet.Setup.focusMax",
  strikeDice: "Component.Pool.strike",
  chargeDice: "Component.Pool.charge",
  chargeDiceMax: "Sheet.Setup.chargeMax",
  threatDice: "Component.Pool.threat",
  "health.value": "Component.Readout.health",
  "health.max": "Sheet.Setup.woundsMax",
  defense: "Sheet.Setup.defense",
  powerScale: "Sheet.Setup.scale",
  reroll: "Component.Pool.rerolls",
  edgeDice: "Component.Chip.edge",
  guardDice: "Component.Chip.guard",
  "counter.value": "Component.Chip.counter",
};

/** After the last click of several. */
const QUIET_MS = 1_000;

/**
 * What is still to be told, by player and unit. For the whole page: `src/gm.mjs` may be loaded twice and then this watches
 * twice; but it loads `src/gm-actors.mjs`, with this file in it, always from the same address, so this is there once.
 * @type {Map<string, { values: Record<string, number>, timer: number }>}
 */
const waiting = new Map();

function tell(user, actor, values) {
  const nameOfNumber = (path) =>
    (path === "counter.value" && actor.system.counter.name) || game.i18n.localize(KEY + NUMBERS[path]);
  const changes = Object.keys(NUMBERS)
    .filter((path) => path in values)
    .map((path) => `${nameOfNumber(path)} ${values[path]}`)
    .join(", ");
  // Foundry escapes what it puts into the text.
  const format = { player: user.name, unit: nameOf({ token: actor.token, actor }), changes };
  ui.notifications.info(`${KEY}NumbersChanged`, { format, console: false });
}

export function watchNumbers() {
  Hooks.on("updateActor", (actor, changed, _options, userId) => {
    const user = game.users.get(userId);
    if (!user || user.isGM || actor.pack) return;
    const found = Object.keys(NUMBERS)
      .map((path) => [path, foundry.utils.getProperty(changed, `system.${path}`)])
      .filter(([, value]) => value !== undefined);
    if (!found.length) return;

    const key = `${userId} ${actor.uuid}`;
    const before = waiting.get(key);
    clearTimeout(before?.timer);
    const values = { ...before?.values, ...Object.fromEntries(found) };
    const timer = setTimeout(() => {
      waiting.delete(key);
      tell(user, actor, values);
    }, QUIET_MS);
    waiting.set(key, { values, timer });
  });
}
