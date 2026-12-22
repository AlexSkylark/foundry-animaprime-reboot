/**
 * Anima Prime: REBOOT — system entry point.
 * Wires the layers together; holds no game logic of its own.
 */
import { cardRenderers } from "./apps/chat-cards.mjs";
import { chooseOptions } from "./apps/options-dialog.mjs";
import { PlaceholderActorSheet, PlaceholderItemSheet } from "./apps/placeholder-sheet.mjs";
import { createPlay, request } from "./apps/play.mjs";
import { addTurnControls } from "./apps/turn-controls.mjs";
import { SYSTEM_ID } from "./config/constants.mjs";
import { registerStatusEffects } from "./config/status-effects.mjs";
import { actorModels, trackableAttributes } from "./data/actor-models.mjs";
import { chatModels } from "./data/chat-models.mjs";
import { combatModels } from "./data/combat-models.mjs";
import { itemModels } from "./data/item-models.mjs";
import { AnimaPrimeActor } from "./documents/actor.mjs";
import { AnimaPrimeChatMessage, placeCards } from "./documents/chat-message.mjs";
import { AnimaPrimeCombat } from "./documents/combat.mjs";
import { AnimaPrimeCombatant } from "./documents/combatant.mjs";
import { AnimaPrimeItem } from "./documents/item.mjs";
import { explainReload, watchConnection } from "./net/connection.mjs";
import { onDemand } from "./net/on-demand.mjs";
import { registerQueries, startAnswering } from "./net/queries.mjs";
import { changeSide } from "./net/sides.mjs";
import { watchTurns } from "./net/turn-watch.mjs";

/** src/gm.mjs, which has the same place next to this file in the build. */
async function loadGmQueries(attempt) {
  const file = new URL(attempt ? `./gm.mjs?attempt=${attempt}` : "./gm.mjs", import.meta.url);
  const { gmQueries, rules } = await import(file.href);
  game[SYSTEM_ID].rules = rules;
  return gmQueries();
}
const onGM = onDemand(
  [
    ...["useAction", "checkSkill", "rollLuck", "rerollCard", "commitCard"],
    ...["startFight", "takeTurn", "endTurn", "cancelTurn", "nextRound", "endFight", "settleFight"],
  ],
  loadGmQueries,
);

Hooks.once("init", () => {
  // Public surface for macros, modules and the browser console. A GM's page also gets `rules`, once gm.mjs is loaded.
  game[SYSTEM_ID] = {
    ...createPlay(chooseOptions),
    gallery: async () => new (await import("./apps/gallery.mjs")).Gallery().render({ force: true }),
  };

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
  AnimaPrimeCombat.ask = request;
  addTurnControls(request);

  registerStatusEffects();
  registerQueries({ changeSide, ...onGM.handlers });
  watchConnection();

  const { Actors, Items } = foundry.documents.collections;
  Actors.registerSheet(SYSTEM_ID, PlaceholderActorSheet, {
    makeDefault: true,
    label: "ANIMAPRIME.Sheet.Placeholder",
  });
  Items.registerSheet(SYSTEM_ID, PlaceholderItemSheet, {
    makeDefault: true,
    label: "ANIMAPRIME.Sheet.Placeholder",
  });
});

Hooks.once("ready", () => {
  explainReload();
  startAnswering();
  if (game.user.isGM) onGM.preload();
  watchTurns();
});
