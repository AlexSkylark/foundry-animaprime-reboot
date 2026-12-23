import { describe, expect, it } from "vitest";
import { updateRoster } from "../../src/rules/roster.mjs";

const at = (token, id = token, more = {}) => ({
  ...{ id, token, copyOf: null, copy: token && `${token}.${id}`, isElsewhere: false },
  ...more,
});
const copy = (token, of) => at(token, `${token}.${of}`, { copyOf: of, copy: null });
const EMPTY = { members: [], tokens: [], entered: [] };
/** A fight that began with these. */
const begun = (...present) =>
  updateRoster(
    EMPTY,
    present,
    present.map(({ id }) => id),
  );

describe("who takes part", () => {
  it("is everybody at the start, a being with its copy too", () => {
    const { members, tokens } = begun(at("h1", "hero"), at("h2", "hero"), copy("h3", "hero"), at(null, "mate"));
    expect(members).toEqual(["hero", "h3.hero", "mate"]);
    expect(tokens).toEqual([
      { token: "h1", unit: "hero" },
      { token: "h2", unit: "hero" },
      { token: "h3", unit: "h3.hero" },
    ]);
  });

  it("is who comes later, whoever added them, once", () => {
    const roster = begun(at("a"));
    const present = [at("a"), at("late"), at("late2", "late"), copy("g1", "goblin"), copy("g2", "ogre")];
    const next = updateRoster(roster, present);
    expect(next).toMatchObject({ members: ["a", "late", "g1.goblin", "g2.ogre"], isChanged: true });
    expect(next.newcomers).toEqual(["late", "g1.goblin", "g2.ogre"]);
    expect(updateRoster(next, present)).toEqual({ ...next, newcomers: [], fresh: [], isChanged: false });
    expect(updateRoster(begun(at("a")), [at("a"), at("late")], ["late"]).newcomers).toEqual(["late"]);
  });

  it("is still who left without a GM, and who comes back is no newcomer", () => {
    const roster = begun(at("a"), at("b"));
    expect(updateRoster(roster, [at("a")])).toMatchObject({ members: ["a", "b"], isChanged: false });
    expect(updateRoster(roster, [at("a"), at("b")])).toMatchObject({ newcomers: [], isChanged: false });
  });

  it("is not who a GM has taken out, unless another combatant is left", () => {
    const roster = begun(at("h1", "hero"), at("h2", "hero"), at("b"));
    expect(updateRoster(roster, [at("h1", "hero")], ["hero", "b"]).members).toEqual(["hero"]);
    const out = updateRoster(roster, [at("b")], ["hero"]);
    expect(out).toMatchObject({ members: ["b"], isChanged: true });
    expect(updateRoster(out, [at("b"), at("h1", "hero")])).toMatchObject({ newcomers: ["hero"], isChanged: true });
  });
});

describe("a token that a player makes somebody else", () => {
  const roster = begun(at("h1", "hero"), at("a"));

  it.each([
    ["a copy", copy("h1", "hero")],
    ["another actor", at("h1", "spare")],
    ["a copy of another actor", copy("h1", "spare")],
    ["a copy that had no combatant yet", copy("h2", "hero")],
  ])("does not bring in %s", (_, changed) => {
    expect(updateRoster(roster, [at("a"), changed])).toMatchObject({ members: ["hero", "a"], isChanged: false });
    // In between, its combatant was out.
    const between = updateRoster(roster, [at("a")]);
    expect(updateRoster(between, [at("a"), changed]).newcomers).toEqual([]);
  });

  it("does not either after a GM has taken the first one out", () => {
    const out = updateRoster(roster, [at("a")], ["hero"]);
    for (const changed of [copy("h1", "hero"), at("h1", "spare")]) {
      expect(updateRoster(out, [at("a"), changed]).newcomers).toEqual([]);
    }
    expect(updateRoster(out, [at("a"), at("h1", "hero")]).newcomers).toEqual(["hero"]);
  });

  it("is remembered for a token that came later, or stands for somebody who takes part already", () => {
    const later = updateRoster(roster, [at("h2", "hero"), at("c")]);
    expect(later).toMatchObject({ newcomers: ["c"], isChanged: true });
    expect(updateRoster(later, [at("h2", "spare"), at("c", "spare")]).newcomers).toEqual([]);
    const known = updateRoster(roster, [at("h2", "hero")]);
    expect(known).toMatchObject({ newcomers: [], isChanged: true });
    // Standing for another member for a while changes nothing in that.
    expect(updateRoster(roster, [at("h1", "a")]).tokens).toEqual(roster.tokens);
  });

  it("does bring them in when a GM did it, and that counts from then on", () => {
    const next = updateRoster(roster, [copy("h1", "hero"), at("a")], ["h1.hero"]);
    expect(next).toMatchObject({ members: ["a", "h1.hero"], newcomers: ["h1.hero"] });
    expect(next.tokens[0]).toEqual({ token: "h1", unit: "h1.hero" });
    // Back again, it takes part only when a GM did that too.
    const back = [at("h1", "hero"), at("a")];
    expect(updateRoster(next, back).newcomers).toEqual([]);
    expect(updateRoster(next, back, ["hero"])).toMatchObject({ members: ["a", "hero"], newcomers: ["hero"] });
    // With another token it goes on.
    const two = begun(at("h1", "hero"), at("h2", "hero"));
    expect(updateRoster(two, [copy("h1", "hero"), at("h2", "hero")], ["h1.hero"]).members).toEqual(["hero", "h1.hero"]);
    const out = updateRoster(next, [at("a")], ["h1.hero", "hero"]);
    expect(updateRoster(out, [copy("h1", "hero")]).newcomers).toEqual(["h1.hero"]);
    expect(updateRoster(out, [at("h1", "hero")]).newcomers).toEqual([]);
  });
});

describe("several units of one actor", () => {
  const [linked, one, two] = [at("t1", "hero"), copy("t2", "hero"), copy("t3", "hero")];

  it.each([
    [linked, one],
    [one, linked],
    [one, two],
  ])("do not join by a player's doing: %o, then %o", (first, second) => {
    const roster = updateRoster(begun(at("a")), [first]);
    expect(roster.newcomers).toEqual([first.id]);
    expect(updateRoster(roster, [first, second])).toMatchObject({ members: ["a", first.id], isChanged: false });
    expect(updateRoster(begun(at("a")), [first, second]).newcomers).toEqual([first.id]);
    // The first still takes part when its player has taken it out.
    expect(updateRoster(roster, [second]).newcomers).toEqual([]);
    // Nor when a GM had brought the first.
    expect(updateRoster(begun(at("a"), first), [first, second]).newcomers).toEqual([]);
  });

  it("join by a GM's doing, however many, and stay", () => {
    const all = [linked, one, two];
    const ids = all.map(({ id }) => id);
    const roster = updateRoster(begun(at("a")), all, ids);
    expect(roster).toMatchObject({ members: ["a", ...ids], newcomers: ids });
    expect(updateRoster(roster, all)).toMatchObject({ members: ["a", ...ids], isChanged: false });
    const later = updateRoster(updateRoster(begun(at("a")), [one]), all, [two.id]);
    expect(later.newcomers).toEqual([two.id]);
  });

  it("are not mixed up with those of an actor whose name ends alike", () => {
    expect(updateRoster(begun(at("superhero")), [linked]).newcomers).toEqual(["hero"]);
  });
});

describe("every sequence of what a player can do with two tokens", () => {
  const unitOf = ({ id, actor, isLinked }) => (isLinked ? at(id, actor) : copy(id, actor));
  const presentOf = (tokens) => tokens.filter(({ isIn }) => isIn).map(unitOf);
  const MOVES = [
    (token) => ({ ...token, isLinked: !token.isLinked }),
    (token) => ({ ...token, isIn: !token.isIn }),
    (token) => ({ ...token, actor: token.actor === "hero" ? "spare" : "hero" }),
  ];
  const actorOf = (id) => id.split(".").at(-1);
  const mostOfOneActor = (ids) =>
    Math.max(0, ...["hero", "spare"].map((a) => ids.filter((id) => actorOf(id) === a).length));

  /** Plays all sequences. The GM's page may also see only the outcome of several moves. */
  function play(tokens, roster, dice, movesLeft, see) {
    see(roster, dice);
    if (!movesLeft) return;
    tokens.forEach((token, index) => {
      for (const move of MOVES) {
        const next = tokens.with(index, move(token));
        play(next, roster, dice, movesLeft - 1, see);
        const { members, tokens: known, entered, fresh } = updateRoster(roster, presentOf(next));
        play(next, { members, tokens: known, entered }, [...dice, ...fresh], movesLeft - 1, see);
      }
    });
  }

  it.each([
    ["linked, in from the start", { isLinked: true, isIn: true }, {}],
    ["a copy, in from the start", { isLinked: false, isIn: true }, {}],
    ["linked, late", { isLinked: true, isIn: false }, {}],
    ["a copy and a linked one, late", { isLinked: false, isIn: false }, {}],
    ["two copies, late", { isLinked: false, isIn: false }, { isLinked: false }],
  ])("gives one actor one unit and the dice once: %s", (_, first, second) => {
    const tokens = [
      { id: "t1", actor: "hero", ...first },
      { id: "t2", actor: "hero", isLinked: true, isIn: false, ...second },
    ];
    const start = begun(at("a"), ...presentOf(tokens));
    let states = 0;
    let most = { units: 0, dice: 0, diceAgain: 0 };
    play(tokens, start, [], 4, ({ members }, dice) => {
      states += 1;
      most = {
        units: Math.max(most.units, mostOfOneActor(members)),
        dice: Math.max(most.dice, mostOfOneActor(dice)),
        diceAgain: Math.max(most.diceAgain, first.isIn ? dice.filter((id) => actorOf(id) === "hero").length : 0),
      };
    });
    expect(states).toBe(1 + 12 + 12 ** 2 + 12 ** 3 + 12 ** 4);
    expect(most).toEqual({ units: 1, dice: 1, diceAgain: 0 });
  });
});

it("does not lock a unit into two fights by a player's doing, but lets it in once the other is over", () => {
  const roster = begun(at("a"));
  const busy = at("h1", "hero", { isElsewhere: true });
  expect(updateRoster(roster, [at("a"), busy])).toMatchObject({ members: ["a"], isChanged: false });
  expect(updateRoster(roster, [at("a"), busy], ["hero"]).newcomers).toEqual(["hero"]);
  expect(updateRoster(roster, [at("a"), at("h1", "hero")]).newcomers).toEqual(["hero"]);
});

describe("whose pools are set on joining (Q54)", () => {
  const roster = begun(at("h1", "hero"), at("a"), copy("g1", "goblin"));
  const freshIn = (before, present, touched) => updateRoster(before, present, touched).fresh;

  it("are those of who comes for the first time, whoever added them", () => {
    const present = [at("h1", "hero"), at("late"), at("late2", "late"), copy("g2", "ogre")];
    expect(freshIn(roster, present)).toEqual(["late", "g2.ogre"]);
    expect(freshIn(roster, present, ["late", "g2.ogre"])).toEqual(["late", "g2.ogre"]);
    // Copies do not count for each other, nor do two that a GM adds together, as they would not at the start.
    expect(freshIn(roster, [copy("g2", "goblin")], ["g2.goblin"])).toEqual(["g2.goblin"]);
    const both = [at("b1", "boss"), copy("b2", "boss")];
    expect(freshIn(begun(at("a")), both, ["boss", "b2.boss"])).toEqual(["boss", "b2.boss"]);
  });

  it("are not those of who was in the fight before, also when a GM took them out", () => {
    const out = updateRoster(roster, [at("a")], ["hero", "g1.goblin"]);
    expect(out).toMatchObject({ members: ["a"], entered: ["hero", "a", "g1.goblin"] });
    const back = [at("a"), at("h9", "hero"), copy("g1", "goblin")];
    expect(updateRoster(out, back)).toMatchObject({ newcomers: ["hero", "g1.goblin"], fresh: [] });
    expect(updateRoster(out, back, ["hero"])).toMatchObject({ newcomers: ["hero", "g1.goblin"], fresh: [] });
    const later = updateRoster(roster, [at("late")]);
    const gone = updateRoster(later, [], ["late"]);
    expect(updateRoster(gone, [at("late")])).toMatchObject({
      ...{ newcomers: ["late"], fresh: [], entered: later.entered },
    });
  });

  it("are not those of a token that is unlinked or linked again, but of another actor", () => {
    const unlinked = updateRoster(roster, [copy("h1", "hero"), at("a")], ["h1.hero"]);
    expect(unlinked).toMatchObject({ newcomers: ["h1.hero"], fresh: [] });
    const linked = updateRoster(roster, [copy("h1", "hero"), at("g1", "goblin")], ["h1.hero", "goblin"]);
    expect(linked).toMatchObject({ newcomers: ["h1.hero", "goblin"], fresh: [] });
    expect(freshIn(roster, [at("h1", "spare"), copy("g1", "ogre")], ["spare", "g1.ogre"])).toEqual([
      "spare",
      "g1.ogre",
    ]);
  });

  it("are not those of who is in another running fight, at that time or later", () => {
    const busy = updateRoster(roster, [at("c", "c", { isElsewhere: true })], ["c"]);
    expect(busy).toMatchObject({ newcomers: ["c"], fresh: [] });
    const out = updateRoster(busy, [], ["c"]);
    expect(freshIn(out, [at("c")], ["c"])).toEqual([]);
    // Whom only a player had added was not let in.
    const refused = updateRoster(roster, [at("c", "c", { isElsewhere: true })]);
    expect(freshIn(refused, [at("c")])).toEqual(["c"]);
  });
});
