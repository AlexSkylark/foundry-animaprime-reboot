/**
 * The window of a goal (docs/visual-identity.md, G27). The GM has its numbers and switches in it; everybody else reads,
 * and of a goal of the enemies no more than the percentage.
 */
import { templatePath } from "../config/constants.mjs";
import { sideOnSheet } from "../documents/units.mjs";
import { goalAfterAchievement } from "../rules/goals.mjs";
import { mayReadNumbers, nameForReader } from "./actor-view.mjs";
import { ActorWindow } from "./actor-window.mjs";
import { GOAL_CONTENT, GOAL_COUNTS } from "./goal-parts.mjs";

const template = (name, more) => ({ template: templatePath(`sheets/${name}.hbs`), ...more });

export class GoalSheet extends ActorWindow {
  /** The build may rename classes, and Foundry makes element ids and hook names from this. */
  static name = "GoalSheet";

  static DEFAULT_OPTIONS = {
    classes: ["small-sheet"],
    position: { width: 420, height: "auto" },
    actions: { stepCount: GoalSheet.#stepCount, toggleCompleted: GoalSheet.#toggleCompleted },
  };

  static PARTS = {
    layout: template("goal-layout", { root: true }),
    header: template("small-header"),
    progress: template("goal-progress"),
    state: template("goal-state"),
    controls: template("goal-controls"),
  };

  /** @inheritDoc */
  get title() {
    return nameForReader(this.actor);
  }

  /** A goal has no padlock: it is the GM's. @inheritDoc */
  get isEditable() {
    return super.isEditable && game.user.isGM;
  }

  /** @inheritDoc */
  _describeParts() {
    const { actor, isEditing } = this;
    const { img, system } = actor;
    const view = {
      ...{ name: this.title, img, system, isEditing },
      stored: system._source,
      side: sideOnSheet(actor),
      isInPack: Boolean(actor.pack),
      isSecret: !mayReadNumbers(actor),
      mayChange: this.isEditable,
    };
    const say = (key, data) => game.i18n.localize(key, data);
    return Object.fromEntries(Object.entries(GOAL_CONTENT).map(([id, part]) => [id, part(view, say)]));
  }

  static #stepCount(_event, target) {
    this._step(GOAL_COUNTS[target.dataset.kind], target);
  }

  /** The GM completes it by hand as an achievement would, or opens it again. */
  static #toggleCompleted() {
    this._change(() => {
      const goal = this.actor.system._source;
      const system = goal.completed ? { completed: false } : goalAfterAchievement(goal, { completed: true });
      return { system };
    });
  }
}

export const prepare = () => GoalSheet.prepare();
