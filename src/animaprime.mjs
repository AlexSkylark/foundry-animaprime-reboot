/**
 * Anima Prime: REBOOT — system entry point.
 * Wires the layers together; holds no game logic of its own.
 */
import { cardRenderers, connectCards } from "./apps/chat-cards.mjs";
import { connectHotbar } from "./apps/hotbar.mjs";
import { request } from "./apps/request.mjs";
import { connectTokens } from "./apps/boosted.mjs";
import { connectTracker } from "./apps/tracker.mjs";
import { loadWindow, openWindow, sheetOnDemand } from "./apps/windows.mjs";
import { ACTION_TYPES, ACTOR_TYPES, RETIRED_ACTOR_TYPES, SYSTEM_ID } from "./config/constants.mjs";
import { registerStatusEffects } from "./config/status-effects.mjs";
import { actorModels, trackableAttributes } from "./data/actor-models.mjs";
import { chatModels } from "./data/chat-models.mjs";
import { combatModels } from "./data/combat-models.mjs";
import { itemModels } from "./data/item-models.mjs";
import { AnimaPrimeActiveEffect } from "./documents/active-effect.mjs";
import { AnimaPrimeActor } from "./documents/actor.mjs";
import { AnimaPrimeChatMessage, placeCards } from "./documents/chat-message.mjs";
import { AnimaPrimeCombat } from "./documents/combat.mjs";
import { AnimaPrimeCombatant } from "./documents/combatant.mjs";
import { AnimaPrimeItem } from "./documents/item.mjs";
import { explainReload, watchConnection } from "./net/connection.mjs";
import { onDemand } from "./net/on-demand.mjs";
import { registerQueries, startAnswering } from "./net/queries.mjs";

/** src/gm.mjs, which has the same place next to this file in the build. */
async function loadGmQueries(attempt) {
  const file = new URL(attempt ? `./gm.mjs?attempt=${attempt}` : "./gm.mjs", import.meta.url);
  const { gmQueries, watchActors, watchTurns } = await import(file.href);
  watchActors(openWindow);
  watchTurns();
  return gmQueries();
}
const onGM = onDemand(
  [
    ...["useAction", "rerollCard", "commitCard"],
    ...[
      "startFight",
      "takeTurn",
      "endTurn",
      "cancelTurn",
      "goBack",
      "goForward",
      "nextRound",
      "endFight",
      "settleFight",
      "retractBoost",
      "changeCard",
    ],
    ...["checkSkill", "rollLuck", "rollFree", "changeSide", "settleActor", "restoreBasics", "renameTokens"],
  ],
  loadGmQueries,
);

/**
 * Playing a card, loaded when somebody does: see playing.mjs. When it cannot be loaded, the user is told and nothing is
 * spent; a card that is paid already goes on waiting in the chat.
 */
const playing = (name) => [
  name,
  async (...card) => (await openWindow("playing", "options-dialog"))?.[name](...card) ?? null,
];

/** For somebody without a sheet: the GM names who rolls, how many dice and how hard it is. */
const rollFree = async () => (await openWindow("free-roll", "options-dialog"))?.rollFree() ?? null;

/** The colour our windows are made of, unless a user chooses another: the middle of the band on top of a sheet. */
const USUAL = "#173e4b";
let isPainted = false;
async function paint(color) {
  const { css } = foundry.utils.Color.from(color);
  if (css === USUAL && !isPainted) return;
  isPainted = true;
  (await loadWindow("theme", "options-dialog")).paint(css, USUAL);
}

/** Code and styles of the windows of actors. */
const UNIT_SHEETS = ["unit-sheets", "unit-sheet"];
const SMALL_SHEETS = ["small-sheets", "small-sheet"];

Hooks.once("init", () => {
  // Public surface for macros, modules and the browser console.
  game[SYSTEM_ID] = {
    ...Object.fromEntries(
      ["useItem", "checkSkill", "rollLuck", "finishCard", "rerollCard", "commitCard", "retractBoost"].map(playing),
    ),
    rollFree,
    gallery: async () => {
      const module = await openWindow("gallery");
      return module && new module.Gallery().render({ force: true });
    },
  };

  CONFIG.ActiveEffect.documentClass = AnimaPrimeActiveEffect;
  CONFIG.Actor.documentClass = AnimaPrimeActor;
  CONFIG.Item.documentClass = AnimaPrimeItem;
  CONFIG.ChatMessage.documentClass = AnimaPrimeChatMessage;
  CONFIG.Combat.documentClass = AnimaPrimeCombat;
  CONFIG.Combatant.documentClass = AnimaPrimeCombatant;
  Object.assign(CONFIG.Actor.dataModels, actorModels);
  Object.assign(CONFIG.Item.dataModels, itemModels);
  Object.assign(CONFIG.ChatMessage.dataModels, chatModels);
  Object.assign(CONFIG.Combat.dataModels, combatModels);
  // With "update", an effect that expired once stays on the actor and cannot be applied again.
  CONFIG.ActiveEffect.expiryAction = "delete";
  CONFIG.Actor.trackableAttributes = trackableAttributes;

  AnimaPrimeChatMessage.cardRenderers = cardRenderers;
  placeCards();
  connectCards();
  AnimaPrimeCombat.ask = request;
  connectTracker();
  connectTokens();
  connectHotbar();
  // Foundry has made the user by the time it asks for the tools beside the scene.
  Hooks.on("getSceneControlButtons", ({ tokens }) => {
    if (!tokens || !game.user.isGM) return;
    const name = "animaprimeRoll";
    const look = { title: "ANIMAPRIME.FreeRoll.Title", icon: "fa-solid fa-dice-d6" };
    tokens.tools[name] = { name, order: Object.keys(tokens.tools).length, ...look, button: true, onChange: rollFree };
  });

  game.settings.register(SYSTEM_ID, "color", {
    ...{ name: "ANIMAPRIME.Theme.Name", hint: "ANIMAPRIME.Theme.Hint", scope: "user", config: true, onChange: paint },
    type: new foundry.data.fields.ColorField({ nullable: false, initial: USUAL }),
  });

  registerStatusEffects();
  registerQueries(onGM.handlers);
  watchConnection();

  const { Actors, Items } = foundry.documents.collections;
  for (const type of ACTOR_TYPES) {
    const name = `${type[0].toUpperCase()}${type.slice(1)}Sheet`;
    const Sheet = sheetOnDemand(name, ...(type === "goal" ? SMALL_SHEETS : UNIT_SHEETS));
    // Our windows look the same in both themes of Foundry, so there is none to choose.
    const types = type === "npc" ? [type, ...RETIRED_ACTOR_TYPES] : [type];
    const options = { types, makeDefault: true, label: `ANIMAPRIME.Sheet.Of.${type}`, themes: null };
    Actors.registerSheet(SYSTEM_ID, Sheet, options);
  }
  for (const [id, types] of Object.entries({ CardSheet: [...ACTION_TYPES], TraitSheet: ["skill", "resistance"] }))
    Items.registerSheet(SYSTEM_ID, sheetOnDemand(id, "item-sheet", "office"), {
      types,
      makeDefault: true,
      label: `ANIMAPRIME.Sheet.${id}`,
      themes: null,
    });
});

Hooks.once("ready", () => {
  explainReload();
  startAnswering();
  if (game.user.isGM) onGM.preload();
  paint(game.settings.get(SYSTEM_ID, "color")).catch(() => {});
  // Everybody will open one. A failure is told when somebody does.
  loadWindow(...UNIT_SHEETS).catch(() => {});
});
