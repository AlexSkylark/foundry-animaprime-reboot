/** The names of tokens follow that of their actor, which Foundry leaves alone. GM's client only. */
import { applyChanges, findDocument } from "./documents.mjs";
import { QueryRefusal } from "./queries.mjs";

/** Finds a name as a word of its own: "Ana" is in "Ana (2)", not in "Banana". */
const wordOf = (name) => new RegExp(`(?<![\\p{L}\\p{N}])${RegExp.escape(name)}(?![\\p{L}\\p{N}])`, "gu");

/**
 * What stands before and after the name stays: "Angry Goblin (2)" becomes "Angry Orc (2)". A name of its own stays whole.
 * @param {string} name  Of the token.
 * @param {string} from  The old name of its actor.
 * @param {string} to    The new one.
 */
export function followName(name, from, to) {
  // Asked twice, "Goblin" to "Goblin King" must not give a "Goblin King King".
  const hasFollowed = wordOf(from).test(to) && wordOf(to).test(name);
  return hasFollowed ? name : name.replace(wordOf(from), () => to);
}

/**
 * Is this exactly what Foundry calls a duplicate of `original`, "Goblin (Copy)"? It does so in the language of whoever
 * copies, of which this client knows its own and English. In another language it is not recognized, and tokens keep
 * their name.
 */
const isDuplicateName = (name, original) =>
  [game.i18n.translations, game.i18n._fallback].some(
    (texts) => texts?.DOCUMENT?.CopyOf?.replace("{name}", () => original) === name,
  );

/**
 * What a token gets when its actor is renamed. Foundry gives an unlinked copy that is not called like its actor a name of
 * its own as it is created, "Goblin (2)", for its sheet: that one follows too.
 */
function tokenUpdate({ _source: { name, delta } }, old, to) {
  const update = { name: followName(name, old, to) };
  if (delta?.name) update["delta.name"] = followName(delta.name, old, to);
  return update;
}

/**
 * Asked by the GM's client itself (`actor-watch.mjs`), after the actor has its new name. A world actor gives it to its
 * prototype and to all its tokens, copies included; a copy to its token alone.
 * @param {{ actor: string, from: string }} data  The actor, and its name before.
 * @param {{ user: User }} context
 */
export async function renameTokens(data, { user }) {
  if (!user.isGM) throw new QueryRefusal("ANIMAPRIME.Query.NotOwner");
  const actor = findDocument(data?.actor, "Actor");
  const { from } = data;
  if (typeof from !== "string" || !from) throw new QueryRefusal("ANIMAPRIME.Query.NotFound");
  const { isToken, name: to } = actor;

  // A duplicate of "Goblin" is called "Goblin (Copy)", and its tokens "Goblin". Then that is what follows. Any other
  // prototype without the actor's whole name may hide it, as "Stranger" or "Count" does for "Count Orlok".
  const called = actor._source.prototypeToken.name;
  const old = !isToken && isDuplicateName(from, called) ? called : from;
  const tokens = isToken ? [actor.token] : actor.getDependentTokens({ concreteOnly: true });
  // A combatant has a name of its own only if somebody gave it one; without, it shows that of its token.
  const combatants = game.combats.contents
    .flatMap((fight) => [...fight.combatants])
    .filter((combatant) => combatant._source.name && tokens.includes(combatant.token));
  const changes = [
    ...tokens.map((token) => ({ document: token, update: tokenUpdate(token, old, to) })),
    ...combatants.map((one) => ({ document: one, update: { name: followName(one._source.name, old, to) } })),
  ];
  if (!isToken) changes.push({ document: actor, update: { "prototypeToken.name": followName(called, old, to) } });

  const changed = changes.filter(({ document, update }) =>
    Object.entries(update).some(([path, name]) => foundry.utils.getProperty(document._source, path) !== name),
  );
  if (changed.length) await applyChanges(changed);
}
