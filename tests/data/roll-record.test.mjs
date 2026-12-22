import { describe, expect, it } from "vitest";
import {
  ACHIEVEMENT_DICE,
  MOST_WOUNDS,
  STRIKE_DICE,
  readAchievement,
  readManeuver,
  readStrike,
  recordAchievement,
  recordManeuver,
  recordStrike,
  rerollAchievement,
  rerollManeuver,
  rerollStrike,
  settleStrike,
} from "../../src/data/roll-record.mjs";
import { MAX_POOL_DICE } from "../../src/rules/dice.mjs";
import { MANEUVER_STYLES, maneuverPool, resolveManeuver } from "../../src/rules/maneuver.mjs";
import { achievementPool, resolveAchievement, resolveStrike, strikePool } from "../../src/rules/strike.mjs";

/** The same rolls in every run. */
function generator(seed) {
  let state = seed;
  return (from, to) => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return from + Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * (to - from + 1));
  };
}
const ROLLS = 500;
const facesFor = (pool, between) => pool.rolled.map(() => between(1, 6));
/** As a message comes back from the database. */
const stored = (record) => JSON.parse(JSON.stringify(record));
const target = { unit: "Scene.a.Token.b", name: "Drone", secret: true };

function randomStrike(between) {
  const pool = strikePool({
    abilityDice: between(0, 6),
    weakness: between(0, 3) === 0,
    strikeDice: between(0, 5),
    focusDice: between(0, 2),
    threatDice: between(0, 4),
    bonusDice: between(0, 2),
    edgeDice: between(0, 2),
    empowered: between(0, 1) * between(1, 3),
    resistance: between(0, 1) * between(1, 6),
    guardDice: between(0, 1) * between(1, 4),
  });
  return {
    pool,
    faces: facesFor(pool, between),
    modifier: between(-1, 3),
    scale: 2 ** between(-2, 2),
    weakened: between(0, 1) * between(1, 3),
    extraWounds: between(0, 3) === 0 ? 1 : 0,
  };
}

describe("a strike in a message", () => {
  it("reads as the rules answered when it was rolled", () => {
    const between = generator(1);
    const seen = new Set();
    for (let i = 0; i < ROLLS; i++) {
      const roll = randomStrike(between);
      const defense = between(1, 9);
      const defenseChange = between(-2, 2);
      const answer = resolveStrike({ ...roll, defense: Math.max(0, defense + defenseChange) });
      const record = stored(recordStrike({ ...target, ...roll, defenseChange }, defense));
      expect(readStrike(record)).toEqual({ ...answer, wounds: Math.min(answer.wounds, MOST_WOUNDS) });
      seen.add(answer.missed ? "missed" : answer.wounds > 1 ? "several" : answer.hit ? "hit" : answer.threatGain > 0);
    }
    expect(seen).toEqual(new Set(["missed", "several", "hit", true, false]));
  });

  it("is the same record whatever the defense, when the outcome is the same", () => {
    const pool = strikePool({ abilityDice: 3 });
    const roll = { ...target, pool, faces: [6, 1, 1], modifier: 0 };
    expect(recordStrike(roll, 4)).toEqual(recordStrike(roll, 9));
  });

  it("holds these fields and no others", () => {
    const pool = strikePool({ abilityDice: 3, guardDice: 1, resistance: 1 });
    const changes = { modifier: 1, weakened: 1, extraWounds: 1, defenseChange: 1 };
    const record = recordStrike({ ...target, pool, faces: [6], ...changes }, 4);
    expect(Object.keys(record).toSorted()).toEqual(
      [
        ...["unit", "name", "secret", "pool", "resisted", "guarded", "faces", "modifier", "scale"],
        ...["weakened", "extraWounds", "defenseChange", "outcome"],
      ].toSorted(),
    );
    expect(record.outcome).toEqual({});
    const plain = recordStrike({ ...target, pool: strikePool({ abilityDice: 1 }), faces: [6] }, 4);
    expect(Object.keys(plain)).toEqual(["unit", "name", "secret", "pool", "scale", "faces", "outcome"]);
    expect(plain.outcome).toEqual({ threatGain: 1 });
  });

  it("rolls again with everything that was fixed at the roll", () => {
    const between = generator(2);
    for (let i = 0; i < ROLLS; i++) {
      const roll = randomStrike(between);
      const defense = between(1, 9);
      const defenseChange = between(-2, 2);
      const faces = facesFor(roll.pool, between);
      const first = stored(recordStrike({ ...target, ...roll, defenseChange }, defense));
      expect(rerollStrike(first, faces, defense)).toEqual(
        recordStrike({ ...target, ...roll, defenseChange, faces }, defense),
      );
    }
  });

  it("forgets what conditions changed in the defense once it is settled, and reads the same", () => {
    const pool = strikePool({ abilityDice: 3, guardDice: 1, threatDice: 1 });
    const changes = { modifier: 1, weakened: 1, extraWounds: 1, defenseChange: 2 };
    const record = recordStrike({ ...target, pool, faces: [6, 6, 6], ...changes }, 1);
    const before = structuredClone(record);
    const { defenseChange, ...rest } = record;
    expect(defenseChange).toBe(2);
    expect(settleStrike(record)).toEqual(rest);
    expect(settleStrike(record)).not.toHaveProperty("defenseChange");
    expect(readStrike(settleStrike(record))).toEqual(readStrike(record));
    expect(record).toEqual(before);
  });

  it("stays small when a script gives absurd numbers of dice, and its outcome is that of the dice rolled", () => {
    const pool = strikePool({ abilityDice: 2, edgeDice: 999_999, guardDice: 500_000, resistance: 499_999 });
    const record = stored(recordStrike({ ...target, pool, faces: [6, 6] }, 1));
    expect(readStrike(record)).toMatchObject({ hit: true, successes: 2 });
    expect(readStrike(record).dice).toHaveLength(2 + 2 * MAX_POOL_DICE);
  });

  it("names every die that was not rolled, and why", () => {
    const pool = strikePool({ abilityDice: 2, strikeDice: 2, resistance: 1, guardDice: 2 });
    const { dice } = readStrike(stored(recordStrike({ ...target, pool, faces: [4] }, 9)));
    expect(dice.map(({ kind, voidedBy }) => [kind, voidedBy])).toEqual([
      ["ability", null],
      ["ability", "guard"],
      ["strike", "guard"],
      ["strike", "resistance"],
    ]);
  });

  it("survives a defense of 0 on a larger scale, which is infinitely many wounds", () => {
    const pool = strikePool({ abilityDice: 1 });
    const record = stored(recordStrike({ ...target, pool, faces: [6], scale: 2 }, 0));
    expect(record.outcome).toEqual({ wounds: MOST_WOUNDS });
  });

  it("refuses a pool it could not read back", () => {
    const roll = { ...target, faces: [1, 1] };
    const recording = (rolled) => () => recordStrike({ ...roll, pool: { rolled } }, 4);
    expect(recording(["strike", "ability"])).toThrow("known order");
    expect(recording(["ability", "progress"])).toThrow("known order");
  });
});

describe("an achievement in a message", () => {
  it("reads and rolls again as the rules answer", () => {
    const between = generator(3);
    const seen = new Set();
    for (let i = 0; i < ROLLS; i++) {
      const hampering = between(0, 1) === 1;
      const pool = achievementPool({
        abilityDice: between(0, 4),
        strikeDice: between(0, 4),
        focusDice: between(0, 2),
        progressDice: between(0, 4),
        bonusDice: between(0, 2),
        edgeDice: between(0, 2),
        supported: between(0, 1) === 1,
        hampering,
      });
      const roll = { pool, faces: facesFor(pool, between), modifier: between(-1, 2), hampering };
      const difficulty = between(1, 9);
      const again = facesFor(pool, between);
      const record = stored(recordAchievement({ ...target, ...roll }, difficulty));
      const answer = resolveAchievement({ ...roll, difficulty });
      expect(readAchievement(record)).toEqual(answer);
      expect(readAchievement(rerollAchievement(record, again, difficulty))).toEqual(
        resolveAchievement({ ...roll, faces: again, difficulty }),
      );
      seen.add(answer.completed ? "completed" : Math.sign(answer.progressDelta));
    }
    expect(seen).toEqual(new Set(["completed", -1, 0, 1]));
  });

  it("holds these fields and no others", () => {
    const pool = achievementPool({ abilityDice: 1 });
    const record = recordAchievement({ ...target, pool, faces: [6] }, 4);
    expect(Object.keys(record)).toEqual(["unit", "name", "pool", "modifier", "hampering", "faces", "outcome"]);
    expect(Object.keys(record.outcome)).toEqual(["completed", "progressDelta"]);
  });
});

describe("a maneuver in a message", () => {
  it("reads and rolls again as the rules answer, in every style", () => {
    const between = generator(4);
    for (let i = 0; i < ROLLS; i++) {
      const style = MANEUVER_STYLES[i % MANEUVER_STYLES.length];
      const pool = maneuverPool(between(1, 5), {
        style,
        quickened: between(0, 2),
        supported: between(0, 1) === 1,
        bonusDice: between(0, 2),
        edgeDice: between(0, 2),
      });
      const gain = Object.fromEntries([1, 2, 3, 4, 5, 6].map((face) => [face, between(0, 2)]));
      const roll = { pool, faces: facesFor(pool, between), gain, style, dazed: between(0, 2) };
      const again = facesFor(pool, between);
      const record = stored(recordManeuver(roll));
      expect(readManeuver(record)).toEqual(resolveManeuver(roll));
      expect(readManeuver(rerollManeuver(record, again))).toEqual(resolveManeuver({ ...roll, faces: again }));
    }
  });
});

it("knows the dice each roll can have", () => {
  expect(STRIKE_DICE).toEqual(["ability", "strike", "focus", "threat", "bonus", "edge", "condition"]);
  expect(ACHIEVEMENT_DICE).toEqual(["ability", "strike", "focus", "progress", "bonus", "edge"]);
});

/**
 * Budget: docs/architecture.md §6. The fields around `system` and its defaults are those Foundry 14.371's own
 * BaseChatMessage wrote for these cards when the package was made (WP-015).
 */
describe("a strike at several targets", () => {
  const id = "a1B2c3D4e5F6g7H8";
  const token = `Scene.${id}.Token.${id}`;

  function messageSize({ item, boost, pool, roll, targets }) {
    const faces = pool.rolled.map(() => 4);
    const one = recordStrike({ unit: token, name: "Sentinel Drone Alpha", secret: true, pool, faces, ...roll }, 9);
    const system = {
      ...{ state: "pending", user: id, unit: token, item, name: "Hypertech Lance of the Ancients" },
      ...{ img: "systems/animaprime-reboot/assets/icons/lance-of-light.webp", rerolls: 0, charge: 3 },
      ...{ boost, targets: Array(targets).fill(one) },
    };
    const time = 1798000000000;
    const versions = { coreVersion: "14.371", systemId: "animaprime-reboot", systemVersion: "0.1.0" };
    const origin = { compendiumSource: null, duplicateSource: null, exportSource: null };
    const message = {
      ...{ _id: id, type: "strike", system, style: 0, author: id, timestamp: time, flavor: "", title: "" },
      ...{ content: "", speaker: { scene: id, actor: id, token: id, alias: "Kaien Arashi" }, whisper: [] },
      ...{ blind: false, rolls: [], sound: null, emote: false, flags: {} },
      _stats: { ...origin, ...versions, createdTime: time, modifiedTime: time, lastModifiedBy: id },
    };
    return new TextEncoder().encode(JSON.stringify(message)).length;
  }

  const own = `Actor.${id}.Item.${id}`;

  it("stays under 2 kB in ordinary play, up to 5 targets", () => {
    const pool = strikePool({ abilityDice: 4, strikeDice: 2, threatDice: 2 });
    for (const item of [own, `${token}.${own}`]) {
      expect(messageSize({ item, boost: null, pool, targets: 5 })).toBeLessThanOrEqual(2000);
    }
  });

  it("takes about 2 kB for 3 targets with a boost and everything at once", () => {
    const pool = strikePool({
      ...{ abilityDice: 4, strikeDice: 3, focusDice: 1, threatDice: 3, bonusDice: 1, edgeDice: 1, empowered: 1 },
      ...{ resistance: 2, guardDice: 1 },
    });
    const roll = { modifier: 1, scale: 0.5, weakened: 1, extraWounds: 1, defenseChange: 2 };
    const boost = { item: own, name: "Overcharged Capacitors" };
    expect(messageSize({ item: own, boost, pool, roll, targets: 3 })).toBeLessThanOrEqual(2050);
  });
});
