/**
 * Anima Prime: REBOOT — system entry point.
 * Wires the layers together; holds no game logic of its own.
 */
import { PlaceholderActorSheet, PlaceholderItemSheet } from "./apps/placeholder-sheet.mjs";
import { SYSTEM_ID } from "./config/constants.mjs";
import { registerStatusEffects } from "./config/status-effects.mjs";
import { actorModels, trackableAttributes } from "./data/actor-models.mjs";
import { itemModels } from "./data/item-models.mjs";
import { AnimaPrimeActor } from "./documents/actor.mjs";
import { AnimaPrimeItem } from "./documents/item.mjs";
import { explainReload, watchConnection } from "./net/connection.mjs";
import { registerQueries, startAnswering } from "./net/queries.mjs";
import { changeSide } from "./net/sides.mjs";
import * as rules from "./rules/index.mjs";

Hooks.once("init", () => {
  // Public surface for macros, modules and the browser console.
  game[SYSTEM_ID] = { rules };

  CONFIG.Actor.documentClass = AnimaPrimeActor;
  CONFIG.Item.documentClass = AnimaPrimeItem;
  Object.assign(CONFIG.Actor.dataModels, actorModels);
  Object.assign(CONFIG.Item.dataModels, itemModels);
  CONFIG.Actor.trackableAttributes = trackableAttributes;

  registerStatusEffects();
  registerQueries({ changeSide });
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
});
