/**
 * The parts of the query layer that need no Foundry: plain values in, plain values out.
 */

/** Request ids look like Foundry document ids, so a request id can also be the `_id` of the message it creates. */
export const isRequestId = (value) => typeof value === "string" && /^[A-Za-z0-9]{16}$/.test(value);

/**
 * Runs tasks strictly one after the other, in the order given. A task that fails does not stop the next one.
 * A task that never settles blocks every later one.
 * @returns {<T>(task: () => T | Promise<T>) => Promise<T>}
 */
export function createQueue() {
  let last = Promise.resolve();
  return (task) => {
    const result = last.then(task);
    last = result.catch(() => {});
    return result;
  };
}

/**
 * Runs the task of each key once. A repeated key gets the promise of the first run, finished or not, failed or not.
 * Each user has a memory of their own, so nobody can read, use up or push out the answer to another user's request.
 * @param {number} limit  How many finished keys to remember per user; the first to finish are forgotten first
 * @returns {<T>(userId: string, key: string, task: () => Promise<T>) => Promise<T>}
 */
export function createRepeatGuard(limit) {
  const memories = new Map();
  return (userId, key, task) => {
    if (!memories.has(userId)) memories.set(userId, { answers: new Map(), finished: [] });
    const { answers, finished } = memories.get(userId);
    if (answers.has(key)) return answers.get(key);

    const answer = task();
    answers.set(key, answer);
    const finish = () => {
      finished.push(key);
      if (finished.length > limit) answers.delete(finished.shift());
    };
    answer.then(finish, finish);
    return answer;
  };
}

/**
 * Settles like the promise, or rejects with `error` when that takes longer than `ms`. The work itself is not stopped.
 * @template T
 * @param {Promise<T>} promise
 * @param {number} ms
 * @param {Error} error
 * @returns {Promise<T>}
 */
export function withDeadline(promise, ms, error) {
  let timer;
  const deadline = new Promise((_resolve, reject) => {
    timer = setTimeout(() => reject(error), ms);
  });
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer));
}

/**
 * Decides when a silent connection counts as dead: after so many periods in a row without a sign of life. It counts
 * periods, not time, so a page that was asleep or busy does not mistake its own pause for silence.
 * @param {number} limit
 */
export function createHeartbeat(limit) {
  let unanswered = 0;
  let waiting = 0;
  return {
    /** How many periods have begun since the last sign of life. */
    get unanswered() {
      return unanswered;
    },
    /**
     * Call once per period. "dead" starts the count again, for the next connection.
     * @param {number} [bytesToSend]  How much is still waiting to be sent
     */
    beat(bytesToSend = 0) {
      // What was waiting to be sent is going out: a large upload delays the question, not the connection.
      if (bytesToSend < waiting) unanswered = 0;
      waiting = bytesToSend;
      if (unanswered >= limit) {
        unanswered = 0;
        return "dead";
      }
      unanswered++;
      return "ask";
    },
    showsLife() {
      unanswered = 0;
    },
  };
}

/**
 * May a page that has already reloaded at these times reload by itself again? Keeps a flapping connection from turning
 * into a reload loop.
 * @param {number[]} times  In milliseconds, like `now`
 * @param {number} now
 * @param {{ limit: number, within: number }} rule  At most `limit` reloads in any `within` milliseconds
 */
export const mayReload = (times, now, { limit, within }) => times.filter((t) => now - t < within).length < limit;

/**
 * The server says that this page's user is not logged in. That is true for good only when the world was already running
 * as the connection was made: the server assigns the login at that moment and never again.
 * @param {object} state
 * @param {{ userId: string | null }} state.session  What the server sent for this connection
 * @param {string} state.userId  Whose page this is
 * @param {boolean} state.isWorldReady   What the server has just answered
 * @param {boolean} state.wasWorldReady  What it answered the time before, on the previous connection
 * @returns {"none" | "wait" | "reconnect" | "reload"}  "none": the login is back
 */
export function whatToDoWithoutLogin({ session, userId, isWorldReady, wasWorldReady }) {
  if (session.userId === userId) return "none";
  if (!isWorldReady) return "wait";
  return session.userId !== null || wasWorldReady ? "reload" : "reconnect";
}

/**
 * Groups changes into as few update operations as Foundry allows: one per document type and parent, holding one update
 * per document.
 *
 * Two changes may touch the same document but not the same field with different values: one of them would be lost, so
 * that is an error and the caller has to add them up first.
 * @param {{ document: { uuid: string, id: string, documentName: string, parent?: object | null },
 *           update: Record<string, unknown> }[]} changes  `update` uses dotted paths, e.g. `{ "system.threatDice": 3 }`
 * @returns {{ action: "update", documentName: string, parent: object | null, updates: object[] }[]}
 */
export function groupUpdates(changes) {
  const byDocument = new Map();
  for (const { document, update } of changes) {
    if (!byDocument.has(document.uuid)) byDocument.set(document.uuid, { document, merged: {} });
    const { merged } = byDocument.get(document.uuid);
    for (const [path, value] of Object.entries(update)) {
      const clash = Object.keys(merged).find((other) =>
        other === path
          ? !Object.is(merged[other], value)
          : other.startsWith(`${path}.`) || path.startsWith(`${other}.`),
      );
      if (clash) throw new Error(`Two changes to "${path}" of ${document.uuid} in one batch`);
      merged[path] = value;
    }
  }

  const operations = [];
  for (const { document, merged } of byDocument.values()) {
    if (!Object.keys(merged).length) continue;
    const { documentName } = document;
    const parent = document.parent ?? null;
    let operation = operations.find((o) => o.documentName === documentName && o.parent === parent);
    if (!operation) operations.push((operation = { action: "update", documentName, parent, updates: [] }));
    operation.updates.push({ ...merged, _id: document.id });
  }
  return operations;
}
