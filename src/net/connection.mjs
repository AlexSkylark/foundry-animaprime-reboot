/**
 * Notices a lost connection, gets it back and brings the page up to date (WP-026). The one file that may use
 * `game.socket`.
 *
 * Foundry alone waits up to ten minutes for a connection that died in silence, gives up five seconds after one that
 * closed, and goes on with an old state after a short drop: what a client missed is never sent again. So this client
 * asks the server for a sign of life, never stops trying to reconnect, and reloads after every drop.
 */
import { SYSTEM_ID } from "../config/constants.mjs";
import { createHeartbeat, mayReload } from "./logic.mjs";

/** Between two questions to the server. Browsers stretch this to a minute in a tab that is out of sight. */
const PERIOD_MS = 10_000;
/** Unanswered questions in a row before the connection counts as dead. */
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
let reloading = false;

/** Does this page know everything the server has told it? If not, nothing may be decided or asked from here. */
export const isUpToDate = () => !outdated;

/** Start watching. Call once, in `init`: a drop while the world loads counts too. */
export function watchConnection() {
  const { socket } = game;
  const manager = socket?.io;
  // socket.io's own listener comes first. Foundry's reloads at once, whatever the user is writing.
  const [reloadAtOnce] = manager?.listeners?.("reconnect") ?? [];
  if (!manager?.engine?.close || !manager.reconnectionAttempts || !manager.reconnectionDelayMax || !reloadAtOnce) {
    console.warn(`${SYSTEM_ID} | Foundry's connection is not built as expected. Lost connections are left to Foundry.`);
    return;
  }
  manager.off("reconnect", reloadAtOnce);
  manager.reconnectionAttempts(Infinity);
  manager.reconnectionDelayMax(MAX_RETRY_DELAY_MS);

  socket.on("disconnect", (reason) => {
    outdated = true;
    // The server ended it on purpose: the world is closing or the session is over, and Foundry leaves the page.
    if (reason !== "io server disconnect") showBanner("ANIMAPRIME.Connection.Lost");
  });
  // A connection is not enough: the host may accept it before the world is back. `answered` does the rest.
  socket.on("connect", () => {
    heartbeat.answered();
    beat();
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
  if (!game.socket.connected) return; // socket.io is reconnecting.
  if (heartbeat.beat() === "ask") {
    // Foundry's own clock question: needs no rights, changes nothing, and only a running world answers it.
    game.socket.emit("time", answered);
    if (heartbeat.unanswered > 1 && !outdated) showBanner("ANIMAPRIME.Connection.Silent");
    return;
  }
  console.warn(`${SYSTEM_ID} | The server has not answered for ${PATIENCE} periods. Reconnecting.`);
  game.socket.io.engine.close();
}

function answered() {
  heartbeat.answered();
  if (outdated) catchUp();
  else hideBanner();
}

/** Reload, unless that would lose what the user is writing or has already happened too often. Repeated at every answer. */
function catchUp() {
  if (reloading) return;
  const now = Date.now();
  const times = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "[]");
  if (hasUnsavedText() || !mayReload(times, now, RELOADS)) return showBanner("ANIMAPRIME.Connection.Outdated", reload);
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...times.slice(-RELOADS.limit), now]));
  reload();
}

function reload() {
  reloading = true;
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
  const windows = Array.from(foundry.applications.detached.windows.values(), (detached) => detached.window);
  return [window, ...windows].some(({ document }) =>
    Array.from(document.querySelectorAll("prose-mirror")).some(holdsUnsavedText),
  );
}

/** The chat input stays "dirty" after its message was sent, but is empty then. */
const holdsUnsavedText = (editor) => (editor.id === "chat-message" ? editor.value !== "" : editor.isDirty());

/** @type {HTMLElement | null} */
let banner = null;

function showBanner(key, onReload) {
  if (banner?.dataset.key === key) return;
  hideBanner();
  banner = document.createElement("div");
  banner.dataset.key = key;
  banner.id = "animaprime-connection";
  banner.setAttribute("role", "status");
  banner.append(game.i18n.localize(key));
  if (onReload) {
    const button = document.createElement("button");
    button.type = "button";
    button.append(game.i18n.localize("ANIMAPRIME.Connection.Reload"));
    button.addEventListener("click", onReload);
    banner.append(button);
  }
  document.body.append(banner);
}

function hideBanner() {
  banner?.remove();
  banner = null;
}
