/** What may happen to a target after it was hidden, one after the other. None of it is for a player. */
export const LATER = [
  { name: "The Betrayer" },
  { pools: { wounds: 1, threatDice: 9, guardDice: 2, progressDice: 4, completed: false } },
  { pools: { wounds: 9, completed: false }, isFallen: false },
  { pools: { wounds: 0, completed: true }, isFallen: true },
  { side: "friendly", role: "ally" },
  { side: "hostile", role: "adversity" },
  { defense: 12, maxWounds: 1, difficulty: 2, powerScale: 3 },
  { conditions: { shielded: true, weakened: 2 } },
  { type: "goal", role: "goal", pools: { progressDice: 1, completed: false } },
  { id: "hero" },
];
