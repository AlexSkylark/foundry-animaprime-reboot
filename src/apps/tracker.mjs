/**
 * Stands in for the combat tracker until its file is there (ADR-0009). Foundry makes its interface right after loading the
 * world and waits for nobody. This one is never drawn: the first time it is to be, it loads the real one, which takes its
 * place.
 */
import { loadWindow, openWindow } from "./windows.mjs";

/** Call once, in `init`. */
export function connectTracker() {
  CONFIG.ui.combat = class extends foundry.applications.sidebar.tabs.CombatTracker {
    /** Also when it was not asked to appear: after a failure, the next change of a fight tries again. @override */
    async render(options) {
      // At once, as the real one does.
      if (options?.combat !== undefined) this._configureRenderOptions({ combat: options.combat });
      // While the world is being drawn, a slow computer may take too long to load it: once more before it is a failure.
      await loadWindow("combat-tracker").catch(() => {});
      const module = await openWindow("combat-tracker");
      if (!module) return this;
      if (ui.combat === this) {
        const tracker = new module.AnimaPrimeCombatTracker();
        tracker.viewed = this.viewed;
        ui.combat = tracker;
      }
      return ui.combat.render({ ...options, force: true });
    }

    /** Somebody opens the tab, which is empty because loading has failed. @override */
    _onActivate() {
      this.render();
    }

    /** Foundry's looks for a row in the page, and there is none yet. @override */
    hoverCombatant() {}

    /** @override */
    async renderPopout() {
      await this.render();
      return ui.combat === this ? this : ui.combat.renderPopout();
    }
  };
}
