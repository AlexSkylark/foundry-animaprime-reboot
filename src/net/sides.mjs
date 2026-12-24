/** The query that moves a being to the other side of a conflict (WP-025). */
import { sideChanges, sideOnSheet, unitOfToken } from "../documents/units.mjs";
import { dispositionOf, standOf } from "../rules/sides.mjs";
import { applyChanges, findDocument } from "./documents.mjs";
import { QueryRefusal } from "./queries.mjs";

/**
 * Only for a GM: owning the actor is not enough. A repeat writes the same side again, so it needs no mark.
 * @param {{ actor: string, side: import("../rules/sides.mjs").Stand }} data  The uuid of the actor of a sheet or unit
 * @param {{ user: User }} context
 * @returns {Promise<{ side: import("../rules/sides.mjs").Stand | null }>} The side it is on now. When that is not the one
 *   asked for, an active effect holds the disposition of a token, and the asker must say so.
 */
export async function changeSide(data, { user }) {
  if (!user.isGM) throw new QueryRefusal("ANIMAPRIME.Query.SideNotGM");
  const actor = findDocument(data?.actor, "Actor");
  // Foundry keeps a copy in memory after the actor it was made from is deleted.
  if (actor.isToken && !unitOfToken(actor.token)) throw new QueryRefusal("ANIMAPRIME.Query.NotFound");
  if (!canTake(actor.type, data.side)) throw new QueryRefusal("ANIMAPRIME.Query.WrongSide");

  await applyChanges(sideChanges(actor, data.side));
  return { side: sideOnSheet(actor) };
}

const canTake = (type, side) =>
  ["friendly", "neutral", "hostile"].includes(side) && standOf(type, dispositionOf(side)) === side;
