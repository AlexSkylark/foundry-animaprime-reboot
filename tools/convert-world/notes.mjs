/** What a GM has to know about a conversion. The words are in lang/, one entry for each kind; the order here is theirs. */

/** The parts of the report, and what may appear in each. */
export const PARTS = {
  look: [
    ...["readAs", "boostedActions", "boostsAnything", "scriptNotRead", "scriptNeverRan", "focusMaximum"],
    ...["otherPassion", "longBackground"],
    ...["otherBasicManeuver", "basicsRenewed", "tooManyBasics", "outdatedBasics"],
    ...["sideOfToken", "sideOfPrototype", "sidesDisagree", "fightReset", "goals", "macro"],
    ...["unknownType", "tokenWithoutActor", "missingFile", "remoteFile"],
  ],
  lost: ["basicsGone", "lostField", "flags", "setting", "damagedRecord", "packNotRead", "fileNotCopied"],
  done: [
    ...["scripts", "basicManeuvers", "shielded", "conditionByName", "passions", "deltas"],
    ...["systemFile", "systemPack", "worldFile", "forgeCore"],
    ...["looseFlags", "chatButtons", "sheetChoices", "leftovers"],
  ],
};

export class Notes {
  /** @type {Map<string, { where: string[], [detail: string]: unknown }[]>} */
  #entries = new Map();
  /** @type {Map<string, number>} */
  #counts = new Map();

  /** Something about one document. */
  add(kind, entry) {
    if (!this.#entries.has(kind)) this.#entries.set(kind, []);
    this.#entries.get(kind).push({ ...entry });
    this.count(kind);
  }

  /** Something that is the same for all, so their number is enough. */
  count(kind) {
    this.#counts.set(kind, (this.#counts.get(kind) ?? 0) + 1);
  }

  of(kind) {
    return this.#entries.get(kind) ?? [];
  }

  /** @returns {Record<string, number>} */
  get counts() {
    return Object.fromEntries(this.#counts);
  }
}
