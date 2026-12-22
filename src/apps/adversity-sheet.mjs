/** The sheet of an adversity for the GM, and for its owner while it is friendly (docs/visual-identity.md, G25). */
import { UnitSheet, partsOf } from "./unit-sheet.mjs";

export class AdversitySheet extends UnitSheet {
  /** The build may rename classes, and Foundry makes element ids and hook names from this. */
  static name = "AdversitySheet";

  static PARTS = partsOf("adversity", [
    ...["portrait", "traits", "rolls", "header", "resistances"],
    ...["strike", "charge", "threat", "chips", "tabs", "own", "basic"],
  ]);
}

export const prepare = () => AdversitySheet.prepare();
