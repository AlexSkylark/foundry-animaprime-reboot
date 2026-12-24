/**
 * The combat tracker: two teams, who may go, and the steps of a fight (docs/visual-identity.md, G23, G24). Foundry's own
 * tracker with other parts: choosing among fights, menus, hovering and the popped-out tab are still its. A row is a unit,
 * whatever number of combatants it has, and stands for them all.
 *
 * Rows are no parts of Foundry's, which are fixed: they are drawn one by one here, and a row that stays the same is not
 * touched.
 */
import { assetPath, SYSTEM_ID, templatePath } from "../config/constants.mjs";
import { conditionsOf } from "../data/actor-models.mjs";
import { goalTokensInFight, nameOf, turnUnits, unitOfCombatant } from "../documents/units.mjs";
import { CONDITIONS } from "../rules/conditions.mjs";
import { actionsAllowed, turnsOf } from "../rules/turn-order.mjs";
import { boostedSign } from "./boosted.mjs";
import { loadComponents, say } from "./components.mjs";
import { DrawsChanges, changesOf, focusIn, isShown, selectorOf } from "./draw-changes.mjs";
import { timesOf } from "./lasting.mjs";
import { pictureOf } from "./token-picture.mjs";
import { bandPart, footerPart, headerPart, lists, nowPart, queuePart } from "./tracker-parts.mjs";

const { CombatTracker } = foundry.applications.sidebar.tabs;

const template = (name) => templatePath(`combat/${name}.hbs`);

/** The steps of a fight that have a button: methods of the Combat document, which ask the GM's client. */
const WAYS = ["goBack", "goForward"];
const STEPS = ["startCombat", "nextTurn", "previousTurn", "nextRound", "endCombat", ...WAYS];

/** What Foundry's menus have for initiative. */
const INITIATIVE_ENTRIES = ["COMBATANT.ACTIONS.Clear", "COMBATANT.ACTIONS.Reroll", "COMBAT.InitiativeReset"];
const withoutInitiative = (entries) => entries.filter(({ label }) => !INITIATIVE_ENTRIES.includes(label));

/* -------------------------------------------- */
/*  Reading the fight                           */
/* -------------------------------------------- */

/**
 * Combatants that somebody has just added. The GM's client lets their units into a running fight a moment later, and only
 * then is it true that who is not on record takes no part.
 */
const arriving = new WeakSet();
const ARRIVAL_MS = 3_000;

/**
 * Where the units stand in the round. Nothing else in the tracker asks the record of the fight about a unit.
 * @param {Combat} fight
 * @returns {(id: string, combatants: Combatant[]) => { states: string[], turns: import("./tracker-parts.mjs").Turns|null, places: number[] }}  For a
 *   unit, keys of `ANIMAPRIME.Tracker.State`, its turns if it has any, and the places in the round of those it took.
 */
function standingsIn(fight) {
  const { hasBegun, turn } = fight.system;
  const known = new Map(turnUnits(fight).map((unit) => [unit.id, unit]));
  const acting = fight.actingUnit?.id;
  const free = new Set(fight.unitsToGo);
  return (id, combatants) => {
    const unit = known.get(id);
    if (!unit) return { states: combatants.some((one) => arriving.has(one)) ? [] : ["out"], turns: null, places: [] };
    const states = [unit.hidden && "hidden", unit.defeated && "fallen"].filter(Boolean);
    if (!hasBegun) return { states, turns: null, places: [] };
    const { left, extra, lost } = turnsOf(turn, unit);
    const places = turn.acted.flatMap((one, place) => (one === id ? place : []));
    const isActing = id === acting;
    if (isActing) states.push("acting");
    else if (free.has(id)) states.push("free");
    else if (places.length) states.push(left ? "again" : "acted");
    // Rules-spec Q51.
    else if (turn.joined.includes(id)) states.push("joined");
    return { states, places, turns: { left, extra, lost, more: isActing ? actionsAllowed(turn) - 1 : 0 } };
  };
}

/** Whether players see a combatant: the same as `visible` of the Combatant, which is about the current user. */
const isShownToAll = ({ hidden, token, actor }) => !hidden && (actor?.type === "character" || !token?.hidden);

/** @returns {Map<string, Combatant[]>}  The combatants of each unit, by its id. */
function beingsIn(fight) {
  const beings = Map.groupBy(fight.combatants, (one) => unitOfCombatant(one)?.id);
  beings.delete(undefined);
  return beings;
}

const isOnScene = ({ token }) => Boolean(token?.parent.isView);

/**
 * The units this user may know of, each with the combatant that stands for it: one that the user sees, on the scene that is
 * looked at if there is one.
 * @returns {import("./tracker-parts.mjs").UnitEntry[]}
 */
function unitsIn(fight) {
  const standingOf = standingsIn(fight);
  const entries = [];
  for (const [id, combatants] of beingsIn(fight)) {
    const seen = combatants.filter(({ visible }) => visible);
    const combatant = seen.find(isOnScene) ?? seen[0];
    if (!combatant) continue;
    const { actor, side, role, token } = unitOfCombatant(combatant);
    if (role === "goal") continue;
    const { system, statuses } = actor;
    const stored = system._source;
    const { states, ...standing } = standingOf(id, combatants);
    const isHidden = combatants.every(({ hidden }) => hidden);
    if (game.user.isGM && !isHidden && !combatants.some(isShownToAll)) states.push("unseen");
    const conditions = conditionsOf(actor);
    const times = timesOf(actor);
    entries.push({
      ...{ id: combatant.id, name: nameOf({ token, actor }), side, states, isHidden, ...standing },
      // Its own if it was given one. Foundry makes a picture of a token that is a video, see `_prepareContext`.
      img: combatant._source.img || pictureOf({ token, actor }) || combatant._thumb || CONST.DEFAULT_TOKEN,
      isAlly: role === "ally",
      isOwner: actor.isOwner,
      isOnScene: isOnScene(combatant),
      isMarked: combatants.some(({ defeated }) => defeated) || statuses.has(CONFIG.specialStatusEffects.DEFEATED),
      ...{ wounds: stored.health.value, maxWounds: system.health.max, threat: stored.threatDice },
      ...{ defense: system.effectiveDefense, scale: system.powerScale },
      // First, for of many only two are shown.
      conditions: [boostedSign({ id })].filter(Boolean).concat(
        CONDITIONS.filter((one) => one.id in conditions).map((one) => ({
          id: one.id,
          icon: assetPath(`icons/${one.icon}`),
          time: times[one.id] ?? null,
        })),
      ),
    });
  }
  return entries;
}

/** The goals this user may know of. One with several tokens is known as soon as one of them is. */
function goalsOf(fight) {
  const beings = beingsIn(fight);
  return goalTokensInFight(fight).flatMap((units) => {
    const combatants = beings.get(units[0].id) ?? [];
    if (combatants.length && !combatants.some(({ visible }) => visible)) return [];
    const seen = units.find(({ token }) => game.user.isGM || !token.hidden);
    return seen ? [{ id: seen.token.uuid, name: nameOf(seen), side: seen.side, system: seen.actor.system }] : [];
  });
}

/** @returns {import("./tracker-parts.mjs").FightView} */
function viewOf(fight) {
  const { name, system, canGoBack, canGoForward, canRedo } = fight;
  return { name, round: system.round, canGoBack, canGoForward, canRedo };
}

/* -------------------------------------------- */
/*  Keeping up                                  */
/* -------------------------------------------- */

/** A combatant takes the picture of its token, or the still of a video, only once. */
function renewPictures(isMeant) {
  for (const { combatants } of game.combats.contents)
    for (const one of combatants.filter(isMeant)) {
      one._thumb = null;
      one.reset();
    }
}

/** Foundry draws its tracker after changes of combatants, and of actors and effects of their tokens. This is the rest. */
function watch(redraw) {
  let isAsked = false;
  const redrawSoon = () => {
    if (isAsked) return;
    isAsked = true;
    queueMicrotask(() => {
      isAsked = false;
      redraw();
    });
  };
  Hooks.on("updateToken", (token, changed) => {
    if (changed.texture) renewPictures((one) => one.token === token);
    if (isShown(changed)) redrawSoon();
  });
  // A GM has said that the turns of a token are right (src/documents/trust.mjs).
  Hooks.on("updateScene", (_scene, changed) => changed.flags?.[SYSTEM_ID] && redrawSoon());
  for (const event of ["createToken", "deleteToken", "deleteActor"]) Hooks.on(event, redrawSoon);
  Hooks.on("createCombatant", (combatant) => {
    arriving.add(combatant);
    setTimeout(() => {
      arriving.delete(combatant);
      redrawSoon();
    }, ARRIVAL_MS);
  });
  // The goals, and who fights without a token, whatever tokens its actor has elsewhere.
  const fights = (actor) =>
    game.combats.contents.some(({ combatants }) => combatants.some((one) => !one.token && one.actor === actor));
  const isAlone = (actor) => actor && (actor.type === "goal" || fights(actor));
  Hooks.on("updateActor", (actor, changed) => {
    if (changed.img) renewPictures((one) => one.actor === actor);
    if (isAlone(actor)) redrawSoon();
  });
  for (const event of changesOf("ActiveEffect")) Hooks.on(event, ({ target }) => isAlone(target) && redrawSoon());
}

/** Fields that mean nothing here: initiative, and what Foundry's own rows and turns would do. */
function dropFields(element, ...names) {
  for (const name of names) element.querySelector(`[name="${name}"]`)?.closest(".form-group").remove();
}

function trimSettings() {
  Hooks.on("renderCombatantConfig", (_app, element) => dropFields(element, "initiative"));
  const setting = (name) => `core.combatTrackerConfig.${name}`;
  Hooks.on("renderCombatTrackerConfig", (_app, element) =>
    dropFields(element, setting("resource"), setting("skipDefeated")),
  );
}

/** Brings a list to these rows and moves only what is not in its place. */
function arrange(list, elements) {
  const wanted = new Set(elements);
  for (const child of [...list.children]) if (!wanted.has(child)) child.remove();
  elements.forEach((element, i) => {
    if (list.children[i] !== element) list.insertBefore(element, list.children[i] ?? null);
  });
}

/* -------------------------------------------- */
/*  The tracker                                 */
/* -------------------------------------------- */

export class AnimaPrimeCombatTracker extends DrawsChanges(CombatTracker) {
  /** The build may rename classes, and Foundry makes the names of hooks from this. */
  static name = "AnimaPrimeCombatTracker";

  static DEFAULT_OPTIONS = {
    classes: ["animaprime"],
    actions: {
      ...Object.fromEntries(STEPS.map((step) => [step, AnimaPrimeCombatTracker.#takeStep])),
      takeTurn: AnimaPrimeCombatTracker.#takeTurn,
    },
  };

  /** `tracker` holds the places of the headings, so it comes before them. It never changes. */
  static PARTS = {
    header: { template: template("header") },
    now: { template: template("now") },
    tracker: { template: template("tracker") },
    queue: { template: template("band") },
    friendly: { template: template("band") },
    hostile: { template: template("band") },
    below: { template: template("now") },
    footer: { template: template("footer") },
  };

  /** What each row was last drawn from, and its element, by its key. */
  #rows = new Map();

  /** The keys of the rows of each list. */
  #lists = {};

  /** What tells the turn whose row was brought into sight from all others. */
  #turn;

  /** While something is being asked, so that a second click does not ask twice. */
  #isAsking = false;

  /* -------------------------------------------- */
  /*  Drawing                                     */
  /* -------------------------------------------- */

  /**
   * Looks at another fight as soon as it is asked to, and draws when its turn comes. Foundry does both when the drawing in
   * progress is done, but its Combat goes on with `viewed` right after asking: of a fight that is deleted while its last
   * changes are drawn, it would activate the deleted one. @override
   */
  async render(options, more) {
    if (this.isPopout || options?.combat === undefined) return super.render(options, more);
    const { combat, ...rest } = options;
    this._configureRenderOptions({ combat });
    return super.render(rest, more);
  }

  /** @inheritDoc */
  async _preFirstRender(context, options) {
    await Promise.all([super._preFirstRender(context, options), loadComponents()]);
  }

  /** @inheritDoc */
  async _prepareContext(options) {
    const combatants = this.viewed?.combatants.contents ?? [];
    await Promise.all(combatants.map((one) => this._getCombatantThumbnail(one)));
    return super._prepareContext(options);
  }

  /**
   * The still of a video takes a moment. When the token has got another picture by then, Foundry would keep the old one for
   * good; and when no still can be made, as of a file that is gone, it would not draw the tracker at all. @inheritDoc
   */
  async _getCombatantThumbnail(combatant) {
    const video = combatant._videoSrc;
    let picture;
    try {
      picture = await super._getCombatantThumbnail(combatant);
    } catch {
      picture = combatant._thumb = CONST.DEFAULT_TOKEN;
    }
    if (combatant._videoSrc === video) return picture;
    combatant._thumb = null;
    return this._getCombatantThumbnail(combatant);
  }

  /** @inheritDoc */
  _describeParts() {
    const { viewed: fight, combats } = this;
    const reader = { isGM: game.user.isGM, canPing: game.user.hasPermission("PING_CANVAS") };
    const units = fight ? unitsIn(fight) : [];
    const view = fight && viewOf(fight);
    const now = nowPart(view, units, reader, say);
    const fights = combats.map(({ id, name }, i) => ({ id, name, label: i + 1, isActive: id === fight?.id }));
    return {
      header: headerPart(view, fights, reader, say),
      now: now.isBelow ? {} : now,
      below: now.isBelow ? now : {},
      queue: queuePart(view, reader, say),
      friendly: bandPart("friendly", units, reader, say),
      hostile: bandPart("hostile", units, reader, say),
      footer: footerPart(view, units, reader, say),
      // No parts of their own: see `_onRender` and `_renderHTML`.
      spoken: now.spoken,
      turn: fight?.turnOf()?.mark,
      lists: lists(units, fight ? goalsOf(fight) : [], reader, say),
    };
  }

  /** @inheritDoc */
  async _renderHTML(context, options) {
    const { renderTemplate } = foundry.applications.handlebars;
    const known = options.isFirstRender ? new Map() : this.#rows;
    const draw = async (row) => {
      const content = JSON.stringify(row);
      const before = known.get(row.key);
      if (before?.content === content) return [row.key, before];
      const element = foundry.utils.parseHTML(await renderTemplate(template("row"), row));
      return [row.key, { content, element, replaces: before?.element }];
    };
    const lists = Object.entries(context.described.lists);
    this.#rows = new Map(await Promise.all(lists.flatMap(([, rows]) => rows.map(draw))));
    this.#lists = Object.fromEntries(lists.map(([name, rows]) => [name, rows.map(({ key }) => key)]));
    return super._renderHTML(context, options);
  }

  /** @inheritDoc */
  _replaceHTML(result, content, options) {
    const page = content.ownerDocument;
    const focused = content.contains(page.activeElement) ? page.activeElement : null;
    super._replaceHTML(result, content, options);

    for (const row of this.#rows.values()) {
      row.replaces?.replaceWith(row.element);
      delete row.replaces;
    }
    for (const [name, keys] of Object.entries(this.#lists)) {
      const elements = keys.map((key) => this.#rows.get(key).element);
      arrange(content.querySelector(`[data-list="${name}"]`), elements);
    }

    if (focused) this.#focusAgain(focused);
  }

  /**
   * The step may be done and its button gone. Whoever uses the keyboard goes on from what happens now: the buttons for the turn,
   * or else the side that chooses or the unit that acts, or the empty place of those buttons, right before the next round. Where
   * there is no further way back, the way forward is beside it.
   */
  #focusAgain(control) {
    const other = WAYS.includes(control.name) && ".ap-band button:enabled";
    const next = "[data-choosing], .ap-unit.active button";
    focusIn(this.element, selectorOf(control), other, ".ap-now:has(*)", next, "[data-empty]");
  }

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options);
    const { spoken, turn } = context.described;
    // Always the same element, or a change in it would not be spoken.
    const status = this.element.querySelector('[role="status"]');
    if (status.textContent !== spoken) status.textContent = spoken;
    // Once for each turn: from then on the list is where its reader has scrolled it to.
    if (turn !== this.#turn) this.#showActing();
    this.#turn = turn;
  }

  /** @inheritDoc */
  _onActivate() {
    super._onActivate();
    this.#showActing();
  }

  /**
   * Scrolls the list of the unit that acts, and nothing around it, just so far that its row is in sight below the heading. In a
   * tab that is not open this does nothing.
   */
  #showActing() {
    const row = this.element.querySelector(".ap-unit.active");
    const section = row?.closest("section");
    if (!section) return;
    const { top, bottom } = row.getBoundingClientRect();
    const list = section.getBoundingClientRect();
    const hidden = Math.min(top - list.top - section.firstElementChild.offsetHeight, 0);
    section.scrollTop += hidden || Math.max(bottom - list.bottom, 0);
  }

  /** @inheritDoc */
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    if (this.isPopout) return;
    watch(() => this.render());
    trimSettings();
  }

  /** @inheritDoc */
  _attachFrameListeners() {
    super._attachFrameListeners();
    // With the focus in here after a click, the keys that move a token would do nothing.
    this.element.addEventListener("mousedown", (event) => {
      if (event.target.closest("button, [tabindex]")) event.preventDefault();
    });
    // Only a name that is cut needs a tooltip. Its button has it: Foundry lets the pointer through all that is in one.
    const isCut = (holder) => {
      const text = holder?.querySelector("span");
      const isShort = text?.scrollWidth > text?.clientWidth;
      if (isShort) holder.dataset.tooltipText = text.textContent.trim();
      else delete holder?.dataset.tooltipText;
      return isShort;
    };
    // Foundry looks for one with the `pointerenter` that comes right after this, but not for the keyboard.
    this.element.addEventListener("pointerover", ({ target }) => isCut(target.closest("[data-if-cut]")));
    this.element.addEventListener("focusin", ({ target }) => {
      if (target.matches("[data-if-cut]:focus-visible") && isCut(target)) game.tooltip.activate(target);
      else game.tooltip.deactivate();
    });
    this.element.addEventListener("focusout", () => game.tooltip.deactivate());
  }

  /* -------------------------------------------- */
  /*  Steps                                       */
  /* -------------------------------------------- */

  /** The button stays on, or it would lose the keyboard focus. A dialog takes it and drops it when it is closed. */
  async #ask(button, work) {
    if (this.#isAsking) return;
    this.#isAsking = true;
    const hadFocus = button.ownerDocument.activeElement === button;
    button.ariaBusy = "true";
    try {
      await work();
    } finally {
      this.#isAsking = false;
      button.ariaBusy = null;
      if (hadFocus) this.#focusAgain(button);
    }
  }

  /** The second click of a double click is not meant for what the first one has brought. Only the arrows, in a heading, are pressed fast. */
  static #takeStep({ detail }, target) {
    if (detail > 1 && !target.closest(".ap-band")) return;
    return this.#ask(target, () => this.viewed?.[target.dataset.action]());
  }

  static #takeTurn(_event, target) {
    const combatant = this.#combatantOf(target);
    return this.#ask(target, () => combatant?.parent.constructor.ask("takeTurn", { combatant: combatant.uuid }));
  }

  /* -------------------------------------------- */
  /*  Rows                                        */
  /* -------------------------------------------- */

  /** The combatant that stands for the unit of a row. */
  #combatantOf(element) {
    return this.viewed?.combatants.get(element.closest("[data-combatant-id]")?.dataset.combatantId);
  }

  /** All combatants of the same unit. */
  #allOf(combatant) {
    const unit = unitOfCombatant(combatant);
    return combatant.parent.combatants.filter((one) => unit && unitOfCombatant(one)?.id === unit.id);
  }

  #updateAll(combatant, change) {
    const updates = this.#allOf(combatant).map(({ id }) => ({ _id: id, ...change }));
    return combatant.parent.updateEmbeddedDocuments("Combatant", updates);
  }

  /** A unit is hidden when all its combatants are. @override */
  _onToggleHidden(combatant) {
    return this.#updateAll(combatant, { hidden: !this.#allOf(combatant).every(({ hidden }) => hidden) });
  }

  /** Sets or takes away the mark. Whose wounds are all taken stays knocked out without it. @override */
  async _onToggleDefeatedStatus(combatant) {
    const { actor } = combatant;
    const { DEFEATED } = CONFIG.specialStatusEffects;
    const isMarked = actor.statuses.has(DEFEATED) || this.#allOf(combatant).some(({ defeated }) => defeated);
    await this.#updateAll(combatant, { defeated: !isMarked });
    await actor.toggleStatusEffect(DEFEATED, { overlay: true, active: !isMarked });
  }

  /**
   * Of a unit as Foundry does it, from its name too, which is a button for the keyboard. A goal is found by its token.
   * @override
   */
  _onCombatantMouseDown(event, target) {
    if (event.target.closest("button:not([data-action='activateCombatant'])")) return;
    const row = target.closest("[data-combatant-id]");
    const { token: uuid } = row.dataset;
    if (!uuid) return super._onCombatantMouseDown({ type: event.type, target: row }, row);
    const token = foundry.utils.fromUuidSync(uuid);
    if (event.type !== "dblclick") return token && this._onPanToCombatant({ token, sceneId: token.parent.id });
    if (token?.actor?.testUserPermission(game.user, "OBSERVER")) token.actor.sheet.render({ force: true });
  }

  /** All rows of a unit light up for each of its tokens. @override */
  hoverCombatant(combatant, isHovered) {
    const ids = new Set(this.#allOf(combatant).map(({ id }) => id));
    for (const row of this.element.querySelectorAll(".combatant"))
      if (ids.has(row.dataset.combatantId)) row.classList.toggle("hover", isHovered);
    if (this.popout?.rendered) this.popout.hoverCombatant(combatant, isHovered);
  }

  /** @inheritDoc */
  _getEntryContextOptions() {
    return withoutInitiative(super._getEntryContextOptions()).map((entry) => {
      if (entry.label !== "COMBATANT.ACTIONS.Remove") return entry;
      const onClick = (_event, row) => {
        const combatant = this.#combatantOf(row);
        const ids = combatant ? this.#allOf(combatant).map(({ id }) => id) : [];
        return combatant?.parent.deleteEmbeddedDocuments("Combatant", ids);
      };
      return { ...entry, onClick };
    });
  }

  /** @inheritDoc */
  _getCombatContextOptions() {
    return withoutInitiative(super._getCombatContextOptions());
  }
}
