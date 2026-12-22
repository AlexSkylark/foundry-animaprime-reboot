import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { followName, renameTokens } from "../../src/net/actor-names.mjs";
import { askGM, registerQueries, startAnswering } from "../../src/net/queries.mjs";
import { addActor, addScene, addToken, PLAYER, setUpWorld, text, world } from "./actor-helpers.mjs";

describe("a token's name after its actor was renamed", () => {
  it.each([
    ["Goblin", "Goblin", "Orc", "Orc"],
    ["Angry Goblin (2)", "Goblin", "Orc", "Angry Orc (2)"],
    ["Goblin, son of Goblin", "Goblin", "Orc", "Orc, son of Orc"],
    // The legacy system wrote "undefined" into a name without the actor's (defect T7).
    ["Boss", "Goblin", "Orc", "Boss"],
    ["Hobgoblin", "goblin", "Orc", "Hobgoblin"],
    ["Banana & Ana", "Ana", "Eva", "Banana & Eva"],
    ["Eva & Ana", "Ana", "Eva", "Eva & Eva"],
    ["João (1)", "João", "José", "José (1)"],
    ["Joãozinho", "João", "José", "Joãozinho"],
    ["Mr. X (3)", "Mr. X (3)", "$& $1 \\", "$& $1 \\"],
  ])("%j: from %j to %j gives %j", (name, from, to, expected) => {
    expect(followName(name, from, to)).toBe(expected);
    expect(followName(expected, from, to), "asked twice").toBe(expected);
  });

  it("does not grow when the new name contains the old one and it is asked twice", () => {
    const once = followName("Goblin (2)", "Goblin", "Goblin King");
    expect(once).toBe("Goblin King (2)");
    expect(followName(once, "Goblin", "Goblin King")).toBe(once);
  });
});

describe("renaming the tokens of an actor", () => {
  let one;
  let two;
  beforeEach(async () => {
    setUpWorld();
    registerQueries({ renameTokens });
    await startAnswering();
    [one, two] = [addScene("s1"), addScene("s2")];
  });
  afterEach(() => vi.unstubAllGlobals());

  /** What Foundry does, and then what the watch asks for. */
  async function rename(actor, name) {
    const from = actor.name;
    actor.name = name;
    await askGM("renameTokens", { actor: actor.uuid, from });
  }
  const namesOf = (...tokens) => tokens.map(({ name }) => name);

  it("reaches those of a linked actor on every scene, and its prototype, in one write", async () => {
    const ana = addActor("Ana");
    const tokens = [addToken(one, "Ana", ana), addToken(two, "Ana (hurt)", ana), addToken(two, "Hero", ana)];
    const other = addToken(one, "Ana ", addActor("Other"));
    // Foundry shows such a token while one is dragged, and it is on no scene.
    addToken(two, "Ana (drag)", ana).isPreview = true;
    await rename(ana, "Eva");
    expect(namesOf(...tokens, other)).toEqual(["Eva", "Eva (hurt)", "Hero", "Ana "]);
    expect(ana.prototypeToken.name).toBe("Eva");
    expect(world.requests[0].flatMap(({ updates }) => updates)).toHaveLength(3);
    expect(world.requests).toHaveLength(1);
  });

  it("reaches the copies of an adversity, and the name of its own that Foundry gave each for its sheet", async () => {
    const goblin = addActor("Goblin", { type: "adversity" });
    const add = (name, delta) => addToken(one, name, goblin, { actorLink: false, delta });
    const copies = [add("Goblin"), add("Goblin (2)", { name: "Goblin (2)" }), add("Boss", { name: "Boss" })];
    await rename(goblin, "Orc");
    expect(namesOf(...copies)).toEqual(["Orc", "Orc (2)", "Boss"]);
    expect(copies.map(({ delta }) => delta?.name)).toEqual([undefined, "Orc (2)", "Boss"]);
    expect(world.requests).toHaveLength(1);
  });

  it("of one copy reaches that token alone, with the whole of its name", async () => {
    const goblin = addActor("Goblin", { type: "adversity" });
    const add = (name) => addToken(one, name, goblin, { actorLink: false, delta: { name } });
    const [a, b] = [add("Goblin (1)"), add("Goblin (2)")];
    await rename(a.actor, "Zed");
    expect(namesOf(a, b)).toEqual(["Zed", "Goblin (2)"]);
    expect([goblin.name, goblin.prototypeToken.name]).toEqual(["Goblin", "Goblin"]);
  });

  it("of a copy that was called like its base actor leaves the prototype alone", async () => {
    const goblin = addActor("Goblin", { type: "adversity" });
    const token = addToken(one, "Goblin", goblin, { actorLink: false });
    await rename(token.actor, "Zed");
    expect([token.name, goblin.prototypeToken.name]).toEqual(["Zed", "Goblin"]);
  });

  it("does not put the real name on tokens that hide it", async () => {
    const count = addActor("Count Orlok", { type: "adversity", prototypeToken: { name: "Stranger" } });
    const token = addToken(one, "Stranger", count, { actorLink: false });
    await rename(count, "Count Orlok II");
    expect([token.name, count.prototypeToken.name]).toEqual(["Stranger", "Stranger"]);
    expect(world.requests).toEqual([]);
  });

  it("reaches a duplicate, whose tokens Foundry calls like the original", async () => {
    const copy = addActor("Goblin (Copy)", { type: "adversity", prototypeToken: { name: "Goblin" } });
    const token = addToken(one, "Goblin (2)", copy, { actorLink: false });
    await rename(copy, "Goblin Chief");
    expect([token.name, copy.prototypeToken.name]).toEqual(["Goblin Chief (2)", "Goblin Chief"]);
    await askGM("renameTokens", { actor: copy.uuid, from: "Goblin (Copy)" });
    expect(world.requests).toHaveLength(1);
  });

  it("reaches combatants that were given a name, and those only", async () => {
    const goblin = addActor("Goblin", { type: "adversity" });
    const [a, b, c] = [goblin, goblin, addActor("Goblin's friend")].map((actor, i) =>
      addToken(one, `Goblin (${i})`, actor, { actorLink: false }),
    );
    const fight = { id: "f", combatants: [] };
    const add = (id, token, name) => {
      const document = Object.create(a, { token: { value: token } });
      Object.assign(document, { documentName: "Combatant", uuid: `Combat.f.Combatant.${id}`, id, parent: fight, name });
      Object.assign(document, { _source: document });
      world.documents.set(document.uuid, document);
      fight.combatants.push(document);
      return document;
    };
    const combatants = [add("1", a, "Goblin (0)"), add("2", b, undefined), add("3", c, "Goblin (2)")];
    globalThis.game.combats.contents.push(fight);
    await rename(goblin, "Orc");
    expect(namesOf(...combatants)).toEqual(["Orc (0)", undefined, "Goblin (2)"]);
  });

  it("is refused to a player, and for what is no actor or no name", async () => {
    const ana = addActor("Ana", { owner: PLAYER.id });
    const expectRefusal = async (data, key) =>
      expect(askGM("renameTokens", data)).rejects.toMatchObject({ code: "refused", message: text(key) });
    for (const data of [
      null,
      { actor: "Actor.nobody", from: "x" },
      { actor: ana.uuid },
      { actor: ana.uuid, from: "" },
      { actor: ana.uuid, from: 5 },
    ])
      await expectRefusal(data, "ANIMAPRIME.Query.NotFound");
    world.asker = PLAYER;
    await expectRefusal({ actor: ana.uuid, from: "Ana" }, "ANIMAPRIME.Query.NotOwner");
    expect(world.requests).toEqual([]);
  });
});
