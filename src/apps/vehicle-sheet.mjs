/** The sheet of a vehicle for whoever plays it (docs/visual-identity.md, G25). It has no traits. */
import { UnitSheet, partsOf } from "./unit-sheet.mjs";

export class VehicleSheet extends UnitSheet {
  /** The build may rename classes, and Foundry makes element ids and hook names from this. */
  static name = "VehicleSheet";

  static PARTS = partsOf("vehicle", [
    ...["portrait", "resistances", "rolls", "header"],
    ...["strike", "charge", "threat", "rerolls", "chips", "tabs", "own", "basic"],
  ]);
}

export const prepare = () => VehicleSheet.prepare();
