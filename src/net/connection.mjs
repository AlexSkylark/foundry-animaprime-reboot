/**
 * Notices a lost connection, gets it back and brings the page up to date (WP-026). The one file that may use
 * `game.socket`.
 *
 * Foundry alone waits up to ten minutes for a connection that died in silence, gives up five seconds after one that
 * closed, and goes on with an old state after a short drop: what a client missed is never sent again. So this client
 * watches for signs of life, never stops trying to reconnect, and reloads after every drop.
 */
import { SYSTEM_ID } from "../config/constants.mjs";
import { createHeartbeat, mayReload, whatToDoWithoutLogin } from "./logic.mjs";

/** Between two questions to the server. Browsers stretch this to a minute in a tab that is out of sight. */
const PERIOD_MS = 10_000;
/** Periods in a row without a sign of life before the connection counts as dead. */
const PATIENCE = 2;
/** Longest pause between two attempts to reconnect: a host that has to wake up is not hammered. */
const MAX_RETRY_DELAY_MS = 10_000;
/** More reloads than this are left to the user. */
const RELOADS = { limit: 3, within: 5 * 60_000 };
const STORAGE_KEY = `${SYSTEM_ID}.reloads`;

const heartbeat = createHeartbeat(PATIENCE);
let timer;
/** Whether this page may lack changes that others made. Only a reload cures that. */
let outdated = false;
/** Whether the world was running when the server was last asked. It is asked only while this page has no login. */
let wasWorldReady = false;
let reloading = false;

/** Does this page know everything the server has told it? If not, nothing may be decided or asked from here. */
export const isUpToDate = () => !outdated;

/** Start watching. Call once, in `init`: a drop while the world loads counts too. */
export function watchConnection() {
  const { socket } = game;
  const manager = socket?.io;
  // socket.io's own listener comes first. Foundry's reloads at once, whatever the user is writing.
  const [reloadAtOnce] = manager?.listeners?.("reconnect") ?? [];
  // Foundry keeps the session, and reloads at once when there is none.
  const [keepSession] = socket?.listeners?.("session") ?? [];
  const isKnown = manager?.engine?.close && manager.reconnectionAttempts && manager.reconnectionDelayMax;
  if (!isKnown || !reloadAtOnce || !keepSession) {
    console.warn(`${SYSTEM_ID} | Foundry's connection is not built as expected. Lost connections are left to Foundry.`);
    return;
  }
  manager.off("reconnect", reloadAtOnce);
  manager.reconnectionAttempts(Infinity);
  manager.reconnectionDelayMax(MAX_RETRY_DELAY_MS);
  for (const sign of ["open", "ping", "packet"]) manager.on(sign, showsLife);

  socket.off("session", keepSession);
  socket.on("session", (session) => {
    socket.session = session;
    if (isLoggedIn()) wasWorldReady = false;
    else outdated = true;
    // A connection alone is not enough: the host may accept it before the world is back. What `beat` asks does the rest.
    beat();
  });
  socket.on("disconnect", (reason) => {
    outdated = true;
    // The server ended it on purpose: the world is closing or the session is over, and the page is about to be left.
    if (reason === "io server disconnect") return;
    // Any other reason than this page closing it itself: the world may have changed meanwhile.
    if (reason !== "forced close") wasWorldReady = false;
    showBanner("Lost");
  });

  timer = setInterval(beat, PERIOD_MS);
  document.addEventListener("visibilitychange", () => document.hidden || checkConnection());
  window.addEventListener("online", checkConnection);
  watchTyping(window);
  Hooks.on("openDetachedWindow", (_id, detached) => watchTyping(detached));
}

/** Tell the user why the page has just reloaded. Call in `ready`. */
export function explainReload() {
  if (!sessionStorage.getItem(`${STORAGE_KEY}.explain`)) return;
  sessionStorage.removeItem(`${STORAGE_KEY}.explain`);
  ui.notifications.warn("ANIMAPRIME.Connection.Reloaded", { localize: true, console: false });
}

/** Ask now, unless a question is already waiting. Call when something suggests that the connection may be dead. */
export function checkConnection() {
  if (!timer || heartbeat.unanswered) return;
  clearInterval(timer);
  timer = setInterval(beat, PERIOD_MS);
  beat();
}

/** This page may have missed something: stop acting on what it knows, and reload once the server answers. */
export function distrustPage() {
  outdated = true;
  if (timer) checkConnection();
  else reload();
}

function beat() {
  const { socket } = game;
  const { engine } = socket.io;
  const isDead = heartbeat.beat(engine.transport?.ws?.bufferedAmount) === "dead";
  if (!socket.connected) {
    outdated = true;
    if (socket.session) showBanner("Lost");
  }
  if (isDead && engine.readyState === "open") {
    console.warn(`${SYSTEM_ID} | No sign of life from the server for ${PATIENCE} periods. Reconnecting.`);
    engine.close();
  } else if (socket.connected) {
    // Foundry's own clock question: needs no rights, changes nothing, and only a running world answers it.
    if (isLoggedIn()) socket.emit("time", () => outdated && catchUp());
    // The login is assigned only while a world runs, so without one its absence proves nothing.
    else if (socket.session) socket.emit("getWorldStatus", (status) => continueWithoutLogin(Boolean(status)));
    else catchUp(); // The server does not even know the session any more, and has hung up.
    if (heartbeat.unanswered > 1 && !outdated) showBanner("Silent");
  } else if (engine.readyState === "closed") {
    // Does nothing while socket.io is trying by itself. It is not if a listener threw when the connection closed, as
    // Foundry's own does before the interface exists.
    socket.connect();
  }
}

const isLoggedIn = () => game.socket.session?.userId === game.userId;

function continueWithoutLogin(isWorldReady) {
  const { socket, userId } = game;
  const next = whatToDoWithoutLogin({ session: socket.session, userId, isWorldReady, wasWorldReady });
  wasWorldReady = isWorldReady;
  if (next === "wait") showBanner("NoWorld");
  if (next === "reconnect") socket.io.engine.close();
  if (next === "reload") catchUp();
}

function showsLife() {
  heartbeat.showsLife();
  if (!outdated) hideBanner();
}

/** Reload, unless that would lose what the user is writing or has already happened too often. Repeated at every answer. */
function catchUp() {
  const isWriting = hasUnsavedText();
  if (!isWriting && mayReload(pastReloads(), Date.now(), RELOADS)) return reloadIfPossible();
  showBanner(!isLoggedIn() ? "LoggedOut" : isWriting ? "Unsaved" : "Outdated", reloadIfPossible);
}

/** Without a server that can deliver the page, or a running world, a reload ends on an error page that only F5 leaves. */
async function reloadIfPossible() {
  if (reloading) return;
  reloading = true;
  const wasWriting = hasUnsavedText(); // Then the user has pressed the button.
  const obstacle = await findObstacle();
  if (!obstacle && (wasWriting || !hasUnsavedText())) return reload();
  reloading = false; // The next answer to `beat` tries again.
  if (obstacle) showBanner(obstacle);
}

async function findObstacle() {
  let response;
  try {
    const route = foundry.utils.getRoute("api/status");
    response = await fetch(route, { cache: "no-store", signal: AbortSignal.timeout(PERIOD_MS) });
  } catch {
    return "Silent";
  }
  if (response.status >= 500) return "Silent";
  const status = await response.json().catch(() => null);
  return status?.active === false ? "NoWorld" : null; // Not Foundry's answer? Then do what Foundry does: reload.
}

const pastReloads = () => JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "[]");

function reload() {
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...pastReloads().slice(-RELOADS.limit), Date.now()]));
  sessionStorage.setItem(`${STORAGE_KEY}.explain`, "1");
  foundry.utils.debouncedReload();
}

/** Text fields and code editors the user has typed into. What a script writes into a field does not count. */
const typedIn = new Set();
const TEXT_FIELDS =
  "textarea, code-mirror, input:not([type]), input[type=text], input[type=number], input[type=password]";

function watchTyping({ document }) {
  const early = { capture: true }; // Before a sheet can stop the event.
  const onInput = ({ target }) => {
    dropRemovedFields();
    const field = target.closest(TEXT_FIELDS);
    if (field) typedIn.add(field);
  };
  const onSubmit = ({ target }) => {
    for (const field of typedIn) if (target.contains(field)) typedIn.delete(field);
  };
  document.addEventListener("input", onInput, early);
  document.addEventListener("submit", onSubmit, early);
}

/** A form that was saved or closed is drawn anew or gone, and its fields with it. */
function dropRemovedFields() {
  for (const field of typedIn) if (!field.isConnected) typedIn.delete(field);
}

/** Is there text on the page, or in a detached window, that a reload would lose? */
function hasUnsavedText() {
  dropRemovedFields();
  // A code editor does not tell what it held before: `defaultValue` is undefined.
  if (Array.from(typedIn).some((field) => field.value !== field.defaultValue)) return true;
  return foundry.applications.detached.querySelectorAll("prose-mirror").some(holdsUnsavedText);
}

/** The chat input stays "dirty" after its message was sent, but is empty then. */
const holdsUnsavedText = (editor) => (editor.id === "chat-message" ? editor.value !== "" : editor.isDirty());

/** @type {HTMLElement[]} One for each open page. */
let banners = [];

function showBanner(name, onReload) {
  const key = `ANIMAPRIME.Connection.${name}`;
  if (banners[0]?.dataset.key === key || !game.i18n.has(key)) return; // The texts load after `init`.
  hideBanner();
  const detached = Array.from(foundry.applications.detached.windows.values(), ({ window }) => window.document);
  banners = [document, ...detached].map((page) => {
    const banner = page.createElement("div");
    banner.dataset.key = key;
    banner.id = "animaprime-connection";
    banner.setAttribute("role", "status");
    banner.append(game.i18n.localize(key));
    if (onReload) {
      const button = page.createElement("button");
      button.type = "button";
      button.append(game.i18n.localize("ANIMAPRIME.Connection.Reload"));
      button.addEventListener("click", onReload);
      banner.append(button);
    }
    page.body.append(banner);
    return banner;
  });
}

function hideBanner() {
  for (const banner of banners) banner.remove();
  banners = [];
}
