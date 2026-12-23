/** The sheet of a character (docs/visual-identity.md, page 1 of the proofs). Loaded when one is opened. */
import { UnitSheet, partsOf } from "./unit-sheet.mjs";

export class CharacterSheet extends UnitSheet {
  /** The build may rename classes, and Foundry makes element ids and hook names from this. */
  static name = "CharacterSheet";

  static PARTS = partsOf("character", [
    ...["portrait", "background", "traits", "rolls", "header", "passion", "resistances", "rerolls"],
    ...["focus", "strike", "charge", "threat", "chips", "tabs", "own", "basic"],
  ]);
}

export const prepare = () => CharacterSheet.prepare();
