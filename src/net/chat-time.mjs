/**
 * When chat cards are written at once, the server gives all of them the same time, and they end up in any order. So they
 * bring their own times, made here.
 *
 * The chat is sorted by the server's time of day, which a page does not know: `game.time.serverTime` counts from the start
 * of the world, and this computer's clock may be minutes off. So the page keeps the last time that the server gave, and
 * adds what has passed since. That is never later than the server's own clock, so what the server stamps next comes after.
 */

/** The server's time of day at the start of this page's own count, or somewhat less. */
let start = -Infinity;
/**
 * How much later than now a message may be dated. One that is further ahead is wrong: to come after it would keep our cards
 * at the end of the chat for as long. While the server has not said what time it is, it may be this page that is wrong.
 */
let ahead = Infinity;
/** @param {number} time  A time of day by the server's clock, until now. 0 is none. */
const learn = (time) => {
  if (time) start = Math.max(start, time - performance.now());
};

/** Asks the server what time it is. Without an answer, what the users do tells it: Foundry notes the server's time then. */
export async function askServerTime() {
  try {
    const { headers } = await fetch(import.meta.url, { method: "HEAD", cache: "no-store" });
    learn(Date.parse(headers.get("date")));
    if (start > -Infinity) ahead = 60_000;
  } catch {
    // The next cards may be dated by the clock of this computer.
  }
}

function serverNow() {
  for (const { lastActivityTime } of game.users) learn(lastActivityTime);
  return Math.floor(start === -Infinity ? Date.now() : start + performance.now());
}

/**
 * Gives new chat cards their times if there are several: in the order given, after every message in the chat. A single one
 * gets its time from the server.
 * @param {object[]} operations  As `foundry.documents.modifyBatch` takes them. Changed in place.
 */
export function dateCards(operations) {
  const isCards = ({ action, documentName }) => action === "create" && documentName === "ChatMessage";
  const cards = operations.filter(isCards).flatMap(({ data }) => data);
  if (cards.length < 2) return;
  const now = serverNow();
  const times = game.messages.map(({ timestamp }) => timestamp).filter((time) => time < now + ahead);
  const first = times.reduce((latest, time) => Math.max(latest, time + 1), now - cards.length);
  for (const [i, card] of cards.entries()) card.timestamp = first + i;
}
