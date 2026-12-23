/** The small windows of actors, as one file (ADR-0009): the reduced window of a unit and the window of a goal. */
import { BriefSheet } from "./brief-sheet.mjs";
import { GoalSheet } from "./goal-sheet.mjs";

export { BriefSheet, GoalSheet };

const sheets = { BriefSheet, GoalSheet };

/** The templates of the one that is opened. @param {string} id  Its name. */
export const prepare = (id) => sheets[id].prepare();
