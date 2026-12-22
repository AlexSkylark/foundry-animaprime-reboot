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
    const present = [at("a"), at("late"), at("late2", "late"), copy("g1", "goblin"), copy("g2", "goblin")];
    const next = updateRoster(roster, present);
    expect(next).toMatchObject({ members: ["a", "late", "g1.goblin", "g2.goblin"], isChanged: true });
    expect(next.newcomers).toEqual(["late", "g1.goblin", "g2.goblin"]);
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
    const present = [at("h1", "hero"), at("late"), at("late2", "late"), copy("g2", "goblin")];
    expect(freshIn(roster, present)).toEqual(["late", "g2.goblin"]);
    expect(freshIn(roster, present, ["late", "g2.goblin"])).toEqual(["late", "g2.goblin"]);
    // Two that come together are two, as they would be at the start.
    expect(freshIn(begun(at("a")), [at("b1", "boss"), copy("b2", "boss")])).toEqual(["boss"]);
    expect(freshIn(begun(at("a")), [copy("b2", "boss"), at("b1", "boss")])).toEqual(["b2.boss", "boss"]);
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
