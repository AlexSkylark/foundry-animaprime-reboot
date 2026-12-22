/**
 * Foundry delivers a query to every window the asked user has open, and each would run the handler. When a GM has
 * Foundry open twice, exactly one window must act: the primary one, normally the one that opened last.
 *
 * The windows settle this by queries from the user to themself. The server relays those to all their windows in one
 * order, so all windows that hear them agree. A window that may have missed one answers nothing until it has reloaded
 * (`connection.mjs`).
 */
import { SYSTEM_ID } from "../config/constants.mjs";
import { isUpToDate } from "./connection.mjs";
import { withDeadline } from "./logic.mjs";

const QUERY = `${SYSTEM_ID}.window`;
const PROBE_TIMEOUT_MS = 2000;

/** This window. */
let own;
/** The window that answers queries; unknown while this window's own claim is on its way. */
let primary;
/** Whether this window is already asking if the primary one is still there. */
let probing = false;

export const isPrimaryWindow = () => primary !== undefined && primary === own && isUpToDate();

/** May this window act for the GM now? */
export const isAnswering = () => isPrimaryWindow() && game.user.isActiveGM;

export function registerWindowQuery() {
  own = foundry.utils.randomID();
  CONFIG.queries[QUERY] = ({ claim } = {}, { user }) => {
    if (user.id !== game.user.id) throw new Error("Only for a user's own windows");
    if (claim) primary = claim;
    // Unanswered by the other windows, so the probe below times out only when the primary one is gone.
    else if (!isPrimaryWindow()) return new Promise(() => {});
  };
}

/** Make this window the primary one. Until the claim has come back, it answers nothing. Does nothing for a player. */
export async function claimPrimaryWindow() {
  if (!game.user.isGM) return;
  primary = undefined;
  try {
    await game.user.query(QUERY, { claim: own });
  } catch (error) {
    console.warn(`${SYSTEM_ID} | Could not claim the queries for this window. The next one will try again.`, error);
  }
}

/** Take over if the primary window is gone. The request that revealed it is lost: its asker gets no answer. */
export async function replacePrimaryWindowIfGone() {
  if (probing || !game.user.isGM || !isUpToDate()) return;
  probing = true;
  const probe = game.user.query(QUERY, {}, { timeout: PROBE_TIMEOUT_MS });
  const found = await withDeadline(probe, 2 * PROBE_TIMEOUT_MS, new Error("No answer")).then(
    () => true,
    () => false,
  );
  probing = false;
  if (!found && !isPrimaryWindow()) await claimPrimaryWindow();
}
