/**
 * Windows on demand (ADR-0009). A window is a file of its own, code and styles, that is loaded when it is first opened. The
 * entry holds only this.
 *
 * To add one: name `src/apps/<name>.mjs` and `styles/windows/<name>.css` in WINDOWS of tools/build.mjs, then open it with
 * `openWindow` or, for the sheet of a document, register what `sheetOnDemand` returns. Its styles go into the layer
 * `system.animaprime.apps`: Foundry puts only the main stylesheet into the layer `system` by itself.
 */
import { withDeadline } from "../net/logic.mjs";

const LOAD_TIMEOUT_MS = 10_000;

/** What was loaded or is on its way, by file name, and how often each file has failed. */
const loading = new Map();
const failures = new Map();

/**
 * Loads a file once; after a failure, again at the next call. Some browsers remember a failed address until the page
 * reloads, so the next attempt uses another one.
 */
function once(file, load) {
  if (loading.has(file)) return loading.get(file);
  const attempt = failures.get(file) ?? 0;
  const { href } = new URL(`./windows/${file}${attempt ? `?attempt=${attempt}` : ""}`, import.meta.url);
  const work = withDeadline(load(href), LOAD_TIMEOUT_MS, new Error(`${file} took too long to load`));
  loading.set(file, work);
  work.catch(() => {
    loading.delete(file);
    failures.set(file, attempt + 1);
  });
  return work;
}

/** A window that is popped out copies the links of the page, those that are open already get theirs here. */
function addStyles(href) {
  // Foundry keeps one that was closed in its list for a second. Nothing is loaded in it, nor does anybody say so.
  const detached = Array.from(foundry.applications.detached.windows.values(), ({ window: view }) => view);
  const links = [window, ...detached.filter(({ closed }) => !closed)].map((view) => {
    const { document } = view;
    const link = document.createElement("link");
    return new Promise((resolve, reject) => {
      view.addEventListener("pagehide", resolve, { once: true });
      Object.assign(link, { rel: "stylesheet", href, onload: resolve, onerror: reject });
      document.head.append(link);
    }).catch(() => {
      // Closing it breaks off what it loads.
      if (view.closed) return;
      link.remove();
      throw new Error(`Could not load ${href}`);
    });
  });
  return Promise.all(links);
}

/**
 * The module of a window, with its styles in place.
 * @param {string} name      Of its code.
 * @param {string} [styles]  Of its styles, when it shares them with others.
 */
export async function loadWindow(name, styles = name) {
  const [module] = await Promise.all([once(`${name}.mjs`, (href) => import(href)), once(`${styles}.css`, addStyles)]);
  return module;
}

/**
 * The same for somebody who waits for it: a failure is shown. `prepare`, which a module exports or the class that is to be
 * opened has, fetches its templates: without them there is no window either.
 * @param {string} name
 * @param {string} [styles]
 * @param {string} [id]  Which class is to be opened, of a file that holds several.
 * @returns {Promise<object|null>}
 */
export async function openWindow(name, styles, id) {
  try {
    const module = await loadWindow(name, styles);
    await withDeadline(
      Promise.resolve((module[id] ?? module).prepare?.()),
      LOAD_TIMEOUT_MS,
      new Error(`${name} has no templates`),
    );
    return module;
  } catch (error) {
    ui.notifications.error("ANIMAPRIME.Window.NotLoaded", { localize: true, console: false });
    console.error(error);
    return null;
  }
}

/**
 * What to register as the sheet of a document. It is never drawn itself: when it is opened, it loads the module and lets
 * the class of the same name take its place on the document.
 * @param {string} id  Name of the class the module exports. Foundry stores it as the choice of a user, so it must stay.
 * @param {string} name
 * @param {string} [styles]
 */
export const sheetOnDemand = (id, name, styles) =>
  class extends foundry.applications.api.DocumentSheetV2 {
    static name = id;

    /** @inheritDoc */
    async render(options = {}, more = {}) {
      if (options !== true && !options.force) return this;
      const module = await openWindow(name, styles, id);
      if (!module) return this;
      const { document } = this;
      if (document._sheet === this) document._sheet = new module[id]({ document });
      return document.sheet.render(options, more);
    }
  };
