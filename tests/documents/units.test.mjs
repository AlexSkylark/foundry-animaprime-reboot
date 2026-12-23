import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  actingUnitOf,
  sideChanges,
  distinctUnits,
  findActingUnit,
  fightsOf,
  findUnit,
  goalTokensInFight,
  goalsInFight,
  sideOnSheet,
  turnUnits,
  unitById,
  unitOfCard,
  unitOfCombatant,
  unitOfToken,
  uuidOfUnit,
  worldActorOf,
} from "../../src/documents/units.mjs";

// Plain objects with the few properties the module reads, shaped after the source of Foundry 14.371: a linked token's
// actor is the world actor; an unlinked one's has the same id and a uuid of its own. That Foundry really behaves so is
// for section I of work/smoke-checklist.md to show.

/** @type {object[]} */
let scenes;

function addScene(id) {
  const scene = { id, tokens: [], flags: {}, testUserPermission: () => false };
  scenes.push(scene);
  return scene;
}

const addActor = (id, type, disposition = -1, system = type === "goal" ? {} : { turns: 1 }) => ({
  id,
  documentName: "Actor",
  uuid: `Actor.${id}`,
  type,
  system,
  _source: { system },
  isToken: false,
  pack: null,
  prototypeToken: { disposition },
  /** Tokens Foundry still remembers although their scene no longer has them. */
  leftovers: [],
  getDependentTokens({ linked, concreteOnly }) {
    const all = [...scenes.flatMap(({ tokens }) => tokens), ...(concreteOnly ? [] : this.leftovers)];
    return all.filter((t) => t.baseActor === this && (t.actorLink || !linked));
  },
});

function addToken(scene, id, baseActor, { actorLink = false, disposition = -1 } = {}) {
  const token = {
    id,
    documentName: "Token",
    uuid: `Scene.${scene.id}.Token.${id}`,
    parent: scene,
    baseActor,
    actorLink,
    disposition,
  };
  token.actor = actorLink
    ? baseActor
    : {
        ...baseActor,
        uuid: `Scene.${scene.id}.Token.${id}.Actor.${baseActor.id}`,
        isToken: true,
        token,
        getDependentTokens: () => [token],
      };
  scene.tokens.push(token);
  return token;
}
const linked = (disposition) => ({ actorLink: true, disposition });
const stubLookup = (fromUuidSync) => vi.stubGlobal("foundry", { utils: { fromUuidSync } });
const combatantOf = (token, { hidden = false, isDefeated = false } = {}) => ({
  documentName: "Combatant",
  tokenId: token.id,
  token,
  actor: token.actor,
  baseActor: token.baseActor,
  hidden,
  isDefeated,
});

beforeEach(() => {
  scenes = [];
  const Actor = { adversity: { gmOnlyFields: ["turns"] }, ally: { gmOnlyFields: ["turns"] } };
  vi.stubGlobal("game", { system: { documentTypes: { Actor } }, users: [{ id: "player", isGM: false }] });
});
afterEach(() => vi.unstubAllGlobals());

describe("unitOfToken", () => {
  it("tells unlinked copies of one adversity apart, though their actor ids are equal", () => {
    // Legacy defects T1 and T4
    const scene = addScene("s");
    const goblin = addActor("goblin", "adversity");
    const units = ["a", "b", "c"].map((id) => unitOfToken(addToken(scene, id, goblin)));
    expect(new Set(units.map((unit) => unit.actor.id)).size).toBe(1);
    expect(new Set(units.map((unit) => unit.id)).size).toBe(3);
  });

  it("tells copies apart when a duplicated scene repeats their token ids", () => {
    const goblin = addActor("goblin", "adversity");
    const [one, two] = ["s1", "s2"].map((id) => unitOfToken(addToken(addScene(id), "same", goblin)));
    expect(one.id).not.toBe(two.id);
  });

  it("gives all tokens of a linked actor one identity, and keeps which token is meant", () => {
    // Legacy defects T2 and T3
    const hero = addActor("hero", "character", 1);
    const [one, two] = ["s1", "s2"].map((id) => addToken(addScene(id), id, hero, linked(1)));
    expect(unitOfToken(one).id).toBe(unitOfToken(two).id);
    expect([unitOfToken(one).token, unitOfToken(two).token]).toEqual([one, two]);
  });

  it("takes the side from the token, not from the prototype", () => {
    // Legacy defects G1 and G3
    const scene = addScene("s");
    const seen = (type, prototype, options) => {
      const { side, role } = unitOfToken(addToken(scene, "t", addActor("x", type, prototype), options));
      return [side, role];
    };
    expect(seen("vehicle", 1, linked(-1))).toEqual(["hostile", "vehicle"]);
    expect(seen("ally", 1, linked(-1))).toEqual(["hostile", "adversity"]);
    expect(seen("adversity", -1, { disposition: 1 })).toEqual(["friendly", "ally"]);
    expect(seen("character", 1, linked(-1))).toEqual(["friendly", "character"]);
  });

  it("is null without a token or an actor", () => {
    expect(unitOfToken(null)).toBeNull();
    expect(unitOfToken(undefined)).toBeNull();
    expect(unitOfToken({ id: "a", disposition: 1, actor: null, baseActor: null })).toBeNull();
  });

  it("is null for a copy as soon as the actor it was made from is deleted", () => {
    // Foundry keeps `token.actor` of such a copy until the page reloads
    const token = addToken(addScene("s"), "a", addActor("goblin", "adversity"));
    token.baseActor = null;
    expect(unitOfToken(token)).toBeNull();
    expect(unitOfCombatant(combatantOf(token))).toBeNull();
  });
});

describe("findUnit", () => {
  it("finds the unit of a token on any scene, by uuid", () => {
    // Legacy defects T2 and T3. Nothing says which scene is viewed, so nothing can depend on it.
    const goblin = addActor("goblin", "adversity");
    const tokens = ["s1", "s2"].map((id) => addToken(addScene(id), "same", goblin));
    stubLookup((uuid) => tokens.find((token) => token.uuid === uuid) ?? null);
    expect(findUnit(tokens[1].uuid)).toEqual(unitOfToken(tokens[1]));
    expect(findUnit("Scene.s1.Token.deleted")).toBeNull();
  });

  it("is null for anything that is not a token", () => {
    stubLookup(() => ({ ...addActor("goblin", "adversity"), documentName: "Actor" }));
    expect(findUnit("Actor.goblin")).toBeNull();
    // Combatants, items and effects lead to an actor too
    const combatant = combatantOf(addToken(addScene("s"), "a", addActor("goblin", "adversity")));
    stubLookup(() => ({ ...combatant, prototypeToken: { disposition: 1 } }));
    expect(findUnit("Combat.c.Combatant.d")).toBeNull();
    stubLookup(() => {
      throw new Error("cannot be retrieved synchronously");
    });
    expect(findUnit("Compendium.x.y.Scene.s1.Token.a")).toBeNull();
    expect(findUnit({ uuid: "Scene.s1.Token.a" })).toBeNull();
    expect(findUnit(undefined)).toBeNull();
  });
});

describe("unitOfCombatant", () => {
  it("is the unit of its token", () => {
    const token = addToken(addScene("s"), "a", addActor("goblin", "adversity"));
    expect(unitOfCombatant(combatantOf(token))).toEqual(unitOfToken(token));
  });

  it("is null once its token is gone, never the actor the copies were made from", () => {
    // Foundry's client/documents/combatant.mjs: `actor` falls back to the world actor
    const goblin = addActor("goblin", "adversity");
    expect(unitOfCombatant({ tokenId: "gone", token: null, actor: goblin })).toBeNull();
  });

  it("goes by the prototype when it was added without a token", () => {
    const vehicle = addActor("van", "vehicle", 1);
    const unit = unitOfCombatant({ tokenId: null, token: null, actor: vehicle });
    expect(unit).toMatchObject({ id: "Actor.van", token: null, side: "friendly" });
    expect(unitOfCombatant({ tokenId: null, token: null, actor: null })).toBeNull();
  });
});

describe("distinctUnits", () => {
  it("counts two tokens of a linked actor once and unlinked copies separately", () => {
    // Legacy defect T5
    const scene = addScene("s");
    const hero = addActor("hero", "character", 1);
    const goblin = addActor("goblin", "adversity");
    const tokens = [
      addToken(scene, "h1", hero, linked(1)),
      addToken(scene, "g1", goblin),
      addToken(scene, "h2", hero, linked(1)),
      addToken(scene, "g2", goblin),
      null,
    ];
    expect(distinctUnits(tokens.map(unitOfToken)).map((unit) => unit.token.id)).toEqual(["h1", "g1", "g2"]);
  });
});

describe("turnUnits", () => {
  let scene;
  let hero;
  beforeEach(() => {
    scene = addScene("s");
    hero = addActor("hero", "character", 1);
  });

  it("gives the turn order one unit per being, on its side, and no goals", () => {
    const goblin = addActor("goblin", "adversity");
    const friend = addActor("friend", "ally", 1);
    const tokens = [
      addToken(scene, "h1", hero, linked(1)),
      addToken(scene, "h2", hero, linked(1)),
      addToken(scene, "f", friend, linked(1)),
      addToken(scene, "deserter", friend, { disposition: -1 }),
      addToken(scene, "g", goblin),
      addToken(scene, "traitor", goblin, { disposition: 1 }),
      addToken(scene, "goal", addActor("escape", "goal")),
    ];
    const gone = { tokenId: "gone", token: null, actor: goblin, hidden: false, isDefeated: false };
    const able = { hidden: false, defeated: false, turns: 1 };
    hero.system.turns = 2;
    expect(
      turnUnits({ system: { hasBegun: false }, combatants: [...tokens.map((token) => combatantOf(token)), gone] }),
    ).toEqual([
      { id: "Actor.hero", faction: "friendly", isAlly: false, ...able, turns: 2 },
      { id: "Actor.friend", faction: "friendly", isAlly: true, ...able },
      { id: "Scene.s.Token.deserter.Actor.friend", faction: "hostile", isAlly: false, ...able },
      { id: "Scene.s.Token.g.Actor.goblin", faction: "hostile", isAlly: false, ...able },
      { id: "Scene.s.Token.traitor.Actor.goblin", faction: "friendly", isAlly: true, ...able },
    ]);
  });

  it("counts the turns that are stored, not what an effect makes of them", () => {
    hero._source = { system: { turns: 2 } };
    hero.system.turns = 5;
    const combatants = [combatantOf(addToken(scene, "h", hero, linked(1)))];
    expect(turnUnits({ system: { hasBegun: false }, combatants })).toMatchObject([{ turns: 2 }]);
  });

  it.each([
    [[false, false], false],
    [[true, false], false],
    [[false, true], false],
    [[true, true], true],
  ])("hides a being whose combatants are hidden like %j: %s", (states, hidden) => {
    const combatants = states.map((state, i) =>
      combatantOf(addToken(scene, `h${i}`, hero, linked(1)), { hidden: state }),
    );
    expect(turnUnits({ system: { hasBegun: false }, combatants })).toMatchObject([{ hidden }]);
  });

  it.each([
    [[false, false], false],
    [[true, false], true],
    [[false, true], true],
    [[true, true], true],
  ])("counts a being whose combatants are marked defeated like %j as defeated: %s", (states, defeated) => {
    const combatants = states.map((state, i) =>
      combatantOf(addToken(scene, `h${i}`, hero, linked(1)), { isDefeated: state }),
    );
    expect(turnUnits({ system: { hasBegun: false }, combatants })).toMatchObject([{ defeated }]);
  });
});

describe("who takes part in a running fight", () => {
  it("is who a GM has let in, by being and not by combatant", () => {
    const [hero, pal] = ["hero", "pal"].map((id) => addActor(id, "character", 1));
    const scene = addScene("s");
    const combatants = [hero, pal].map((actor) => combatantOf(addToken(scene, actor.id, actor, linked(1))));
    // The player has made one token more a being of its own.
    combatants.push(combatantOf(addToken(scene, "copy", hero, { disposition: 1 })));
    const fight = { system: { hasBegun: true, members: ["Actor.hero"] }, combatants };
    expect(turnUnits(fight).map(({ id }) => id)).toEqual(["Actor.hero"]);
    Object.assign(globalThis.game, { combats: { contents: [fight] } });
    const isIn = (combatant) => fightsOf(unitOfCombatant(combatant)).length;
    expect(combatants.map(isIn)).toEqual([1, 0, 0]);
    fight.combatants = [];
    expect(isIn(combatants[0])).toBe(1);
    fight.system.hasBegun = false;
    expect(isIn(combatants[0])).toBe(0);
  });
});

describe("unitById", () => {
  it("finds a being by its id, with one of its tokens, and nobody when it is gone", () => {
    const hero = addActor("hero", "character", 1);
    const goblin = addActor("goblin", "adversity");
    const scene = addScene("s");
    const copy = addToken(scene, "g", goblin);
    const actors = Object.fromEntries([hero, copy.actor].map((actor) => [actor.uuid, actor]));
    vi.stubGlobal("foundry", { utils: { fromUuidSync: (uuid) => actors[uuid] ?? null } });
    expect(unitById(hero.uuid)).toMatchObject({ id: hero.uuid, token: null });
    const token = addToken(scene, "h", hero, linked(1));
    expect(unitById(hero.uuid).token).toBe(token);
    expect(unitById(copy.actor.uuid)).toMatchObject({ id: copy.actor.uuid, token: copy });
    copy.baseActor = null;
    expect([unitById(copy.actor.uuid), unitById("Actor.gone")]).toEqual([null, null]);
  });
});

describe("goalsInFight", () => {
  it("finds each goal once, on the scenes of the combatants only", () => {
    // Legacy defect G5: once per token, on the active scene, stopping at a token without actor
    const [one, two, elsewhere] = ["s1", "s2", "s3"].map(addScene);
    const hero = addActor("hero", "character", 1);
    const shared = addActor("escape", "goal");
    const copied = addActor("ritual", "goal");
    const fighters = [one, two].map((scene) => addToken(scene, "h", hero, linked(1)));
    one.tokens.push({ id: "broken", parent: one, baseActor: null, actor: null, disposition: 0 });
    addToken(one, "e1", shared, linked(1));
    addToken(two, "e2", shared, linked(1));
    addToken(one, "r1", copied);
    addToken(one, "r2", copied);
    addToken(elsewhere, "r3", copied);
    const withoutToken = { tokenId: null, token: null, actor: hero };
    const goals = goalsInFight({ combatants: [withoutToken, ...fighters.map((token) => combatantOf(token))] });
    expect(goals.map((goal) => goal.token.id)).toEqual(["e1", "r1", "r2"]);
  });

  it("does not build the actors of other unlinked tokens", () => {
    const scene = addScene("s");
    const fighter = addToken(scene, "h", addActor("hero", "character", 1), linked(1));
    scene.tokens.push({
      baseActor: addActor("goblin", "adversity"),
      get actor() {
        throw new Error("built");
      },
    });
    expect(goalsInFight({ combatants: [combatantOf(fighter)] })).toEqual([]);
  });
});

describe("goalTokensInFight", () => {
  it("gives each goal with all its tokens on the scenes of the fight, copies apart", () => {
    const [one, two, elsewhere] = ["s1", "s2", "s3"].map(addScene);
    const hero = addActor("hero", "character", 1);
    const shared = addActor("escape", "goal");
    const copied = addActor("ritual", "goal");
    const fighters = [one, two].map((scene) => addToken(scene, "h", hero, linked(1)));
    addToken(one, "gone", copied).actor = null;
    addToken(one, "e1", shared, linked(1));
    addToken(one, "r1", copied);
    addToken(one, "r2", copied);
    addToken(two, "e2", shared, linked(1));
    addToken(elsewhere, "e3", shared, linked(1));
    const goals = goalTokensInFight({ combatants: fighters.map((token) => combatantOf(token)) });
    expect(goals.map((units) => units.map(({ token }) => token.id))).toEqual([["e1", "e2"], ["r1"], ["r2"]]);
    for (const units of goals) expect(new Set(units.map(({ id }) => id)).size).toBe(1);
    expect(goalTokensInFight({ combatants: [] })).toEqual([]);
  });
});

describe("sideOnSheet", () => {
  it("shows the side of the tokens, or of the prototype when there are none", () => {
    // Legacy defect G2: a goal's sheet opened from the sidebar has no token
    const goal = addActor("ritual", "goal", 1);
    expect(sideOnSheet(goal)).toBe("friendly");
    addToken(addScene("s"), "a", goal, linked(-1));
    expect(sideOnSheet(goal)).toBe("hostile");
  });

  it("is null while linked tokens disagree", () => {
    const vehicle = addActor("van", "vehicle", 1);
    const scene = addScene("s");
    addToken(scene, "a", vehicle, linked(1));
    addToken(scene, "b", vehicle, linked(-1));
    expect(sideOnSheet(vehicle)).toBeNull();
  });

  it("does not mix a copy with the actor it was made from", () => {
    const goblin = addActor("goblin", "adversity");
    const copy = addToken(addScene("s"), "a", goblin, { disposition: 1 });
    expect([sideOnSheet(copy.actor), sideOnSheet(goblin)]).toEqual(["friendly", "hostile"]);
  });
});

describe("sideChanges", () => {
  it.each([
    ["adversity", "friendly", 1],
    ["ally", "hostile", -1],
    ["vehicle", "friendly", 1],
    ["goal", "hostile", -1],
  ])("moves a linked %s with its prototype and every linked token: %s", (type, side, disposition) => {
    // Legacy defects G1 and G2
    const actor = addActor("x", type);
    const [one, two] = ["s1", "s2"].map(addScene);
    const a = addToken(one, "a", actor, linked(0));
    const b = addToken(one, "b", actor, linked(0));
    const c = addToken(two, "c", actor, linked(0));
    addToken(two, "copy", actor);
    actor.leftovers.push({ ...a, id: "deleted" });
    const changes = sideChanges(actor, side);
    expect(changes.map(({ update }) => update)).toEqual([
      { "prototypeToken.disposition": disposition },
      ...Array(3).fill({ disposition }),
    ]);
    expect(changes.map(({ document }) => document.uuid)).toEqual([actor, a, b, c].map(({ uuid }) => uuid));
  });

  it("moves one unlinked copy alone", () => {
    const goblin = addActor("goblin", "adversity");
    const scene = addScene("s");
    const traitor = addToken(scene, "a", goblin);
    addToken(scene, "b", goblin);
    const changes = sideChanges(traitor.actor, "friendly");
    expect(changes).toHaveLength(1);
    expect(changes[0].document).toBe(traitor);
    expect(changes[0].update).toEqual({ disposition: 1 });
  });

  it("refuses a hostile character, what is not a side, and a compendium's actor", () => {
    expect(() => sideChanges(addActor("hero", "character", 1), "hostile")).toThrow("cannot be hostile");
    expect(() => sideChanges(addActor("goblin", "adversity"), 1)).toThrow("Not a side");
    // The world may hold another actor with the same id.
    const shelved = { ...addActor("goblin", "adversity"), pack: "world.shelf" };
    expect(() => sideChanges(shelved, "friendly")).toThrow("compendium");
  });
});

describe("the unit that acts", () => {
  const lookup = (...documents) => stubLookup((uuid) => documents.find((one) => one.uuid === uuid) ?? null);
  const asActor = (actor, actorLink) => {
    Object.assign(actor, { documentName: "Actor" });
    actor.prototypeToken.actorLink = actorLink;
    return actor;
  };

  it("is found by its token, or by its actor when it acts without one", () => {
    const hero = asActor(addActor("hero", "character", 1), true);
    const token = addToken(addScene("s"), "a", hero, linked(1));
    lookup(hero, token);
    expect(findActingUnit(token.uuid)).toMatchObject({ id: hero.uuid, token });
    expect(findActingUnit(hero.uuid)).toMatchObject({ id: hero.uuid, token: null, side: "friendly" });
    for (const uuid of [token.uuid, hero.uuid]) expect(uuidOfUnit(findActingUnit(uuid))).toBe(uuid);
  });

  it("stays the same being for a card when the token of a linked actor goes, not when a copy does", () => {
    const [hero, goblin] = [addActor("hero", "character", 1), addActor("goblin", "adversity")];
    asActor(hero, true);
    // The link is the token's own: that new tokens would be copies does not matter.
    asActor(goblin, false);
    const scene = addScene("s");
    const [a, b] = ["a", "b"].map((id) => addToken(scene, id, hero, linked(1)));
    const boss = addToken(scene, "boss", goblin, linked(-1));
    const copy = addToken(scene, "copy", goblin);
    const cardOf = (token) => ({ unit: token.uuid, actor: worldActorOf(unitOfToken(token)) });
    expect([a, boss, copy].map((token) => cardOf(token).actor)).toEqual([hero.uuid, goblin.uuid, null]);
    expect(worldActorOf({ token: null, actor: hero })).toBeNull();

    lookup(hero, goblin, a, b, boss, copy);
    expect(unitOfCard(cardOf(b))).toMatchObject({ id: hero.uuid, token: b });
    const cards = [a, boss, copy].map(cardOf);
    scene.tokens = [b];
    lookup(hero, goblin, b);
    const [ofHero, ofBoss, ofCopy] = cards.map(unitOfCard);
    expect(ofHero).toMatchObject({ id: hero.uuid, token: b });
    expect(ofBoss).toMatchObject({ id: goblin.uuid, token: null });
    expect(ofCopy).toBeNull();
    lookup();
    expect(cards.map(unitOfCard)).toEqual([null, null, null]);
    // Foundry is not asked for what a card does not name.
    stubLookup((uuid) => {
      if (!uuid) throw new Error("Not a uuid");
      return null;
    });
    expect(unitOfCard(cards[2])).toBeNull();
  });

  it("is never an actor whose tokens are copies, but a character may roll without any", () => {
    const [goblin, hero] = [addActor("goblin", "adversity"), addActor("hero", "character", 1)];
    for (const actor of [goblin, hero]) asActor(actor, false);
    lookup(goblin, hero);
    expect(findActingUnit(goblin.uuid)).toBeNull();
    expect(findActingUnit(hero.uuid)).not.toBeNull();
  });

  it("is not a copy's actor, one in a compendium, or anything else", () => {
    const goblin = asActor(addActor("goblin", "adversity"), true);
    const copy = addToken(addScene("s"), "a", goblin).actor;
    const shelved = { ...goblin, uuid: "Compendium.x.y.Actor.goblin", pack: "x.y" };
    lookup(copy, shelved, { uuid: "Item.a", documentName: "Item", prototypeToken: { actorLink: true } });
    for (const uuid of [copy.uuid, shelved.uuid, "Item.a", "Actor.nobody", "", null, 5]) {
      expect(findActingUnit(uuid)).toBeNull();
    }
    vi.stubGlobal("foundry", {
      utils: {
        fromUuidSync() {
          throw new Error("Not a uuid");
        },
      },
    });
    expect(findActingUnit("Compendium.a")).toBeNull();
  });

  it("from a sheet is the copy itself, else the token in a fight, else any token, else the actor", () => {
    const combats = { contents: [] };
    vi.stubGlobal("game", { combats });
    const hero = asActor(addActor("hero", "character", 1), true);
    lookup(hero);
    expect(actingUnitOf(hero)).toMatchObject({ id: hero.uuid, token: null });
    const [one, two] = ["a", "b"].map((id) => addToken(addScene(id), id, hero, linked(1)));
    expect(actingUnitOf(hero).token).toBe(one);
    combats.contents.push({ combatants: [{ token: null }, combatantOf(two)] });
    expect(actingUnitOf(hero).token).toBe(two);
    const copy = addToken(addScene("c"), "c", addActor("goblin", "adversity"));
    copy.actor.token = copy;
    expect(actingUnitOf(copy.actor).token).toBe(copy);
  });
});
