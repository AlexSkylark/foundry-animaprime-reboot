import { describe, expect, it } from "vitest";
import {
  bandPart,
  footerPart,
  goalRow,
  headerPart,
  lists,
  nowPart,
  queuePart,
  unitRow,
} from "../../src/apps/tracker-parts.mjs";
import { languages, sayIn } from "./language.mjs";

const say = sayIn("en");
const GM = { isGM: true, canPing: true };
const PLAYER = { isGM: false, canPing: true };
const unit = (id, more) => ({
  ...{ id, name: `Unit ${id}`, img: "a.webp", side: "friendly", isAlly: false, isOwner: false, isOnScene: true },
  ...{
    states: [],
    places: [],
    isHidden: false,
    isMarked: false,
    wounds: 1,
    maxWounds: 3,
    threat: 7,
    defense: 8,
    scale: 2,
  },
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
const running = { name: "", round: 2 };
/** All that a row says of where the unit stands, in full, and what is seen of it. */
const told = ({ standing, above, below }) => [standing, above, below].filter(Boolean);
const said = (row) =>
  [...told(row).map(({ label }) => label), row.spare].flatMap((all) => all?.split(" · ") ?? []).filter(Boolean);
const seen = (row) => told(row).flatMap(({ value }) => value.split(" · "));
const actions = ({ buttons }) => buttons.map(({ action }) => action);

/** Taken and not taken. */
const circles = (marks) => [...marks].map((mark) => ({ isTaken: mark === "x" }));

describe("the row of a unit", () => {
  it("draws the wounds as circles, and as a number beyond what has room", () => {
    const of = (reader, wounds, maxWounds) => {
      const { label, ...drawn } = unitRow(unit("a", { wounds, maxWounds, states: [] }), reader, say).numbers.wounds;
      expect(label).toBe(`Wounds: ${wounds} of ${maxWounds}`);
      return drawn;
    };
    const drawn = (marks, total = "", quiet = "") => ({ circles: circles(marks), total, quiet });
    expect(of(GM, 0, 2)).toEqual(drawn(".."));
    expect(of(GM, 5, 6)).toEqual(drawn("xxxxx."));
    expect(of(GM, 5, 7)).toEqual(drawn("", "5", "/7"));
    expect(of(GM, 0, 12)).toEqual(drawn("", "0", "/12"));
    expect(of(PLAYER, 0, 2)).toEqual(drawn("", "", "0"));
    expect(of(PLAYER, 9, 12)).toEqual(drawn("xxxxxxxxx"));
    expect(of(PLAYER, 10, 12)).toEqual(drawn("", "10"));
  });

  it("has fewer circles where the room is short, whatever the stage is", () => {
    const of = (one, reader, wounds, more) => {
      const full = { ...one, wounds, maxWounds: wounds + 1, threat: 99, isOwner: true, states: ["free"], ...more };
      const { circles: drawn, total, quiet } = unitRow(full, reader, say).numbers.wounds;
      return total ? total + quiet : drawn.length;
    };
    expect([3, 5, 6, 11].map((wounds) => of(unit("a"), GM, wounds))).toEqual([4, 6, "6/7", "11/12"]);
    expect([6, 7].map((wounds) => of(foe(), PLAYER, wounds))).toEqual([6, "7"]);
    expect([{ threat: 1 }, { states: ["acting"] }].map((more) => of(unit("a"), GM, 5, more))).toEqual([6, 6]);
    // Of a friend a player reads no word.
    expect(of(unit("a"), PLAYER, 9)).toBe(9);
  });

  it("has for a player the same row whatever an enemy can take, and of a friend all but the tooltip", () => {
    for (let wounds = 0; wounds <= 11; wounds++) {
      const rows = (one) => [12, 13, 40].map((maxWounds) => unitRow({ ...one, wounds, maxWounds }, PLAYER, say));
      for (const threat of [7, 99]) {
        const [first, ...others] = rows(foe({ states: ["free"], isOwner: true, threat }));
        for (const other of others) expect(other).toEqual(first);
      }
      const [{ label, ...friend }, ...friends] = rows(unit("a")).map(({ numbers }) => numbers.wounds);
      for (const other of friends)
        expect(other).toEqual({ ...friend, label: label.replace("12", other.label.slice(-2)) });
    }
  });

  it("has for the GM wounds and threat of every unit with what they are measured by, and the word of the threat", () => {
    for (const one of [unit("a"), unit("a", { isAlly: true }), foe()]) {
      const { wounds, threat } = unitRow(one, GM, say).numbers;
      expect(wounds).toEqual({ label: "Wounds: 1 of 3", circles: circles("x.."), total: "", quiet: "" });
      expect(threat).toEqual({ label: "Threat 7, defense 8 · Defenseless", value: "7", of: "8", word: "Defenseless" });
    }
  });

  it("has for a player the wounds suffered, and the threat of a friend as a number, of an enemy as a word", () => {
    const { wounds, threat } = unitRow(unit("a"), PLAYER, say).numbers;
    expect(wounds).toEqual({ label: "Wounds: 1 of 3", circles: circles("x"), total: "", quiet: "" });
    expect(threat).toEqual({ label: "Threat Dice: 7 · Defenseless", value: "7", of: "", word: "" });
    expect(unitRow(foe(), PLAYER, say).numbers).toEqual({
      wounds: { label: "Wounds suffered: 1", circles: circles("x"), total: "", quiet: "" },
      threat: { label: "Threat: Defenseless", value: "", of: "", word: "Defenseless" },
    });
  });

  it.each(Object.keys(languages))(
    "tells a player of an enemy, owner or not, no number but its power scale and the wounds suffered, in %s",
    (language) => {
      for (const isOwner of [false, true])
        for (let wounds = 20; wounds <= 24; wounds++)
          for (let threat = 0; threat <= 12; threat++) {
            const more = { id: "foe", wounds, threat, maxWounds: 24, scale: -30, isOwner, states: ["free"] };
            const text = JSON.stringify(unitRow(foe(more), PLAYER, sayIn(language)));
            // All its wounds are all it can take, so of a fallen one not even they, also before the fight counts it as such.
            expect(text.match(/\d+/g) ?? []).toEqual(["30", "30", ...(wounds < 24 ? [`${wounds}`, `${wounds}`] : [])]);
          }
    },
  );

  it("says where the unit stands, and that it may act only without a button for it", () => {
    const statesOf = (states, more) => unitRow(unit("a", { states, ...more }), PLAYER, say);
    expect(said(statesOf(["free"]))).toEqual(["may act"]);
    expect(statesOf(["free"]).take).toBeNull();
    // Only for who listens: the lit heading above the row shows it, and long names need the room.
    expect(seen(statesOf(["free"]))).toEqual([]);
    expect(statesOf(["free"], { isOwner: true })).toMatchObject({
      ...{ standing: null, above: null, below: null },
      take: { label: "Take", spoken: "Take turn: Unit a" },
    });
    const joined = statesOf(["joined"], { isOwner: true });
    expect([said(joined), joined.take]).toEqual([["acts from the next round on"], null]);
    const fallen = statesOf(["fallen", "acting"]);
    expect(fallen).toMatchObject({ isActing: true, isFallen: true });
    expect(said(fallen)).toEqual(["knocked out", "acting"]);
    expect(unitRow(foe({ states: ["fallen"] }), PLAYER, say).numbers).toBeNull();
  });

  it("has for the GM the word of the threat beside the button too, which is a sign then (Q69)", () => {
    const of = (reader) => unitRow(unit("a", { states: ["free"], isOwner: true, threat: 99 }), reader, say);
    expect(of(GM)).toMatchObject({
      ...{ numbers: { threat: { word: "Fatal Opening" } }, below: null },
      take: { label: "", spoken: "Take turn: Unit a" },
    });
    expect(of(PLAYER).take.label).toBe("Take");
  });

  it("has its power scale beside the portrait, for everybody, and never in the lines (Q46)", () => {
    const turns = { left: 0, extra: 1, lost: 0, more: 0 };
    const signs = [
      [2, "+2"],
      [10, "+10"],
      [-1, "−1"],
    ];
    for (const [language, word] of [
      ["en", "Power scale"],
      ["pt-BR", "Escala de poder"],
    ])
      for (const of of [unit, foe])
        for (const reader of [GM, PLAYER])
          for (const states of [["free"], ["acting"], ["fallen"]]) {
            const row = (scale) => unitRow({ ...of("a"), turns, states, scale }, reader, sayIn(language));
            for (const [scale, value] of signs) {
              expect(row(scale).scale).toEqual({ value, label: `${word} ${value}` });
              expect({ ...row(scale), scale: "" }).toEqual(row(0));
            }
          }
  });

  it("has the turns in words below, or shortened above where the second line is full", () => {
    const turns = { left: 0, extra: 2, lost: 1, more: 0 };
    const label = "extra turns: 2 · turns it will lose: 1";
    const of = (more, reader = PLAYER) => unitRow(unit("a", { turns, threat: 1, ...more }), reader, say);
    expect(of({}).above).toBeNull();
    expect(of({}).below).toMatchObject({
      label,
      notes: [{ value: "+2 turns" }, { value: "−1 turn" }],
    });
    const short = { label, value: "+2", icon: "rotate-right" };
    // Beside the button, and with both or the longest word beside the numbers of the GM.
    const one = { ...turns, extra: 0 };
    const full = [of({ states: ["free"], isOwner: true }), of({}, GM), of({ turns: one, threat: 99 }, GM)];
    expect(full.map(({ below }) => below)).toEqual([null, null, null]);
    expect(full[0].above).toEqual(short);
    expect(full[2].above.value).toBe("−1");
    expect(of({ turns: one }, GM).below.notes).toMatchObject([{ value: "−1 turn" }]);
    expect(of({ turns: { ...one, lost: 0 } }).below).toBeNull();
  });

  it("leaves to the ground who acts, and to the queue who has acted, but says both", () => {
    const turns = { left: 0, extra: 1, lost: 0, more: 0 };
    const of = (states, more) => unitRow(unit("a", { states, turns, ...more }), GM, say);
    expect(of(["acted"])).toMatchObject({ standing: null, spare: "has acted", below: { label: "extra turns: 1" } });
    expect(of(["acting"])).toMatchObject({ standing: null, spare: "acting", isActing: true });
    expect(of(["again"])).toMatchObject({ standing: { value: "acts again" }, spare: "" });
    const two = of(["acted", "unseen"]);
    expect(two).toMatchObject({ standing: { value: "hidden on the map" }, spare: "has acted" });
  });

  it("gives the lower line of every unit the colour of its threat, for everybody, but not of the knocked out", () => {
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
    for (const [threat, band, word] of bands)
      for (const one of [unit("a"), unit("a", { isAlly: true }), foe()])
        for (const reader of [GM, PLAYER]) {
          const of = (states) => unitRow({ ...one, threat, defense: 10, states }, reader, say);
          expect(of(["acted"])).toMatchObject({ band });
          expect(of([]).numbers.threat.label).toContain(word);
          expect(of(["fallen"])).toMatchObject({ band: "", isFallen: true });
        }
    expect(unitRow(foe({ states: ["fallen"] }), GM, say).numbers.threat).toMatchObject({
      value: "7",
      of: "8",
      word: "",
    });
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
      // Who may act, who acts and who has acted is only spoken.
      expect(seen(row)).toHaveLength(states.length - 3);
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
      expect(words(["free"], { left: 2 })).toEqual(["turns left: 2", "may act"]);
      expect(words(["acting"], { left: 1 })).toEqual(["turns after this one: 1", "acting"]);
      expect(words(["again"], { left: 1 })).toEqual(["acts again this round"]);
    });

    it("shows a short form of each", () => {
      const row = unitRow(
        unit("a", { states: ["acting"], ...turns({ left: 1, extra: 1, lost: 1, more: 1 }) }),
        PLAYER,
        say,
      );
      expect(seen(row)).toEqual(["then: 1", "+1 turn", "+1 action", "−1 turn"]);
      const two = unitRow(unit("a", turns({ left: 2, extra: 2, lost: 2, more: 2 })), PLAYER, say);
      expect(seen(two)).toEqual(["2 left", "+2 turns", "+2 actions", "−2 turns"]);
    });

    it("tells what cards gave and took", () => {
      expect(words(["again"], { left: 1, extra: 1 })).toContain("extra turns: 1");
      expect(words([], { lost: 2 })).toEqual(["turns it will lose: 2"]);
      expect(words(["acting"], { more: 1 })).toEqual(["extra actions this turn: 1", "acting"]);
    });

    it.each(Object.keys(languages))("tells a player of an enemy only what is played openly, in %s", (language) => {
      const row = (states, more, reader = PLAYER) => unitRow(foe({ states, ...turns(more) }), reader, sayIn(language));
      // The same words as for an enemy with one turn, until it may take the next.
      expect(row(["again"], { left: 1 })).toEqual(row(["acted"], {}));
      expect(row(["free"], { left: 7 })).toEqual(row(["free"], { left: 1 }));
      expect(row(["acting"], { left: 7 })).toEqual(row(["acting"], {}));
      expect(said(row([], { left: 7, extra: 1, lost: 1 }))).toHaveLength(2);
      expect(row(["again"], { left: 1 }, GM)).not.toEqual(row(["acted"], {}, GM));
      expect(row(["free"], { left: 7 }, GM).below.notes[0].value).toMatch(/7/);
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
    expect(hide).toMatchObject({ isPressed: true, label: "Show to the players (takes turns again)" });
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
    expect(completed).toMatchObject({ countdown: null, progress: null, isDone: true });
    expect(said(completed)).toEqual(["completed"]);
    expect(goalRow(goal({ completions: 2 }), GM, say).standing).toEqual({ value: "×2", label: "Times completed: 2" });
  });
});

it("puts each unit in the list of its side, and allies last under a heading of their own", () => {
  const units = [unit("ally", { isAlly: true }), foe(), unit("hero"), unit("mate")];
  const keys = (rows) => Object.values(rows).map((list) => list.map(({ key }) => key));
  expect(keys(lists(units, [goal()], GM, say))).toEqual([[], ["hero", "mate", "allies", "ally"], ["foe"], ["goal"]]);
  expect(keys(lists([unit("hero")], [], GM, say))).toEqual([[], ["hero"], [], []]);
  expect(lists(units, [], GM, say).friendly[2]).toMatchObject({
    ...{ divider: "Allies", order: "They act after the players' characters" },
  });
  // Alone, they have the band; an ally of the adversaries is one of them.
  const alone = [unit("ally", { isAlly: true }), foe({ isAlly: true })];
  expect(keys(lists(alone, [], GM, say))).toEqual([[], ["ally"], ["foe"], []]);
  expect(["friendly", "hostile"].map((side) => bandPart(side, alone, GM, say).name)).toEqual(["Allies", "Adversaries"]);
});

it("gives a unit the colour of its side, however it stands, and a goal none", () => {
  for (const reader of [GM, PLAYER])
    for (const states of [[], ["acting"], ["acted"], ["fallen"]]) {
      const units = [unit("hero"), unit("ally", { isAlly: true }), foe(), foe({ id: "helper", isAlly: true })];
      const rows = units.map((one) => unitRow({ ...one, states }, reader, say));
      expect(rows.map(({ tint }) => tint)).toEqual(["friendly", "allies", "hostile", "hostile"]);
    }
  expect(goalRow(goal(), GM, say)).not.toHaveProperty("tint");
  const tintOf = (side, units) => bandPart(side, units, GM, say).tint;
  expect(tintOf("friendly", [unit("hero"), unit("ally", { isAlly: true })])).toBe("friendly");
  expect(tintOf("friendly", [unit("ally", { isAlly: true })])).toBe("allies");
  expect(tintOf("hostile", [foe({ isAlly: true })])).toBe("hostile");
  // Their heading is the same with the main side above it and alone.
  expect(bandPart("friendly", [unit("ally", { isAlly: true })], GM, say).sign).toBe("");
});

describe("the queue of the turns", () => {
  const turns = (left, extra = 0) => ({ left, extra, lost: 0, more: 0 });
  /** Took its turns at these places in the round. */
  const took = (one, places, states, left = 0) => ({ ...one, places, states, turns: turns(left) });
  const keysOf = (units, reader = GM) => {
    const { turns: queue, friendly, hostile } = lists(units, [], reader, say);
    return [queue, friendly, hostile].map((rows) => rows.map(({ key }) => key));
  };

  it("has the units in the order in which they took their turns, no longer in the lists of their teams", () => {
    const units = [
      took(unit("a"), [2], ["acting"]),
      unit("b"),
      took(unit("c", { isAlly: true }), [0], ["acted"]),
      took(foe(), [1], ["acted", "fallen"]),
      foe({ id: "other", states: ["fallen"] }),
    ];
    for (const reader of [GM, PLAYER]) expect(keysOf(units, reader)).toEqual([["c", "foe", "a"], ["b"], ["other"]]);
    const [ally, , acting] = lists(units, [], GM, say).turns;
    expect(acting).toMatchObject({ isActing: true, tint: "friendly" });
    // Its place says that it has acted, and what there is to read of it stays.
    expect(ally).toMatchObject({ standing: null, spare: "has acted", tint: "allies", band: "defenseless" });
    expect(ally.numbers.threat).toMatchObject({ value: "7", of: "8" });
    expect(ally.conditions).toHaveLength(1);
  });

  it("has a place for each turn, and the row of the unit once: at the turn in progress or where it takes the next", () => {
    const [first, last] = [
      took(unit("a"), [0, 2], ["acting"], 1),
      took(unit("a", { isOwner: true }), [0, 2], ["free"], 1),
    ].map((one) => lists([one], [], PLAYER, say));
    expect(first.turns).toMatchObject([
      { key: "a#1", isShort: true, spare: "has acted", band: "defenseless", tint: "friendly" },
      { key: "a", isActing: true },
    ]);
    expect(first.friendly).toMatchObject([{ key: "a#0", isShort: true, standing: { value: "acts again" } }]);
    expect(last.turns.map(({ key }) => key)).toEqual(["a#1", "a#2"]);
    expect(last.friendly).toMatchObject([{ key: "a", take: { label: "Take" } }]);
    expect(keysOf([took(unit("a"), [0, 1], ["acted"])])).toEqual([["a#1", "a"], [], []]);
  });

  it("does not tell a player that an enemy has turns left, until it may take one", () => {
    const seen = (states, left, reader = PLAYER) => lists([took(foe(), [0], states, left)], [], reader, say);
    expect(seen(["acting"], 2)).toEqual(seen(["acting"], 0));
    expect(seen(["again"], 2)).toEqual(seen(["acted"], 0));
    expect(seen(["again"], 2).hostile).toEqual([]);
    expect(seen(["free"], 2)).toEqual(seen(["free"], 1));
    expect(seen(["free"], 2).hostile).toHaveLength(1);
    expect(seen(["again"], 2, GM).hostile).toHaveLength(1);
  });

  it("has no number of a place, which would tell of somebody between", () => {
    const row = (place) => lists([took(foe(), [place], ["acted"])], [], PLAYER, say);
    expect(row(7)).toEqual(row(0));
  });

  it("leaves a band the name of who is still in its list", () => {
    const [main, ally] = [took(unit("a"), [0], ["acted"]), unit("b", { isAlly: true, states: ["free"] })];
    const of = (units) => [
      bandPart("friendly", units, PLAYER, say).name,
      lists(units, [], PLAYER, say).friendly.length,
    ];
    expect(of([main, ally])).toEqual(["Allies", 1]);
    expect(nowPart(running, [main, ally], PLAYER, say).spoken).toBe("The allies choose who acts");
    expect(of([main, unit("c"), ally])).toEqual(["Main", 3]);
  });
});

describe("who acts now", () => {
  const now = (units, reader = PLAYER, fight = running) => nowPart(fight, units, reader, say);

  it("says that there is no fight, or that it has not begun, and lets the GM begin it", () => {
    expect(now([], GM, null)).toMatchObject({ text: "There is no fight.", buttons: [], spoken: "" });
    const waiting = { ...running, round: 0 };
    expect(actions(now([unit("a")], GM, waiting))).toEqual(["startCombat"]);
    expect(now([unit("a")], PLAYER, waiting)).toMatchObject({
      ...{ text: "The fight has not begun yet.", buttons: [], isBelow: false },
    });
  });

  it("only speaks of the unit that acts, and gives its owner the end and the cancelling of the turn", () => {
    const acting = { states: ["acting"] };
    const spoken = "Unit a is acting";
    expect(now([unit("a", acting)])).toMatchObject({ text: "", buttons: [], spoken });
    const own = now([unit("a", { ...acting, isOwner: true })]);
    expect(own).toMatchObject({ text: "", spoken });
    expect(own.buttons.map(({ label, isMain }) => [label, isMain])).toEqual([
      ["End turn", true],
      ["Cancel turn", false],
    ]);
  });

  it("only speaks of the side that chooses", () => {
    const units = [unit("a"), foe({ states: ["free"], isOwner: true })];
    const said = { text: "", buttons: [], spoken: "The adversaries choose who acts" };
    for (const reader of [PLAYER, GM]) expect(now(units, reader)).toMatchObject(said);
  });

  it("is below the lists during a fight, and keeps its place for whoever may ever have a button in it", () => {
    const place = (units, reader, fight) => {
      const { isBelow, isKept } = now(units, reader, fight);
      return [isBelow, isKept];
    };
    // Or the lists above it, with the buttons in them, would move, and a second click would meet something else.
    for (const states of [["free"], ["acting"], ["acted"]]) {
      expect(place([unit("a", { states })], GM)).toEqual([true, true]);
      expect(place([unit("a", { states }), unit("b", { isOwner: true })], PLAYER)).toEqual([true, true]);
      expect(place([unit("a", { states })], PLAYER)).toEqual([true, false]);
    }
    expect(place([unit("a", { isOwner: true })], PLAYER, { ...running, round: 0 })).toEqual([false, false]);
  });

  it("lets a player redo a turn that was cancelled, while it can be done, and never the GM, who has the arrows", () => {
    const fight = { ...running, canGoForward: true };
    const [free, seen] = [[unit("a", { states: ["free"], isOwner: true })], [unit("a", { states: ["acted"] })]];
    for (const units of [free, seen]) {
      expect(now(units, PLAYER, fight).buttons).toEqual([]);
      const { buttons } = now(units, PLAYER, { ...fight, canRedo: true });
      expect(buttons).toMatchObject([{ action: "goForward", label: "Redo turn" }]);
      expect(actions(now(units, GM, { ...fight, canRedo: true }))).not.toContain("goForward");
    }
    const acting = [unit("a", { states: ["acting"], isOwner: true })];
    expect(actions(now(acting, PLAYER, { ...fight, canRedo: true }))).toEqual(["nextTurn", "previousTurn"]);
  });

  it("names of the side of the players only those who may go, like the lit heading", () => {
    const [main, ally] = [unit("a", { states: ["free"] }), unit("b", { isAlly: true, states: ["free"] })];
    const spoken = (units) => now([...units, foe({ isAlly: true })]).spoken;
    expect(spoken([main])).toBe("The main side chooses who acts");
    expect(spoken([ally])).toBe("The allies choose who acts");
    // An ally waits until no character can act any more (rules-spec Q24).
    for (const units of [
      [main, unit("b", { isAlly: true })],
      [unit("b", { isAlly: true }), main],
    ]) {
      expect(spoken(units)).toBe("The main side chooses who acts");
      expect(bandPart("friendly", units, PLAYER, say)).toMatchObject({ name: "Main", note: "choosing who acts" });
    }
    // A character that acts only in the next round is still in the list.
    expect(spoken([unit("a", { states: ["joined"] }), ally])).toBe("The allies choose who acts");
    const { spoken: ofBoth } = now([main, foe({ isAlly: true, states: ["free"] })].reverse());
    expect(ofBoth).toBe("The adversaries choose who acts");
  });

  it("does not tell a player of somebody they do not see", () => {
    // An unseen unit acts, an unseen one may go, or nobody can act: the same words.
    expect(now([unit("a", { states: ["acted"] })])).toMatchObject({
      ...{ text: "Waiting for the Gamemaster", buttons: [], spoken: "" },
    });
    expect(bandPart("hostile", [foe({ states: ["acted"] })], GM, say).note).toBe("");
  });

  it("lets the GM close a round in which nobody can act any more, with a button that is always at one place", () => {
    const units = [unit("a", { states: ["acted"] })];
    const over = now(units, GM);
    // Never among the buttons of the turn, where the second click on one of them could meet it.
    expect(over).toMatchObject({ text: "", buttons: [], spoken: "Nobody is left to act in this round." });
    const steps = (states) =>
      footerPart(running, [unit("a", { states })], GM, say).buttons.map(({ action, isMain }) => [action, isMain]);
    const isNext = (isMain) => [
      ["endCombat", false],
      ["nextRound", isMain],
    ];
    expect(steps(["acted"])).toEqual(isNext(true));
    for (const state of ["free", "acting"]) expect(steps([state])).toEqual(isNext(false));
  });
});

describe("the band of the queue", () => {
  const steps = (fight, reader = GM) => queuePart(fight, reader, say).steps;

  it("lets the GM go back and forward by a turn, each only where there is one", () => {
    const seen = (ways) =>
      steps({ ...running, ...ways }).map(({ action, label, isDisabled }) => [action, label, isDisabled]);
    expect(seen({ canGoBack: true, canGoForward: false })).toEqual([
      ["goBack", "Go back one turn", false],
      ["goForward", "Redo one turn", true],
    ]);
    expect(seen({ canGoBack: false, canGoForward: true }).map((one) => one[2])).toEqual([true, false]);
  });

  it("is the same for a player whatever the GM could do, and has no buttons before the fight", () => {
    const both = { ...running, canGoBack: true, canGoForward: true };
    expect(queuePart(both, PLAYER, say)).toEqual({ name: "Turns", steps: [] });
    expect([steps({ ...both, round: 0 }), steps(null)]).toEqual([[], []]);
  });
});

it("marks the band of the side that chooses, in words", () => {
  const units = [unit("a", { states: ["free"] }), foe()];
  expect(bandPart("friendly", units, GM, say)).toEqual({
    tint: "friendly",
    sign: "shield",
    name: "Main",
    note: "choosing who acts",
  });
  expect(bandPart("hostile", units, GM, say)).toEqual({
    tint: "hostile",
    sign: "sword",
    name: "Adversaries",
    note: "",
  });
});

it("marks the characters or the allies, whoever of them may go", () => {
  const marked = (free) => {
    const states = (id) => (id === free ? ["free"] : ["fallen"]);
    const units = [unit("a", { states: states("a") }), unit("b", { isAlly: true, states: states("b") })];
    const { note } = lists(units, [], GM, say).friendly.find(({ divider }) => divider);
    return [bandPart("friendly", units, GM, say).note, note];
  };
  expect(marked("a")).toEqual(["choosing who acts", ""]);
  expect(marked("b")).toEqual(["", "choosing who acts"]);
  // Alone, the allies have the band.
  const alone = [unit("b", { isAlly: true, states: ["free"] })];
  expect(bandPart("friendly", alone, GM, say)).toMatchObject({ tint: "allies", note: "choosing who acts" });
});

it("leaves fights and their end to the GM", () => {
  const fights = [{ id: "x", label: 1, name: "", isActive: true }];
  expect(headerPart(running, fights, PLAYER, say)).toMatchObject({ fights: [], isGM: false, hasMenu: false });
  expect(headerPart(running, fights, GM, say)).toMatchObject({ fights, round: "Round 2", hasMenu: true });
  expect(headerPart(null, [], GM, say)).toMatchObject({ round: "", hasMenu: false });
  expect(footerPart(running, [], PLAYER, say).buttons).toEqual([]);
  expect(footerPart({ ...running, round: 0 }, [], GM, say).buttons).toEqual([]);
});
