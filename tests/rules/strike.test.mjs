import { describe, expect, it } from "vitest";
import { MAX_LISTED_DICE, MAX_POOL_DICE } from "../../src/rules/dice.mjs";
import {
  DIE_KINDS,
  VOID_REASONS,
  achievementPool,
  diceBudget,
  diceOfThreat,
  effectiveDefense,
  isWithinBudget,
  powerScaleFactor,
  resistanceAgainst,
  resolveAchievement,
  resolveStrike,
  strikePool,
} from "../../src/rules/strike.mjs";

// Expected values are traced by hand through reference/legacy-v11/src/dice-rolls/, cited as
//   AR = attack-roll.js · DR = dice-rolls.js
// and, for what is applied afterwards, reference/legacy-v11/src/AnimaPrime.js (AP).
// Unless a case says otherwise a 3+ is a success (DR:314) and the defense is out of reach.

/** Rolls a strike pool with the given faces. */
const strike = (pool, faces, options) => resolveStrike({ pool: strikePool(pool), faces, defense: 20, ...options });

/** Rolls an achievement pool with the given faces. */
const achieve = (pool, faces, options) =>
  resolveAchievement({
    pool: achievementPool(pool),
    faces,
    difficulty: 20,
    hampering: pool.hampering,
    ...options,
  });

const voided = (result) => result.dice.map((die) => die.voidedBy);
const gains = (result) => result.dice.map((die) => die.gains);

/** What a pool says of guard dice and of the maximum when neither plays a part. */
const NOTHING_ELSE = { guarded: [], cut: 0 };

describe("strikePool (rules-spec §4, Pool)", () => {
  it("lists the dice in roll order", () => {
    // AR:196, DR:252-259
    const pool = strikePool({
      abilityDice: 2,
      strikeDice: 1,
      focusDice: 1,
      threatDice: 2,
      bonusDice: 1,
      empowered: true,
    });
    expect(pool.rolled).toEqual(["ability", "ability", "strike", "focus", "threat", "threat", "bonus", "condition"]);
    expect(pool.resisted).toEqual([]);
  });

  it("doubles the ability dice, and only those, against a weakness", () => {
    // AR:164
    const pool = strikePool({ abilityDice: 3, weakness: true, strikeDice: 1, threatDice: 1 });
    expect(pool.rolled).toEqual([...Array(6).fill("ability"), "strike", "threat"]);
  });

  it("removes resisted dice from the end", () => {
    // AR:196, DR:289
    const all = { abilityDice: 1, strikeDice: 1, focusDice: 1, threatDice: 1, bonusDice: 1, empowered: true };
    expect(strikePool({ ...all, resistance: 2 })).toEqual({
      rolled: ["ability", "strike", "focus", "threat"],
      resisted: ["bonus", "condition"],
      ...NOTHING_ELSE,
    });
    expect(strikePool({ ...all, resistance: 5 })).toEqual({
      rolled: ["ability"],
      resisted: ["strike", "focus", "threat", "bonus", "condition"],
      ...NOTHING_ELSE,
    });
  });

  it("rolls nothing when the resistance equals the pool", () => {
    // AR:196 builds "0d6"
    expect(strikePool({ abilityDice: 1, strikeDice: 1, resistance: 2 })).toEqual({
      rolled: [],
      resisted: ["ability", "strike"],
      ...NOTHING_ELSE,
    });
  });

  it("rolls nothing when the resistance is larger than the pool", () => {
    // Differs from the legacy system, which builds "-1d6" here (AR:196). See the Result of WP-010.
    expect(strikePool({ abilityDice: 3, resistance: 4 })).toEqual({
      rolled: [],
      resisted: ["ability", "ability", "ability"],
      ...NOTHING_ELSE,
    });
  });
});

describe("strikePool: edge and guard dice, and what scripts change (WP-024)", () => {
  const all = {
    abilityDice: 2,
    strikeDice: 1,
    focusDice: 1,
    threatDice: 1,
    bonusDice: 1,
    edgeDice: 2,
    empowered: true,
  };

  it("rolls edge dice after the bonus dice", () => {
    expect(strikePool(all).rolled.slice(4)).toEqual(["threat", "bonus", "edge", "edge", "condition"]);
  });

  it("takes guard dice from the end, after what resistance took", () => {
    expect(strikePool({ ...all, resistance: 2, guardDice: 3 })).toEqual({
      rolled: ["ability", "ability", "strike", "focus"],
      guarded: ["threat", "bonus", "edge"],
      resisted: ["edge", "condition"],
      cut: 0,
    });
    expect(strikePool({ abilityDice: 3, resistance: 1, guardDice: 9 })).toEqual({
      ...{ rolled: [], guarded: ["ability", "ability"], resisted: ["ability"], cut: 0 },
    });
  });

  it("ignores points of resistance, not of guard", () => {
    const pool = (ignoredResistance) =>
      strikePool({ abilityDice: 5, resistance: 2, guardDice: 1, ignoredResistance }).rolled.length;
    expect([0, 1, 2, 99].map(pool)).toEqual([2, 3, 4, 4]);
  });

  it("multiplies the ability dice by the larger of weakness and the script's factor", () => {
    const ability = (abilityFactor, weakness) => strikePool({ abilityDice: 2, abilityFactor, weakness }).rolled.length;
    expect([ability(1, false), ability(1, true), ability(2, true), ability(3, true), ability(3, false)]).toEqual([
      ...[2, 4, 4, 6, 6],
    ]);
  });

  it("rolls no more than the maximum, and says how many were left out", () => {
    const pool = strikePool({ abilityDice: 9, abilityFactor: 99, threatDice: 5 });
    expect([pool.rolled.length, pool.cut]).toEqual([MAX_POOL_DICE, 9 * 99 + 5 - MAX_POOL_DICE]);
    // What resistance and guard remove comes first: they do not lower a pool that is still at the maximum.
    const resisted = strikePool({ abilityDice: 210, resistance: 5, guardDice: 4 });
    expect([resisted.rolled.length, resisted.cut, resisted.guarded.length]).toEqual([MAX_POOL_DICE, 1, 4]);
    expect(strikePool({ abilityDice: MAX_POOL_DICE }).cut).toBe(0);
    expect(strikePool({ abilityDice: 1, edgeDice: 999_999 }).rolled).toHaveLength(MAX_POOL_DICE);
  });

  it("lists no more removed dice than the maximum, and still counts them all", () => {
    const pool = strikePool({ abilityDice: 2, edgeDice: 999_999, guardDice: 600_000, resistance: 399_999 });
    expect(pool.rolled).toEqual(["ability", "ability"]);
    expect([pool.guarded.length, pool.resisted.length, pool.cut]).toEqual([MAX_POOL_DICE, MAX_POOL_DICE, 0]);
    const full = strikePool({ abilityDice: 1000, guardDice: 300, resistance: 300 });
    expect(full.rolled.length + full.guarded.length + full.resisted.length).toBe(MAX_LISTED_DICE);
    const most = strikePool({
      abilityDice: 1 + 2 * MAX_POOL_DICE,
      guardDice: MAX_POOL_DICE,
      resistance: MAX_POOL_DICE,
    });
    expect([most.rolled, most.guarded, most.resisted].map((dice) => dice.length)).toEqual([1, 200, 200]);
  });

  it("takes the strength of empowered", () => {
    expect(strikePool({ abilityDice: 1, empowered: 3 }).rolled).toEqual(["ability", ...Array(3).fill("condition")]);
  });

  it("names every kind of die and every reason a die does not count", () => {
    const pool = strikePool({ ...all, resistance: 1, guardDice: 1 });
    const kinds = [...pool.rolled, ...achievementPool({ abilityDice: 0, progressDice: 1 }).rolled, "condition"];
    expect(new Set(kinds)).toEqual(new Set(DIE_KINDS));
    const faces = pool.rolled.map(() => 6);
    const { dice } = resolveStrike({ pool, faces, defense: 99, scale: 0.5, weakened: true });
    expect(new Set(dice.map((die) => die.voidedBy))).toEqual(new Set([null, ...VOID_REASONS]));
  });
});

describe("resolveStrike: guard, strengths and wounds from scripts (WP-024)", () => {
  it("shows guarded dice as never rolled, before the resisted ones", () => {
    const { dice, threatGain } = strike({ abilityDice: 3, resistance: 1, guardDice: 1 }, [6]);
    expect(dice.map(({ face, voidedBy }) => [face, voidedBy])).toEqual([
      ...[
        [6, null],
        [null, "guard"],
        [null, "resistance"],
      ],
    ]);
    expect(threatGain).toBe(1);
  });

  it("loses as many successes as weakened is strong, never below 0", () => {
    const left = (weakened) => strike({ abilityDice: 3 }, [3, 3, 3], { weakened });
    expect([false, true, 1, 2, 3, 9].map((weakened) => left(weakened).successes)).toEqual([3, 2, 2, 1, 0, 0]);
    expect(left(2).dice.map((die) => die.voidedBy)).toEqual([null, "weakened", "weakened"]);
    expect(left(9)).toMatchObject({ missed: true, threatGain: 0 });
  });

  it("adds a script's wounds to a hit only", () => {
    const wounds = (faces, options) => strike({ abilityDice: 4 }, faces, { extraWounds: 2, ...options }).wounds;
    expect(wounds([3, 3, 3, 3], { defense: 3 })).toBe(3);
    expect(wounds([3, 3, 3, 3], { defense: 3, scale: 2 })).toBe(4);
    expect(wounds([3, 3, 3, 3], { defense: 4 })).toBe(0);
  });
});

describe("dice budget (rules-spec §4: strike dice up to the SDL, focus dice up to 2, shared across targets)", () => {
  it("limits strike dice to what the owner has and to the SDL", () => {
    // AR:125
    expect(diceBudget({ type: "adversity", strikeDice: 5 }, 3).strikeDice).toBe(3);
    expect(diceBudget({ type: "adversity", strikeDice: 1 }, 3).strikeDice).toBe(1);
  });

  it("limits focus dice to what the owner has and to two", () => {
    // AR:126
    expect(diceBudget({ type: "character", focusDice: 4 }, 3).focusDice).toBe(2);
    expect(diceBudget({ type: "character", focusDice: 1 }, 3).focusDice).toBe(1);
  });

  it("gives focus dice to characters only", () => {
    // dialog-itemroll.hbs:121
    expect(diceBudget({ type: "vehicle", focusDice: 2 }, 3).focusDice).toBe(0);
  });

  it("is shared by all targets", () => {
    // dialog-itemroll.hbs:60-73
    const budget = { strikeDice: 3, focusDice: 2 };
    expect(isWithinBudget([{ strikeDice: 2, focusDice: 1 }, { strikeDice: 1, focusDice: 1 }, {}], budget)).toBe(true);
    expect(isWithinBudget([{ strikeDice: 2 }, { strikeDice: 2 }], budget)).toBe(false);
    expect(isWithinBudget([{ focusDice: 2 }, { focusDice: 1 }], budget)).toBe(false);
  });

  it("refuses counts no dialog can produce", () => {
    const budget = { strikeDice: 3, focusDice: 2 };
    expect(isWithinBudget([{ strikeDice: 5 }, { strikeDice: -2 }], budget)).toBe(false);
    expect(isWithinBudget([{ strikeDice: 0.5 }], budget)).toBe(false);
    expect(isWithinBudget([{ strikeDice: NaN }], budget)).toBe(false);
  });
});

describe("resistanceAgainst (rules-spec §4, Resistance)", () => {
  // AR:156-159
  const resistances = [
    { name: "Fire", rating: 2 },
    { name: "Physical", rating: 1 },
  ];

  it("matches the resistance's name inside the damage type, ignoring case", () => {
    // legacy behaviour, see Q12
    expect(resistanceAgainst("hellFIRE", resistances)).toBe(2);
    expect(resistanceAgainst("physical", resistances)).toBe(1);
    expect(resistanceAgainst("ice", resistances)).toBe(0);
    expect(resistanceAgainst("fir", resistances)).toBe(0);
  });

  it("uses only the first of several matches", () => {
    expect(resistanceAgainst("physical fire", resistances)).toBe(2);
  });
});

describe("resolveStrike", () => {
  describe("outcome (rules-spec §4)", () => {
    it("hits when the total beats the defense, not when it equals it", () => {
      // legacy behaviour, see Q4 — AR:288-289: 2 successes + 1 against 3, then against 2
      expect(strike({ abilityDice: 2 }, [3, 6], { modifier: 1, defense: 3 })).toMatchObject({
        hit: false,
        total: 3,
        wounds: 0,
        threatGain: 2,
      });
      expect(strike({ abilityDice: 2 }, [3, 6], { modifier: 1, defense: 2 })).toMatchObject({
        hit: true,
        total: 3,
        wounds: 1,
        threatGain: 0,
      });
    });

    it("counts threat, bonus and condition dice towards the hit", () => {
      const pool = { abilityDice: 1, threatDice: 1, bonusDice: 1, empowered: true };
      expect(strike(pool, [3, 3, 3, 3], { defense: 3 })).toMatchObject({ hit: true, successes: 4 });
    });

    it("is not a miss when the modifier alone hits", () => {
      expect(strike({ abilityDice: 1 }, [1], { modifier: 2, defense: 1 })).toMatchObject({
        hit: true,
        missed: false,
        successes: 0,
        wounds: 1,
      });
    });

    it("deals one wound at equal power scale, however large the total", () => {
      // AR:284, 291
      expect(strike({ abilityDice: 4 }, [3, 3, 3, 3], { defense: 1 }).wounds).toBe(1);
    });

    it("counts a minus in the roll notation as no modifier", () => {
      // AR:113-115 reads the modifier only when the notation contains a "+"
      expect(strike({ abilityDice: 3 }, [3, 3, 3], { modifier: -1, defense: 2 })).toMatchObject({
        hit: true,
        modifier: 0,
        total: 3,
      });
    });

    it("asks for nothing about conditions on a hit", () => {
      // legacy behaviour, see Q3 — AP:294 clears the local collection only
      expect(Object.keys(strike({ abilityDice: 1 }, [3], { defense: 0 })).sort()).toEqual(
        "dice hit missed modifier scaleBonus successes threatGain total wounds".split(" ").sort(),
      );
    });

    it("rejects a roll with the wrong number of dice", () => {
      expect(() => strike({ abilityDice: 2 }, [3])).toThrow();
      expect(() => strike({ abilityDice: 2, resistance: 1 }, [3, 3])).toThrow();
    });
  });

  describe("threat gain (rules-spec §4)", () => {
    it("counts natural dice only", () => {
      // DR:323-333: ability, strike and focus succeed, and so do threat, bonus and condition
      const pool = { abilityDice: 3, strikeDice: 1, focusDice: 1, threatDice: 1, bonusDice: 1, empowered: true };
      const result = strike(pool, [3, 1, 2, 4, 5, 6, 6, 6]);
      expect(result).toMatchObject({ successes: 6, threatGain: 3 });
      expect(gains(result)).toEqual([true, false, false, true, true, false, false, false]);
    });

    it("is capped at the ability dice plus one, not counting the modifier", () => {
      // DR:337: 4 natural successes, cap 1 + 1
      expect(strike({ abilityDice: 1, strikeDice: 3 }, [3, 3, 3, 3], { modifier: 2 })).toMatchObject({
        successes: 4,
        total: 6,
        threatGain: 2,
      });
    });

    it("has its cap raised by a weakness", () => {
      // AR:164, DR:337: 2 ability dice become 4, so 6 natural successes give 4 + 1
      const pool = { abilityDice: 2, strikeDice: 2 };
      expect(strike(pool, [3, 3, 3, 3]).threatGain).toBe(3);
      expect(strike({ ...pool, weakness: true }, [3, 3, 3, 3, 3, 3]).threatGain).toBe(5);
    });

    it("is zero when every success came from other dice", () => {
      expect(strike({ abilityDice: 1, threatDice: 2 }, [1, 5, 5])).toMatchObject({
        successes: 2,
        threatGain: 0,
        missed: false,
      });
    });
  });

  describe("resistance (rules-spec §4)", () => {
    it("shows the removed dice without a face", () => {
      // DR:289, 299-301: natural successes 3, cap 2
      const pool = { abilityDice: 1, strikeDice: 1, focusDice: 1, threatDice: 1, bonusDice: 1, empowered: true };
      const result = strike({ ...pool, resistance: 2 }, [3, 3, 3, 3]);
      expect(result).toMatchObject({ successes: 4, threatGain: 2 });
      expect(result.dice.slice(4)).toEqual([
        { kind: "bonus", face: null, success: false, voidedBy: "resistance", gains: false },
        { kind: "condition", face: null, success: false, voidedBy: "resistance", gains: false },
      ]);
    });

    it("reaches the natural dice once the others are gone", () => {
      // 1 ability die left of 2: 1 success, cap 1 + 1
      expect(strike({ abilityDice: 2, threatDice: 1, resistance: 2 }, [5])).toMatchObject({
        successes: 1,
        threatGain: 1,
      });
    });

    it("leaves the modifier when it takes the whole pool", () => {
      // AR:196, 288: no faces, DR:310-318 counts 0, the modifier alone can still hit
      const pool = { abilityDice: 2, strikeDice: 1, resistance: 3 };
      expect(strike(pool, [], { modifier: 2, defense: 1 })).toMatchObject({ hit: true, successes: 0, total: 2 });
      expect(strike(pool, [], { modifier: 1, defense: 1 })).toMatchObject({ hit: false, missed: true, threatGain: 0 });
    });

    it("behaves the same when it is larger than the pool", () => {
      expect(strike({ abilityDice: 2, resistance: 5 }, [], { modifier: 1 })).toMatchObject({
        hit: false,
        missed: true,
        successes: 0,
        threatGain: 0,
      });
    });
  });

  describe("weakened (rules-spec §4, §6)", () => {
    const weakened = true;

    it("loses one success, and never goes below zero", () => {
      // AR:226, DR:317
      expect(strike({ abilityDice: 3 }, [3, 3, 3], { weakened }).successes).toBe(2);
      expect(strike({ abilityDice: 2 }, [1, 2], { weakened })).toMatchObject({ successes: 0, threatGain: 0 });
      expect(voided(strike({ abilityDice: 2 }, [1, 2], { weakened }))).toEqual([null, null]);
    });

    it("can turn a hit into a failure", () => {
      expect(strike({ abilityDice: 3 }, [3, 3, 3], { defense: 2 }).hit).toBe(true);
      expect(strike({ abilityDice: 3 }, [3, 3, 3], { defense: 2, weakened }).hit).toBe(false);
    });

    it("voids the last success in the pool, so natural dice go last", () => {
      // DR:281-287: the threat die at index 1 is voided, the ability die still gains
      const result = strike({ abilityDice: 1, threatDice: 2 }, [5, 5, 1], { weakened });
      expect(result).toMatchObject({ successes: 1, threatGain: 1 });
      expect(voided(result)).toEqual([null, "weakened", null]);
    });

    it("skips the dice that resistance removed", () => {
      // DR:281 starts below the resisted dice: the strike die at index 1 is the last one rolled
      const result = strike({ abilityDice: 1, strikeDice: 1, threatDice: 1, resistance: 1 }, [5, 5], { weakened });
      expect(result).toMatchObject({ successes: 1, threatGain: 1 });
      expect(voided(result)).toEqual([null, "weakened", "resistance"]);
    });

    // Decided by the owner, see Q13: a voided success never causes threat. The legacy system let it, depending on
    // the die that came next.
    it("misses and gains no threat when its only success is voided, whatever die follows", () => {
      const miss = { hit: false, missed: true, successes: 0, threatGain: 0 };
      expect(strike({ abilityDice: 1 }, [5], { weakened })).toMatchObject(miss);
      expect(strike({ abilityDice: 2 }, [5, 1], { weakened })).toMatchObject(miss);
      expect(strike({ abilityDice: 2 }, [1, 5], { weakened })).toMatchObject(miss);
      expect(strike({ abilityDice: 1, strikeDice: 1 }, [5, 1], { weakened })).toMatchObject(miss);
      expect(strike({ abilityDice: 1, focusDice: 1 }, [5, 1], { weakened })).toMatchObject(miss);
      expect(strike({ abilityDice: 1, threatDice: 1 }, [5, 1], { weakened })).toMatchObject(miss);
    });

    it("gains threat from the successes it has left", () => {
      // The owner's own case, see Q13: ability dice 5, 5, 1 at equal scale, no hit: 1 threat (legacy: 2)
      const result = strike({ abilityDice: 3 }, [5, 5, 1], { weakened });
      expect(result).toMatchObject({ hit: false, missed: false, successes: 1, threatGain: 1 });
      expect(voided(result)).toEqual([null, "weakened", null]);
      expect(gains(result)).toEqual([true, false, false]);
    });
  });

  describe("power scale (rules-spec §4)", () => {
    it("doubles per step above the target and halves per step below", () => {
      // AR:222
      expect([powerScaleFactor(0, 0), powerScaleFactor(1, 0), powerScaleFactor(3, 1)]).toEqual([1, 2, 4]);
      expect([powerScaleFactor(0, 1), powerScaleFactor(-1, 1)]).toEqual([0.5, 0.25]);
    });

    it("goes by the difference alone, for each pair of units (Q36)", () => {
      // The owner's two fights: a party (0) with an ally (1) against a colossus (1); corvettes (1) against a battleship (2).
      const successesToWound = (owner, target) => {
        const scale = powerScaleFactor(owner, target);
        let count = 1;
        while (!strike({ abilityDice: count }, Array(count).fill(3), { defense: 5, scale }).hit) count++;
        return count;
      };
      const [party, ally, colossus] = [0, 1, 1];
      expect(successesToWound(party, colossus)).toBe(12);
      expect(successesToWound(ally, colossus)).toBe(6);
      expect(successesToWound(colossus, ally)).toBe(6);
      expect(successesToWound(colossus, party)).toBe(3);

      const [corvette, battleship] = [1, 2];
      expect(successesToWound(corvette, battleship)).toBe(12);
      expect(successesToWound(battleship, corvette)).toBe(3);
    });

    describe("above the target", () => {
      it("multiplies successes, modifier and threat", () => {
        // AR:231-237, DR:335: 1 success and +1 become 2 and 2; threat 1 x 2, cap (2 + 1) x 2
        expect(strike({ abilityDice: 2 }, [3, 1], { modifier: 1, defense: 5, scale: 2 })).toMatchObject({
          hit: false,
          successes: 2,
          modifier: 2,
          total: 4,
          scaleBonus: 2,
          threatGain: 2,
        });
      });

      it("multiplies the threat cap", () => {
        // DR:335-337: 4 natural successes x 2 = 8, cap (1 + 1) x 2
        expect(strike({ abilityDice: 1, strikeDice: 3 }, [3, 3, 3, 3], { scale: 2 }).threatGain).toBe(4);
      });

      it("deals a wound per time the total contains the defense", () => {
        // AR:291: total 3 x 2 + 1 x 2 = 8
        const wounds = (defense) => strike({ abilityDice: 3 }, [3, 4, 5], { modifier: 1, scale: 2, defense }).wounds;
        expect([wounds(2), wounds(3), wounds(4), wounds(5), wounds(7)]).toEqual([4, 2, 2, 1, 1]);
        expect(wounds(8)).toBe(0); // no hit
      });

      it("takes the weakened success before multiplying", () => {
        // AR:226, 231: (2 - 1) x 2; 1 natural success left x 2
        expect(strike({ abilityDice: 2 }, [3, 3], { weakened: true, scale: 2 })).toMatchObject({
          successes: 2,
          threatGain: 2,
        });
      });

      it("has no finite number of wounds against a defense of zero", () => {
        // AR:291 divides by zero; the caller must not store this
        expect(strike({ abilityDice: 1 }, [3], { scale: 2, defense: 0 }).wounds).toBe(Infinity);
      });
    });

    describe("below the target", () => {
      const scale = 0.5;

      it("halves successes and modifier separately, rounding down", () => {
        // AR:231-232: floor(3 / 2) + floor(3 / 2)
        expect(strike({ abilityDice: 3 }, [3, 3, 3], { modifier: 3, scale })).toMatchObject({
          successes: 1,
          modifier: 1,
          total: 2,
          scaleBonus: 0,
        });
      });

      it("takes the lost successes from the end of the pool", () => {
        // DR:261-278: 4 successes, 2 lost: threat first, then strike; 2 ability dice gain, cap floor((2 + 1) x 0.5) = 1
        const result = strike({ abilityDice: 2, strikeDice: 1, threatDice: 2 }, [4, 4, 4, 4, 1], { scale });
        expect(voided(result)).toEqual([null, null, "scale", "scale", null]);
        expect(result).toMatchObject({ successes: 2, threatGain: 1 });
      });

      it("does not halve the threat itself, only its cap", () => {
        // DR:335 applies above 1 only: 2 successes left (ability), 5 ability dice, cap floor(6 x 0.5) = 3
        const result = strike({ abilityDice: 5, threatDice: 2 }, [4, 4, 1, 1, 1, 4, 4], { scale });
        expect(result).toMatchObject({ successes: 2, threatGain: 2 });
      });

      it("does not lower the threat cap by the ability dice it takes", () => {
        // Decided by the owner, see Q16. 4 successes, 2 left, cap floor((4 + 1) x 0.5) = 2 (legacy: 1)
        expect(strike({ abilityDice: 4 }, [3, 3, 3, 3], { scale })).toMatchObject({ successes: 2, threatGain: 2 });
        // a quarter: 1 left, cap floor((4 + 1) x 0.25) = 1 (legacy: 0)
        expect(strike({ abilityDice: 4 }, [3, 3, 3, 3], { scale: 0.25 })).toMatchObject({
          successes: 1,
          threatGain: 1,
        });
      });

      it("still scales the threat cap itself", () => {
        // 6 successes, 3 left, all natural, cap floor((2 + 1) x 0.5) = 1
        expect(strike({ abilityDice: 2, strikeDice: 4 }, [3, 3, 3, 3, 3, 3], { scale })).toMatchObject({
          successes: 3,
          threatGain: 1,
        });
      });

      it("causes at least 1 threat while a natural success is left", () => {
        // Decided by the owner, see Q25: the cap is floor((2 + 1) x 0.25) = 0 (legacy: no threat)
        const quarter = { scale: 0.25 };
        const four = strike({ abilityDice: 2, strikeDice: 2 }, [3, 3, 3, 3], quarter);
        expect(four).toMatchObject({ hit: false, missed: false, successes: 1, threatGain: 1 });
        // the resistance took every ability die, so only a strike die is left: floor((0 + 1) x 0.5) = 0
        const pool = strikePool({ abilityDice: 0, strikeDice: 2 });
        expect(resolveStrike({ pool, faces: [3, 3], defense: 9, scale })).toMatchObject({
          successes: 1,
          threatGain: 1,
        });
        // the success left is on a threat die, which causes no threat
        const none = strike({ abilityDice: 2, threatDice: 4 }, [1, 1, 3, 3, 3, 3], quarter);
        expect(none).toMatchObject({ successes: 1, missed: false, threatGain: 0 });
        // a hit causes none either
        expect(strike({ abilityDice: 4 }, [3, 3, 3, 3], { ...quarter, defense: 0 })).toMatchObject({
          hit: true,
          threatGain: 0,
        });
      });

      it("takes its share of what weakened leaves, never the same die", () => {
        // 5 successes: weakened takes the last, then half of 4 go: 2 left, cap floor((5 + 1) x 0.5) = 3
        const result = strike({ abilityDice: 5 }, [4, 4, 4, 4, 4], { weakened: true, scale });
        expect(voided(result)).toEqual([null, null, "scale", "scale", "weakened"]);
        expect(result).toMatchObject({ successes: 2, threatGain: 2 });
        // 2 successes: weakened takes one, floor(1 x 0.5) = 0 leaves none: a miss, so no threat (legacy: 1)
        const miss = strike({ abilityDice: 3 }, [4, 4, 1], { weakened: true, scale });
        expect(voided(miss)).toEqual(["scale", "weakened", null]);
        expect(miss).toMatchObject({ successes: 0, missed: true, threatGain: 0 });
      });

      it("deals one wound on a hit, however large the total", () => {
        // AR:284, 291: 8 successes x 0.5 = 4 against 2
        const faces = Array(8).fill(3);
        expect(strike({ abilityDice: 8 }, faces, { scale, defense: 2 })).toMatchObject({
          hit: true,
          total: 4,
          wounds: 1,
        });
      });

      it("takes successes from the dice left after resistance", () => {
        // The legacy roller throws here (DR:270-272 reads past the rolled dice), so no strike is ever posted.
        // This follows rules-spec §4: 2 successes, 1 lost, cap floor((2 + 1) x 0.5).
        const result = strike({ abilityDice: 2, threatDice: 2, resistance: 1 }, [4, 4, 1], { scale });
        expect(voided(result)).toEqual([null, "scale", null, "resistance"]);
        expect(result).toMatchObject({ successes: 1, threatGain: 1 });
      });
    });
  });
});

describe("resolveStrike, over every small pool", () => {
  const cases = [];
  for (const abilityDice of [0, 1, 2, 3])
    for (const strikeDice of [0, 1, 2])
      for (const threatDice of [0, 1, 2])
        for (const resistance of [0, 1, 3]) {
          const pool = strikePool({ abilityDice, strikeDice, threatDice, resistance });
          for (let bits = 0; bits < 2 ** pool.rolled.length; bits++) {
            const faces = pool.rolled.map((_, i) => ((bits >> i) & 1 ? 3 : 2));
            for (const weakened of [false, true])
              for (const scale of [0.25, 0.5, 1, 2, 4]) cases.push({ pool, faces, weakened, scale, defense: 99 });
          }
        }
  const failing = (holds) => cases.filter((input) => !holds(resolveStrike(input), input));

  it("never causes threat without a success left", () => {
    expect(failing(({ successes, threatGain }) => successes > 0 || threatGain === 0)).toEqual([]);
  });

  it("causes threat exactly when a natural success is left unvoided (Q25)", () => {
    expect(failing(({ dice, threatGain }) => threatGain > 0 === dice.some((die) => die.gains))).toEqual([]);
  });

  it("voids exactly the successes it does not count, up to equal scale", () => {
    const unvoided = ({ dice }) => dice.filter((die) => die.success && !die.voidedBy).length;
    expect(failing((result, { scale }) => scale > 1 || unvoided(result) === result.successes)).toEqual([]);
  });

  it("tells which dice its threat comes from: natural successes, no more than the cap lets count, none after a hit", () => {
    const giving = (input, faces, more = {}) => {
      const result = resolveStrike({ pool: strikePool(input), faces, defense: 99, ...more });
      const dice = diceOfThreat(result, more.scale);
      return [result.threatGain, result.dice.map((die) => dice.has(die))];
    };
    expect(giving({ abilityDice: 1, threatDice: 2 }, [4, 3, 1])).toEqual([1, [true, false, false]]);
    expect(giving({ abilityDice: 1, strikeDice: 3 }, [6, 6, 1, 6])).toEqual([2, [true, true, false, false]]);
    expect(giving({ abilityDice: 3 }, [6, 6, 1], { scale: 2 })).toEqual([4, [true, true, false]]);
    expect(giving({ abilityDice: 3 }, [6, 6, 1], { scale: 1 / 2 })).toEqual([1, [true, false, false]]);
    expect(giving({ abilityDice: 2 }, [6, 6], { defense: 1 })).toEqual([0, [false, false]]);
  });

  it("gains only from unvoided successes on natural dice", () => {
    const natural = ["ability", "strike", "focus"];
    expect(
      failing(({ dice }) =>
        dice.every((die) => die.gains === (die.success && !die.voidedBy && natural.includes(die.kind))),
      ),
    ).toEqual([]);
  });
});

describe("effectiveDefense (rules-spec §6)", () => {
  it("adds two when shielded", () => {
    // AP:561-571
    expect(effectiveDefense(5)).toBe(5);
    expect(effectiveDefense(5, { shielded: true })).toBe(7);
  });

  it("takes two when unguarded, and both add up", () => {
    expect(effectiveDefense(5, { unguarded: true })).toBe(3);
    expect(effectiveDefense(5, { shielded: true, unguarded: true })).toBe(5);
  });

  it("takes the strength of each, and is never below 0", () => {
    expect(effectiveDefense(5, { shielded: 4, unguarded: 1 })).toBe(8);
    expect(effectiveDefense(1, { unguarded: true })).toBe(0);
  });
});

describe("achievementPool (rules-spec §5)", () => {
  it("rolls progress dice in place of threat", () => {
    // AR:108, 196
    const pool = achievementPool({ abilityDice: 1, strikeDice: 1, focusDice: 1, progressDice: 2, bonusDice: 1 });
    expect(pool).toEqual({
      rolled: ["ability", "strike", "focus", "progress", "progress", "bonus"],
      resisted: [],
      ...NOTHING_ELSE,
    });
  });

  it("adds one bonus die when supported", () => {
    // AR:178-179
    expect(achievementPool({ abilityDice: 1, supported: true }).rolled).toEqual(["ability", "bonus"]);
    expect(achievementPool({ abilityDice: 1, bonusDice: 1, supported: true }).rolled).toEqual([
      "ability",
      "bonus",
      "bonus",
    ]);
  });

  it("adds edge dice last, and as many as supported is strong", () => {
    expect(achievementPool({ abilityDice: 1, supported: 2, edgeDice: 1 }).rolled).toEqual([
      ...["ability", "bonus", "bonus", "edge"],
    ]);
  });

  it("rolls no more than the maximum either", () => {
    const pool = achievementPool({ abilityDice: 1, progressDice: 300 });
    expect([pool.rolled.length, pool.cut]).toEqual([MAX_POOL_DICE, 301 - MAX_POOL_DICE]);
  });

  it("rolls natural dice only when hampering, without any bonus or edge die (Q38)", () => {
    // AR:211-217
    const pool = {
      abilityDice: 1,
      strikeDice: 1,
      focusDice: 1,
      progressDice: 3,
      bonusDice: 2,
      edgeDice: 2,
      supported: 3,
    };
    expect(achievementPool({ ...pool, hampering: true }).rolled).toEqual(["ability", "strike", "focus"]);
  });

  it("ignores what only concerns strikes: weakness, resistance and empowered", () => {
    // AR:22; dialog-itemroll.hbs:172 offers neither weakness nor damage type
    const pool = achievementPool({ abilityDice: 2, weakness: true, resistance: 1, empowered: true });
    expect(pool).toEqual({ rolled: ["ability", "ability"], resisted: [], ...NOTHING_ELSE });
  });
});

describe("resolveAchievement (rules-spec §5)", () => {
  it("completes when the total reaches the difficulty", () => {
    // legacy behaviour, see Q4 — AR:240: total 3 against difficulty 3 - 1, then 4 - 1
    expect(achieve({ abilityDice: 2 }, [3, 3], { modifier: 1, difficulty: 3 })).toMatchObject({
      completed: true,
      total: 3,
      progressDelta: 0,
    });
    expect(achieve({ abilityDice: 2 }, [3, 3], { modifier: 1, difficulty: 4 })).toMatchObject({
      completed: false,
      total: 3,
      progressDelta: 2,
    });
  });

  it("counts a minus in the roll notation as no modifier", () => {
    // AR:113-115
    expect(achieve({ abilityDice: 2 }, [3, 3], { modifier: -1, difficulty: 2 })).toMatchObject({
      completed: true,
      modifier: 0,
      total: 2,
    });
  });

  it("counts progress and bonus dice towards completion but not towards progress", () => {
    const pool = { abilityDice: 1, progressDice: 1, supported: true };
    expect(achieve(pool, [3, 3, 3], { difficulty: 3 }).completed).toBe(true);
    const short = achieve(pool, [3, 3, 3], { difficulty: 4 });
    expect(short).toMatchObject({ completed: false, successes: 3, progressDelta: 1 });
    expect(gains(short)).toEqual([true, false, false]);
  });

  it("caps the progress at the ability dice plus one", () => {
    // DR:337: 4 natural successes, cap 1 + 1
    expect(achieve({ abilityDice: 1, strikeDice: 3 }, [3, 3, 3, 3]).progressDelta).toBe(2);
  });

  it("ignores power scale and weakened", () => {
    // AR:22-23, 221-222
    const result = achieve({ abilityDice: 2 }, [3, 3], { scale: 2, weakened: true });
    expect(result).toMatchObject({ successes: 2, progressDelta: 2 });
    expect(voided(result)).toEqual([null, null]);
  });

  describe("hampering", () => {
    const pool = { abilityDice: 2, strikeDice: 1, hampering: true };

    it("never completes the goal, whatever the total", () => {
      // AR:208-209, 287
      expect(achieve(pool, [3, 3, 3], { modifier: 5, difficulty: 1 })).toMatchObject({
        completed: false,
        total: 8,
        progressDelta: -3,
      });
    });

    it("takes progress away", () => {
      // AP:314
      expect(achieve(pool, [3, 3, 1]).progressDelta).toBe(-2);
    });

    it("is capped like a gain", () => {
      // DR:337: 4 natural successes, cap 1 + 1
      expect(achieve({ abilityDice: 1, strikeDice: 3, hampering: true }, [3, 3, 3, 3]).progressDelta).toBe(-2);
    });

    it("changes nothing without successes", () => {
      expect(achieve(pool, [1, 1, 2]).progressDelta).toBe(0);
    });
  });
});
