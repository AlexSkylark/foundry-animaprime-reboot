/**
 * What an unlinked token has of its own, its "delta", when it has nothing yet. Foundry 14.371 leaves that out for tokens
 * that come with their scene, and for linked ones that are unlinked. Then its server, which keeps the scene in memory,
 * loses the first change of the token's actor with the second: every open page is right, until it is loaded again.
 * With an empty delta it keeps both, so such a token gets one before anybody changes its actor. GM's client only.
 */
import { SYSTEM_ID } from "../config/constants.mjs";

/** The stored data tells, for `token.delta` builds one. A token whose actor was changed from this page has one. */
// eslint-disable-next-line no-restricted-syntax -- asks only whether there is an actor
const lacksDelta = ({ _source: { actorId, actorLink, delta } }) => Boolean(actorId) && !actorLink && !delta;

/** Tokens whose delta is on its way. For the whole page, like the hooks. */
const asked = new WeakSet();

/**
 * One request for a scene, and none for one that needs nothing. Nobody waits for it. Foundry changes all tokens of a batch
 * before it calls the first hook, so that one asks for all of them, still before anything else this page writes.
 */
async function giveDeltas(scene) {
  const tokens = scene.tokens.filter((token) => lacksDelta(token) && !asked.has(token));
  if (!tokens.length || scene.pack || !game.user.isActiveGM) return;
  for (const token of tokens) asked.add(token);
  try {
    const updates = tokens.map(({ id }) => ({ _id: id, delta: {} }));
    // Without `diff: false` this page finds nothing to change, and sends nothing. The server fills in the rest.
    await scene.updateEmbeddedDocuments("Token", updates, { diff: false });
  } catch (error) {
    console.warn(`${SYSTEM_ID} | The first change of an actor on ${scene.uuid} may be lost.`, error);
  } finally {
    for (const token of tokens) asked.delete(token);
  }
}

/** Every request leaves at once, so whatever this page changes afterwards comes after it. */
const giveAll = () => game.scenes.contents.forEach(giveDeltas);

/** Call before anything that may change an actor. */
export function watchDeltas() {
  Hooks.on("createScene", giveDeltas);
  Hooks.on("createToken", ({ parent }) => giveDeltas(parent));
  Hooks.on("updateToken", ({ parent }, changes) => {
    if ("actorLink" in changes || "actorId" in changes) giveDeltas(parent);
  });
  // The active GM may have left before it was done.
  Hooks.on("userConnected", giveAll);
  giveAll();
}
