/**
 * Anima Prime: REBOOT — system entry point.
 * Wires the layers together; holds no game logic of its own.
 */
import { cardRenderers } from "./apps/chat-cards.mjs";
import { connectHotbar } from "./apps/hotbar.mjs";
import { request } from "./apps/request.mjs";
import { connectTracker } from "./apps/tracker.mjs";
import { loadWindow, openWindow, sheetOnDemand } from "./apps/windows.mjs";
import { ACTION_TYPES, SYSTEM_ID } from "./config/constants.mjs";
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

/** src/gm.mjs, which has the same place next to this file in the build. */
async function loadGmQueries(attempt) {
  const file = new URL(attempt ? `./gm.mjs?attempt=${attempt}` : "./gm.mjs", import.meta.url);
  const { gmQueries, watchActors, watchTurns } = await import(file.href);
  watchActors();
  watchTurns();
  return gmQueries();
}
const onGM = onDemand(
  [
    ...["useAction", "checkSkill", "rollLuck", "rerollCard", "commitCard"],
    ...["startFight", "takeTurn", "endTurn", "cancelTurn", "nextRound", "endFight", "settleFight"],
    ...["settleActor", "restoreBasics", "renameTokens"],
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

Hooks.once("init", () => {
  // Public surface for macros, modules and the browser console.
  game[SYSTEM_ID] = {
    ...Object.fromEntries(["useItem", "checkSkill", "rollLuck", "finishCard"].map(playing)),
    gallery: async () => {
      const module = await openWindow("gallery");
      return module && new module.Gallery().render({ force: true });
    },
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
  connectTracker();
  connectHotbar();

  registerStatusEffects();
  registerQueries({ changeSide, ...onGM.handlers });
  watchConnection();

  const { Actors, Items } = foundry.documents.collections;
  const CharacterSheet = sheetOnDemand("CharacterSheet", "character-sheet", "unit-sheet");
  const ActorSheet = sheetOnDemand("PlaceholderActorSheet", "placeholder-sheet");
  const label = "ANIMAPRIME.Sheet.Placeholder";
  Actors.registerSheet(SYSTEM_ID, CharacterSheet, {
    types: ["character"],
    makeDefault: true,
    label: "ANIMAPRIME.Sheet.Character",
    // Our windows look the same in both themes of Foundry, so there is none to choose.
    themes: null,
  });
  Actors.registerSheet(SYSTEM_ID, ActorSheet, {
    types: ["adversity", "ally", "vehicle", "goal"],
    makeDefault: true,
    label,
  });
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
  // Everybody will open one. A failure is told when somebody does.
  loadWindow("character-sheet", "unit-sheet").catch(() => {});
});
