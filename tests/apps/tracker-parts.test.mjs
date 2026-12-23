import { describe, expect, it } from "vitest";
import { bandPart, footerPart, goalRow, headerPart, lists, nowPart, unitRow } from "../../src/apps/tracker-parts.mjs";
import { languages, sayIn } from "./language.mjs";

const say = sayIn("en");
const GM = { isGM: true, canPing: true };
const PLAYER = { isGM: false, canPing: true };
const unit = (id, more) => ({
  ...{ id, name: `Unit ${id}`, img: "a.webp", side: "friendly", isAlly: false, isOwner: false, isOnScene: true },
  ...{ states: [], isHidden: false, isMarked: false, wounds: 1, maxWounds: 3, threat: 7, defense: 8, scale: 2 },
  conditions: [{ id: "shielded", icon: "s.svg" }],
  ...more,
});
const foe = (more) => unit("foe", { name: "Foe", side: "hostile", ...more });
const goal = (more, side = "hostile") => ({
  ...{ id: "goal", name: "Gate", side },
  system: {
    ...{ progressDice: 3, difficulty: 5, progressPercent: 60, completed: false, completions: 0 },
    ...{ looming: false, loomingTurns: 0, ...more },
  },
});
const running = { name: "", round: 2, canResume: true };
/** All that a row says of where the unit stands, in full, and what is seen of it. */
const said = ({ standing }) => standing?.label.split(" · ") ?? [];
const seen = ({ standing }) => standing?.value.split(" · ") ?? [];
const actions = ({ buttons }) => buttons.map(({ action }) => action);

describe("the row of a unit", () => {
  it("has the numbers of a friend for everybody, and of an enemy for the GM", () => {
    for (const [one, reader] of [
      [unit("a"), PLAYER],
      [unit("a"), GM],
      [foe(), GM],
    ]) {
      const row = unitRow(one, reader, say);
      expect(row.readings.map(({ word }) => word)).toEqual(["7"]);
      expect(row.wounds.circles.map(({ isTaken }) => isTaken)).toEqual([true, false, false]);
      expect(row.scale).toEqual({ value: "Sc. +2", label: "Scale +2" });
    }
  });

  it.each(Object.keys(languages))(
    "has words and no number of an enemy for a player, owner or not, in %s",
    (language) => {
      for (const isOwner of [false, true])
        for (let wounds = 0; wounds <= 4; wounds++)
          for (let threat = 0; threat <= 12; threat++) {
            const states = wounds > 3 ? ["fallen"] : ["free"];
            const more = { id: "foe", wounds, threat, maxWounds: 4, scale: -1, isOwner, states };
            const text = JSON.stringify(unitRow(foe(more), PLAYER, sayIn(language)));
            expect(text).not.toMatch(/\d/);
          }
    },
  );

  it("says where the unit stands, and that it may act only without a button for it", () => {
    const statesOf = (states, more) => unitRow(unit("a", { states, ...more }), PLAYER, say);
    expect(said(statesOf(["free"]))).toEqual(["may act"]);
    expect(statesOf(["free"]).take).toBeNull();
    expect(statesOf(["free"], { isOwner: true, scale: 0 })).toMatchObject({
      standing: null,
      take: { label: "Take", spoken: "Take turn: Unit a" },
    });
    const joined = statesOf(["joined"], { isOwner: true });
    expect([said(joined), joined.take]).toEqual([["acts from the next round on"], null]);
    const fallen = statesOf(["fallen", "acting"]);
    expect(fallen).toMatchObject({ isActing: true, isFallen: true, hasActed: false });
    expect(said(fallen)).toEqual(["knocked out", "acting"]);
    expect(unitRow(foe({ states: ["fallen"] }), PLAYER, say).readings).toEqual([]);
  });

  it("has the scale beside the numbers, or beside the name where the button takes its place", () => {
    const row = unitRow(unit("a", { states: ["free"], isOwner: true }), PLAYER, say);
    expect(row).toMatchObject({ scale: null, standing: { value: "Sc. +2", label: "Scale +2" } });
  });

  it("tells how exposed an enemy is, to players in words and to the GM beside the number, and of a friend nothing", () => {
    // Defense 10: the six bands of the old tracker.
    const bands = [
      ...[
        [0, "guarded", "Guarded"],
        [2, "cautious", "Cautious"],
        [6, "exposed", "Exposed"],
      ],
      ...[
        [8, "vulnerable", "Vulnerable"],
        [11, "defenseless", "Defenseless"],
        [12, "fatalOpening", "Fatal Opening"],
      ],
    ];
    bands.forEach(([threat, band, word], level) => {
      const marks = Array.from({ length: 5 }, (_, i) => i < level);
      const enemy = foe({ threat, defense: 10 });
      const [health, exposure] = unitRow(enemy, PLAYER, say).readings;
      expect(health).toMatchObject({ isHealth: true, label: "Wounds: Injured", word: "", band: "injured" });
      expect(health.marks).toEqual([true, true, false, false]);
      expect(exposure).toMatchObject({ isHealth: false, label: `Threat: ${word}`, word, band, marks });
      const label = `Threat Dice: ${threat} · ${word}`;
      expect(unitRow(enemy, GM, say).readings).toMatchObject([{ label, word: String(threat), band, marks }]);
      expect(unitRow(unit("a", { threat, defense: 10 }), PLAYER, say).readings).toEqual([
        { label: `Threat Dice: ${threat}`, word: String(threat) },
      ]);
    });
  });

  it("draws up to six wounds as circles", () => {
    const woundsOf = (maxWounds) => unitRow(unit("a", { maxWounds }), PLAYER, say).wounds;
    expect(woundsOf(6)).toMatchObject({ circles: { length: 6 }, total: "" });
    expect(woundsOf(7)).toMatchObject({ circles: { length: 1 }, total: "1 / 7", label: "Wounds: 1 of 7" });
  });

  it("shows three conditions, or two and how many more there are", () => {
    const conditionsOf = (count) => {
      const all = ["dazed", "hexed", "marked", "burning"].slice(0, count).map((id) => ({ id, icon: "x.svg" }));
      return unitRow(unit("a", { conditions: all }), PLAYER, say);
    };
    expect(conditionsOf(3)).toMatchObject({ conditions: { length: 3 }, more: null });
    expect(conditionsOf(4)).toMatchObject({
      ...{ conditions: { length: 2 }, more: { value: "+2", label: "Marked · Burning" } },
    });
  });

  it("has every state in words", () => {
    const states = ["free", "acting", "acted", "again", "joined", "out", "fallen", "hidden", "unseen"];
    for (const language of Object.keys(languages)) {
      const { Tracker } = languages[language].ANIMAPRIME;
      expect(Object.keys(Tracker.State).sort()).toEqual(states.toSorted());
      const row = unitRow(unit("a", { states }), GM, sayIn(language));
      expect(said(row)).toHaveLength(states.length);
      expect(seen(row)).toHaveLength(states.length);
      expect(row.standing.value).not.toContain("ANIMAPRIME");
    }
  });

  describe("with more or fewer turns than usual", () => {
    const turns = (more) => ({ turns: { left: 0, extra: 0, lost: 0, more: 0, ...more } });
    const words = (states, more, of = {}) => said(unitRow(unit("a", { states, ...turns(more), ...of }), PLAYER, say));

    it("says nothing of the usual one", () => {
      expect(words(["free"], { left: 1 })).toEqual(["may act"]);
      expect(words([], { left: 1 })).toEqual([]);
      expect(words(["acting"], {})).toEqual(["acting"]);
      expect(words(["acted"], {})).toEqual(["has acted"]);
    });

    it("counts those left, and during a turn those after it", () => {
      expect(words(["free"], { left: 2 })).toEqual(["may act", "turns left: 2"]);
      expect(words(["acting"], { left: 1 })).toEqual(["acting", "turns after this one: 1"]);
      expect(words(["again"], { left: 1 })).toEqual(["acts again this round"]);
      expect(unitRow(unit("a", { states: ["again"], ...turns({ left: 1 }) }), PLAYER, say).hasActed).toBe(false);
    });

    it("shows a short form of each", () => {
      const row = unitRow(
        unit("a", { states: ["acting"], ...turns({ left: 1, extra: 1, lost: 1, more: 1 }) }),
        GM,
        say,
      );
      expect(seen(row)).toEqual(["acting", "then: 1", "turns +1", "actions +1", "turns −1"]);
    });

    it("tells what cards gave and took", () => {
      expect(words(["again"], { left: 1, extra: 1 })).toContain("extra turns: 1");
      expect(words([], { lost: 2 })).toEqual(["turns it will lose: 2"]);
      expect(words(["acting"], { more: 1 })).toEqual(["acting", "extra actions this turn: 1"]);
    });

    it.each(Object.keys(languages))("tells a player of an enemy only what is played openly, in %s", (language) => {
      const row = (states, more, reader = PLAYER) => unitRow(foe({ states, ...turns(more) }), reader, sayIn(language));
      // The same words as for an enemy with one turn, until it may take the next.
      expect(row(["again"], { left: 1 })).toEqual(row(["acted"], {}));
      expect(row(["free"], { left: 7 })).toEqual(row(["free"], { left: 1 }));
      expect(row(["acting"], { left: 7 })).toEqual(row(["acting"], {}));
      expect(said(row([], { left: 7, extra: 1, lost: 1 }))).toHaveLength(2);
      expect(row(["again"], { left: 1 }, GM)).not.toEqual(row(["acted"], {}, GM));
      expect(JSON.stringify(row(["free"], { left: 7 }, GM).standing)).toMatch(/7/);
    });
  });

  it("says how long a condition still lasts, of an enemy to a player too", () => {
    const conditions = [{ id: "dazed", icon: "d.svg", time: { kind: "rounds", count: 2 } }];
    const nameTo = (of, reader) => unitRow({ ...of, conditions }, reader, say).conditions[0].name;
    expect(nameTo(unit("a"), PLAYER)).toBe("Dazed. Rounds left, this one included: 2");
    expect(nameTo(foe(), GM)).toBe("Dazed. Rounds left, this one included: 2");
    expect(nameTo(foe(), PLAYER)).toBe("Dazed. Rounds left, this one included: 2");
  });

  it("offers what Foundry's tracker does for a combatant", () => {
    const of = (more, reader) => unitRow(unit("a", more), reader, say).controls;
    const names = (controls) => controls.map(({ action }) => action);
    expect(names(of({}, GM))).toEqual(["toggleHidden", "toggleDefeated", "pingCombatant"]);
    expect(names(of({}, PLAYER))).toEqual(["pingCombatant", "panToCombatant"]);
    expect(names(of({}, { isGM: false, canPing: false }))).toEqual(["panToCombatant"]);
    expect(names(of({ isOnScene: false }, PLAYER))).toEqual([]);
    const [hide, mark] = of({ isHidden: true, isMarked: true }, GM);
    expect(hide).toMatchObject({ isPressed: true, label: "Show in the fight" });
    expect(mark).toMatchObject({ isPressed: true, label: "Remove the knocked-out mark" });
  });
});

describe("the row of a goal", () => {
  it("has its progress in dice, or for players and an enemy's goal as a share", () => {
    expect(goalRow(goal(), GM, say).progress).toEqual({ value: "3 / 5", label: "Progress: 3 / 5" });
    expect(goalRow(goal({}, "friendly"), PLAYER, say).progress.value).toBe("3 / 5");
    const secret = goalRow(goal(), PLAYER, say);
    expect(secret.progress.label).toBe("Progress: 60%");
    expect(JSON.stringify(secret)).not.toMatch(/[35]/);
  });

  it("counts down until it is completed", () => {
    expect(goalRow(goal({ looming: true, loomingTurns: 2 }), GM, say)).toMatchObject({
      ...{ countdown: { value: "2", label: "Rounds left: 2" }, standing: null, team: "Adversaries", sign: "sword" },
    });
    const looming = goalRow(goal({ looming: true }), GM, say);
    expect([looming.countdown, said(looming)]).toEqual([null, ["looming"]]);
    const completed = goalRow(goal({ looming: true, loomingTurns: 2, completed: true }), GM, say);
    expect(completed).toMatchObject({ countdown: null, progress: null, hasActed: true });
    expect(said(completed)).toEqual(["completed"]);
    expect(goalRow(goal({ completions: 2 }), GM, say).standing).toEqual({ value: "×2", label: "Times completed: 2" });
  });
});

it("puts each unit in the list of its side, and allies last under a heading of their own", () => {
  const units = [unit("ally", { isAlly: true }), foe(), unit("hero"), unit("mate")];
  const keys = (rows) => Object.values(rows).map((list) => list.map(({ key }) => key));
  expect(keys(lists(units, [goal()], GM, say))).toEqual([["hero", "mate", "allies", "ally"], ["foe"], ["goal"]]);
  expect(keys(lists([unit("hero")], [], GM, say))).toEqual([["hero"], [], []]);
  expect(lists(units, [], GM, say).friendly[2]).toMatchObject({
    ...{ divider: "Allies", order: "They act after the players' characters" },
  });
  // Alone, they have the band; an ally of the adversaries is one of them.
  const alone = [unit("ally", { isAlly: true }), foe({ isAlly: true })];
  expect(keys(lists(alone, [], GM, say))).toEqual([["ally"], ["foe"], []]);
  expect(["friendly", "hostile"].map((side) => bandPart(side, alone, say).name)).toEqual(["Allies", "Adversaries"]);
});

describe("who acts now", () => {
  const now = (units, reader = PLAYER, fight = running) => nowPart(fight, units, reader, say);

  it("says that there is no fight, or that it has not begun, and lets the GM begin it", () => {
    expect(now([], GM, null)).toEqual({ text: "There is no fight.", buttons: [], sign: "" });
    const waiting = { ...running, round: 0, canResume: false };
    expect(actions(now([unit("a")], GM, waiting))).toEqual(["startCombat"]);
    expect(now([unit("a")], PLAYER, waiting)).toMatchObject({ text: "The fight has not begun yet.", buttons: [] });
  });

  it("names the acting unit, and gives its owner the end and the cancelling of the turn", () => {
    const acting = { states: ["acting"] };
    expect(now([unit("a", acting)])).toEqual({ text: "Unit a is acting", buttons: [], sign: "shield" });
    const own = now([unit("a", { ...acting, isOwner: true })]);
    expect(own.buttons.map(({ label, isMain }) => [label, isMain])).toEqual([
      ["End turn", true],
      ["Cancel turn", false],
    ]);
    expect(now([foe(acting)]).sign).toBe("sword");
  });

  it("names the side that chooses, and lets the GM take up the last turn", () => {
    const units = [unit("a"), foe({ states: ["free"], isOwner: true })];
    expect(now(units)).toMatchObject({ text: "The adversaries choose who acts", buttons: [] });
    expect(now(units, GM).buttons).toMatchObject([{ action: "previousTurn", label: "Resume last turn" }]);
    expect(now(units, GM, { ...running, canResume: false }).buttons).toEqual([]);
  });

  it("does not tell a player of somebody they do not see", () => {
    // An unseen unit acts, an unseen one may go, or nobody can act: the same words.
    expect(now([unit("a", { states: ["acted"] })])).toEqual({
      ...{ text: "Waiting for the Gamemaster", buttons: [], sign: "" },
    });
    expect(bandPart("hostile", [foe({ states: ["acted"] })], say).note).toBe("");
  });

  it("lets the GM close a round in which nobody can act any more, with one button", () => {
    const units = [unit("a", { states: ["acted"] })];
    expect(actions(now(units, GM))).toEqual(["nextRound", "previousTurn"]);
    expect(actions(footerPart(running, units, GM, say))).toEqual(["endCombat"]);
    expect(actions(footerPart(running, [unit("a", { states: ["free"] })], GM, say))).toEqual([
      "endCombat",
      "nextRound",
    ]);
  });
});

it("marks the band of the side that chooses, in words", () => {
  const units = [unit("a", { states: ["free"] }), foe()];
  expect(bandPart("friendly", units, say)).toEqual({ sign: "shield", name: "Main", note: "choosing who acts" });
  expect(bandPart("hostile", units, say)).toEqual({ sign: "sword", name: "Adversaries", note: "" });
});

it("leaves fights and their end to the GM", () => {
  const fights = [{ id: "x", label: 1, name: "", isActive: true }];
  expect(headerPart(running, fights, PLAYER, say)).toMatchObject({ fights: [], isGM: false, hasMenu: false });
  expect(headerPart(running, fights, GM, say)).toMatchObject({ fights, round: "Round 2", hasMenu: true });
  expect(headerPart(null, [], GM, say)).toMatchObject({ round: "", hasMenu: false });
  expect(footerPart(running, [], PLAYER, say).buttons).toEqual([]);
  expect(footerPart({ ...running, round: 0 }, [], GM, say).buttons).toEqual([]);
});
