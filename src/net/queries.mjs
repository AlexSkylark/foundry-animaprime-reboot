/**
 * The channel through which any client asks the GM's client to act (ADR-0004, ADR-0008).
 * See README.md in this folder for the guarantees and for the rules a handler must follow.
 */
import { SYSTEM_ID } from "../config/constants.mjs";
import { checkConnection, isUpToDate } from "./connection.mjs";
import { createQueue, createRepeatGuard, isRequestId, withDeadline } from "./logic.mjs";
import {
  claimPrimaryWindow,
  isAnswering,
  isPrimaryWindow,
  registerWindowQuery,
  replacePrimaryWindowIfGone,
} from "./window.mjs";

const TIMEOUT_MS = 10_000;
/** Per user. */
const REMEMBERED_REQUESTS = 500;

const enqueue = createQueue();
const once = createRepeatGuard(REMEMBERED_REQUESTS);

/** Thrown by a handler to say no. The asker sees the text in their own language. Throw it before changing anything. */
export class QueryRefusal extends Error {
  /**
   * @param {string} key  Localization key
   * @param {Record<string, string | number>} [data]  Values for the placeholders of that text
   */
  constructor(key, data) {
    super(key);
    this.key = key;
    this.data = data;
  }
}

/** What `askGM` rejects with. `message` is localized and ready to show. */
export class QueryError extends Error {
  /**
   * @param {"noConnection" | "noGM" | "notPermitted" | "noAnswer" | "refused" | "failed"} code
   * @param {string} message
   * @param {ErrorOptions} [options]
   */
  constructor(code, message, options) {
    super(message, options);
    this.code = code;
  }
}

/**
 * Register the system's queries. Call once, in `init`, on every client: Foundry refuses to send a query the sender has
 * not registered.
 * @param {Record<string, (data: any, context: { user: User, requestId: string }) => unknown>} handlers
 *        By name, without prefix. `data` is whatever the asker sent: validate all of it. `user` is the asker, vouched
 *        for by the server. The return value must survive JSON.
 */
export function registerQueries(handlers) {
  registerWindowQuery();
  for (const [name, handler] of Object.entries(handlers)) {
    CONFIG.queries[`${SYSTEM_ID}.${name}`] = (request, { user }) => answer(name, handler, request, user);
  }
}

/** Start answering queries, if this client is a GM's. Call in `ready`. */
export const startAnswering = () => claimPrimaryWindow();

/**
 * Ask the active GM's client to run a query. The same path for everyone, the GM included.
 * @param {string} name  A name given to `registerQueries`
 * @param {object} data  Choices and ids only, JSON-serializable
 * @param {object} [options]
 * @param {string} [options.id]  Identifies the request. After `noAnswer`, send the same id again, so that the GM's client
 *                               can recognise it; a handler must also recognise it from stored state, because that
 *                               client forgets ids when it reloads. After any other answer, use a new id.
 * @param {number} [options.timeout]  In milliseconds
 * @returns {Promise<any>} What the handler returned
 * @throws {QueryError}
 */
export async function askGM(name, data, { id = foundry.utils.randomID(), timeout = TIMEOUT_MS } = {}) {
  if (!isRequestId(id)) throw new TypeError(`Not a request id: "${id}"`);
  const query = `${SYSTEM_ID}.${name}`;
  if (!(query in CONFIG.queries)) throw new Error(`No query named "${name}" is registered`);
  const fail = (code, key, cause) => new QueryError(code, game.i18n.localize(key), { cause });

  if (!isUpToDate()) throw fail("noConnection", "ANIMAPRIME.Query.NoConnection");
  const gm = game.users.activeGM;
  if (!gm) throw fail("noGM", "ANIMAPRIME.Query.NoGM");
  if (!game.user.hasPermission("QUERY_USER")) throw fail("notPermitted", "ANIMAPRIME.Query.NotPermitted");

  let reply;
  try {
    const sent = gm.query(query, { id, data }, { timeout });
    // Foundry's own timeout runs on the server, so it never arrives if this client's connection drops meanwhile.
    reply = await withDeadline(sent, timeout + 1000, new Error("The connection was lost while waiting"));
  } catch (error) {
    checkConnection();
    throw fail("noAnswer", "ANIMAPRIME.Query.NoAnswer", error);
  }
  if (reply.refused) throw new QueryError("refused", game.i18n.format(reply.refused.key, reply.refused.data ?? {}));
  if (reply.failed) throw fail("failed", "ANIMAPRIME.Query.Failed");
  return reply.value;
}

/** Only for a window that holds the request: every other one gave it up for good, so nobody has applied it. */
const MOVED = { refused: { key: "ANIMAPRIME.Query.Moved" } };

/** The first answer wins, so a window that is not the one to answer, or cannot know the answer, must give none. */
const silence = () => new Promise(() => {});

/** Runs on the client that was asked. Any client can be sent a query, by any user. */
async function answer(name, handler, request, user) {
  if (!isPrimaryWindow()) {
    replacePrimaryWindowIfGone();
    return silence();
  }
  if (!isRequestId(request?.id)) return { failed: true };

  const { id, data } = request;
  const task = () => run(name, handler, data, { user, requestId: id });
  const reply = await once(user.id, `${name}.${id}`, () => enqueue(task));
  // After a reconnect the server counts its questions from zero, and would take this for the answer to another one.
  return isUpToDate() ? reply : silence();
}

/** One request, when its turn in the queue has come. */
async function run(name, handler, data, context) {
  // Another GM or window may have taken over while the request waited.
  if (!isAnswering()) return MOVED;
  try {
    return { value: await handler(data, context) };
  } catch (error) {
    if (error instanceof QueryRefusal) return { refused: { key: error.key, data: error.data } };
    // The details stay with the GM: they may name things the player should not see.
    console.error(`${SYSTEM_ID} | Query "${name}" from ${context.user.name} failed.`, error);
    return { failed: true };
  }
}
