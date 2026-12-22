import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const eslint = new ESLint();

/** The complaints of `no-restricted-syntax` about an expression in system code. */
async function complaints(code, filePath = "src/apps/example.mjs") {
  const [{ messages }] = await eslint.lintText(`export default (${code});\n`, { filePath });
  expect(messages.filter((message) => message.fatal)).toEqual([]);
  return messages.filter(({ ruleId }) => ruleId === "no-restricted-syntax");
}

describe("lint rules against mistaking tokens, actors and sides (WP-025)", () => {
  it.each([
    ["T1", "(a, b) => a.actor.id === b.uuid"],
    ["T1", "(combatant, id) => combatant.actor?.id === id"],
    ["T1", "(actor, unit) => unit.id === actor._id"],
    ["T1", "(combat, actor) => combat.getCombatantsByActor(actor)"],
    ["T2", "(actor) => actor.getActiveTokens()[0]"],
    ["T3", "(id) => game.scenes.viewed.tokens.get(id)"],
    ["T3", "(id) => game.scenes.active?.tokens.get(id)"],
    ["T3", "(id) => canvas.scene.tokens.get(id)"],
    ["T3", "(id) => canvas.tokens.get(id)"],
    ["T3", "(id) => game.canvas.scene.tokens.get(id)"],
    ["T3", "() => game.combats.active"],
    ["T3", "() => game.combat?.combatants"],
    ["T3", "() => ui.combat.viewed"],
    ["T3", "() => { const { viewed } = game.scenes; return viewed; }"],
    ["T3", "() => { const { combat } = game; return combat; }"],
    ["T1", "(item, id) => item.owner.id === id"],
    ["T1", "(token, id) => token.baseActor.id === id"],
    ["T1", "(combat, id) => combat.getCombatantByToken(id)"],
    ["T1", "({ actorId }, id) => actorId === id"],
    ["T4", "(combatant, id) => combatant.tokenId === id"],
    ["T7", "(token, id) => token.actorId === id"],
    ["T7", "(who) => game.actors.getName(who)"],
    ["G1", "(actor, value) => actor.update({ 'prototypeToken.disposition': value })"],
    ["G1", "(actor, disposition) => actor.update({ prototypeToken: { disposition } })"],
    ["G2", "(token, disposition) => token.update({ disposition })"],
    ["G2", "(scene, id) => scene.updateEmbeddedDocuments('Token', [{ _id: id, disposition: 1 }])"],
    ["G2", "(document) => [{ document, update: { disposition: 1 } }]"],
    ["G3", "(actor) => actor.prototypeToken.disposition"],
    ["G4", "({ disposition }, goal) => disposition === goal.side"],
  ])("%s: refuses %s", async (_defect, code) => {
    expect(await complaints(code)).not.toEqual([]);
  });

  it.each([
    ["(unit) => ({ _id: unit.actor.id, 'system.threatDice': 3 })"],
    ["(changed) => 'disposition' in changed || changed.disposition === undefined"],
    ["(data, side, dispositionOf) => ({ ...data, prototypeToken: { disposition: dispositionOf(side) } })"],
    ["(combat) => [...combat.combatants].filter((c) => c.hidden)"],
    ["(tracker) => tracker.viewed"],
  ])("does not get in the way of %s", async (code) => {
    expect(await complaints(code)).toEqual([]);
  });

  it("lifts only these rules in the module that answers the questions", async () => {
    const units = "src/documents/units.mjs";
    expect(await complaints("(token) => token.disposition", units)).toEqual([]);
    expect(await complaints("new Function('return 1')", units)).not.toEqual([]);
    expect(await complaints("(go) => setTimeout(go, 50)", units)).not.toEqual([]);
  });

  it("allows the ways that are safe", async () => {
    const safe =
      "(unit, other, effect) => [unit.id === other.id, unit.token.uuid, unit.actor.uuid, unit.side, effect.id]";
    expect(await complaints(safe)).toEqual([]);
  });
});
