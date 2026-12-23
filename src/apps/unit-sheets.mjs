/**
 * The sheets of all four kinds of unit, as one file (ADR-0009): they differ in little more than which parts they have, so
 * after the first one the others cost nothing more.
 */
import { AdversitySheet } from "./adversity-sheet.mjs";
import { AllySheet } from "./ally-sheet.mjs";
import { CharacterSheet } from "./character-sheet.mjs";
import { VehicleSheet } from "./vehicle-sheet.mjs";

export { AdversitySheet, AllySheet, CharacterSheet, VehicleSheet };

const sheets = { AdversitySheet, AllySheet, CharacterSheet, VehicleSheet };

/** The templates of the one that is opened. @param {string} id  Its name. */
export const prepare = (id) => sheets[id].prepare();
