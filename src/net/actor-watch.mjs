/**
 * Looks after actors that somebody creates, renames or gives a card, whoever it was. The active GM's client asks for what
 * is left to do like for anything else, so it is done in one window, once. GM's client only.
 *
 * `src/gm.mjs` may be loaded twice, and then this watches twice: each request finds out by itself that it was done.
 */
import { SYSTEM_ID } from "../config/constants.mjs";
import { watchGMOnly } from "./gm-only-watch.mjs";
import { isRetired, mayLackMark, needsSettling } from "./basic-actions.mjs";
import { watchNeutral } from "./neutral-watch.mjs";
import { watchNumbers } from "./number-notice.mjs";
import { askGM } from "./queries.mjs";
import { watchDeltas } from "./token-deltas.mjs";

/**
 * Only the active GM asks, or each would. Nobody waits for this. When `settleActor` fails, `settleAll` asks again later.
 * A rename that fails is not made up for, for nothing stores the old name.
 */
async function ask(query, data) {
  if (!game.user.isActiveGM) return;
  try {
    await askGM(query, data);
  } catch (error) {
    console.warn(`${SYSTEM_ID} | "${query}" was not done for ${data.actor}.`, error);
  }
}

const settle = (actor) => ask("settleActor", { actor: actor.uuid });

/** The tokens with an actor of their own, on every scene. */
const copies = () =>
  game.scenes.contents.flatMap(({ tokens }) => tokens.filter((token) => !token.actorLink && token.baseActor));

/** One after the other: many requests at once would run into their deadline while they wait for each other. */
async function settleAll() {
  const retired = game.actors.filter(isRetired);
  for (const actor of game.actors.filter(needsSettling)) await settle(actor);
  const count = retired.filter((actor) => !isRetired(actor)).length;
  if (count && game.user.isActiveGM)
    ui.notifications.info("ANIMAPRIME.NpcsMade", { format: { count }, console: false });
  // The stored data tells which copies have such a card of their own, and spares Foundry building the actor of each one.
  for (const token of copies()) if (token._source.delta?.items?.some(mayLackMark)) await settle(token.actor);
}

/**
 * Passes on each rename with the name before, which Foundry no longer tells: so this client notes the name of every actor
 * as it last saw it. For a copy without a name of its own that is none, for it has that of its base actor.
 */
function watchNames() {
  const names = new Map();
  const keyOf = (actor) => (actor.token ?? actor).uuid;
  const note = (actor) => names.set(keyOf(actor), actor.name);
  const noteCopy = (token) => names.set(token.uuid, token._source.delta?.name);

  game.actors.forEach(note);
  copies().forEach(noteCopy);
  Hooks.on("createToken", noteCopy);
  Hooks.on("updateToken", noteCopy);
  Hooks.on("createActor", (actor) => {
    if (!actor.pack) note(actor);
  });
  Hooks.on("updateActor", (actor, { name }) => {
    if (!name || actor.pack) return;
    const from = names.get(keyOf(actor)) ?? actor.token?.baseActor?.name;
    note(actor);
    if (from && from !== actor.name) ask("renameTokens", { actor: actor.uuid, from });
  });
}

/** Call once `src/gm.mjs` is loaded. @param {Function} open  Opens a window by name. */
export function watchActors(open) {
  watchNeutral(open);
  watchDeltas();
  watchNames();
  watchNumbers();
  watchGMOnly();
  Hooks.on("createActor", (actor) => {
    if (!actor.pack && needsSettling(actor)) settle(actor);
  });
  Hooks.on("createItem", (item) => {
    if (item.actor && !item.pack && mayLackMark(item)) settle(item.actor);
  });
  // The active GM may have left before it was done.
  Hooks.on("userConnected", settleAll);
  settleAll();
}
