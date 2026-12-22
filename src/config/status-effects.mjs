import { CONDITIONS } from "../rules/conditions.mjs";
import { assetPath } from "./constants.mjs";

/**
 * Replaces Foundry's default status effects with the Anima Prime conditions.
 *
 * Since Version 14 CONFIG.statusEffects is a record keyed by status id.
 * Mechanical consequences of a condition are NOT encoded as Active Effect
 * changes here: they live in src/rules and are applied by the action workflow,
 * keyed on `actor.statuses`. See docs/adr/0006-conditions.md.
 */
export function registerStatusEffects() {
  const core = CONFIG.statusEffects;
  const pick = (id) => (Array.isArray(core) ? core.find((e) => e.id === id) : core?.[id]);

  const effects = {};
  for (const id of ["dead", "unconscious"]) {
    const existing = pick(id);
    if (existing) effects[id] = existing;
  }
  for (const condition of CONDITIONS) {
    effects[condition.id] = {
      id: condition.id,
      name: `ANIMAPRIME.Condition.${condition.id}`,
      img: assetPath(`icons/${condition.icon}`),
    };
  }
  CONFIG.statusEffects = effects;
}
