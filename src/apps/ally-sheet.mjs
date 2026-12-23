/** The sheet of an ally for whoever plays it (docs/visual-identity.md, G25). */
import { UnitSheet, partsOf } from "./unit-sheet.mjs";

export class AllySheet extends UnitSheet {
  /** The build may rename classes, and Foundry makes element ids and hook names from this. */
  static name = "AllySheet";

  static PARTS = partsOf("ally", [
    ...["portrait", "resistances", "traits", "rolls", "header"],
    ...["strike", "charge", "threat", "chips", "tabs", "own", "basic"],
  ]);
}

export const prepare = () => AllySheet.prepare();
