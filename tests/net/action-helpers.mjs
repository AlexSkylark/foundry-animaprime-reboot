/** Beings and cards as src/net/beings.mjs describes them. */
import { roleOf } from "../../src/rules/sides.mjs";

const POOLS = {
  strikeDice: 5,
  chargeDice: 4,
  threatDice: 0,
  edgeDice: 0,
  guardDice: 0,
  counter: 0,
  wounds: 0,
  reroll: 0,
};

export function unit(id, { pools, ...rest } = {}) {
  const type = rest.type ?? "character";
  const side = rest.side ?? (type === "character" || type === "ally" ? "friendly" : "hostile");
  return {
    ...{ id, unit: `Token.${id}`, name: id, type, role: roleOf(type, side), side },
    ...{ conditions: {}, maxWounds: 3, defense: 5, powerScale: 0, resistances: [] },
    ...rest,
    pools: { ...POOLS, ...(type === "character" && { actionDice: 2 }), ...pools },
  };
}

export const goal = (id, { pools, ...rest } = {}) => ({
  ...{ id, unit: `Token.${id}`, name: id, type: "goal", role: "goal", side: "friendly" },
  ...{ conditions: {}, resistances: [], difficulty: 6, repeatable: false, ...rest },
  pools: { progressDice: 0, completed: false, completions: 0, ...pools },
});

const card = (type, rest) => ({ uuid: `Item.${type}`, name: `The ${type}`, img: "card.webp", type, cost: 0, ...rest });

export const strikeCard = (rest) =>
  card("strike", { roll: { dice: 2, modifier: 0 }, strikeDiceLimit: 3, maxTargets: 1, damage: "physical", ...rest });
export const achievementCard = (rest) =>
  card("achievement", { roll: { dice: 2, modifier: 0 }, strikeDiceLimit: 4, ...rest });
export const maneuverCard = (rest) =>
  card("maneuver", {
    ...{ roll: { dice: 3, modifier: 0 }, gain: { 1: 0, 2: 0, 3: 1, 4: 1, 5: 1, 6: 2 }, isBasicManeuver: true },
    ...rest,
  });
export const otherCard = (type, rest) => card(type, rest);
