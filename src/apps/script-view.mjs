/**
 * What the templates of the script editor draw. Pure: `say` is `game.i18n.localize`, which leaves the `{places}` of a text
 * as they are when it gets no data.
 *
 * A block is drawn as its own sentence: the `summary` of its entry in the registry, with a control at the place of each
 * field. The blocks inside follow below. So a block added to the registry needs no line here.
 */
import {
  BLOCKS,
  LIMITS,
  PHRASES,
  SLOTS,
  defaultOf,
  isOffered,
  isSlotShown,
  matters,
  slotOf,
} from "../scripting/registry.mjs";
import { validateScript } from "../scripting/validate.mjs";
import { findWarnings } from "../scripting/warnings.mjs";
import { textView } from "./card-text.mjs";
import {
  ENTRIES,
  asList,
  canRepair,
  entryOf,
  fieldAt,
  isRecord,
  isWithin,
  nearest,
  placeOf,
  read,
  spotAt,
} from "./script-tree.mjs";

const KEY = "ANIMAPRIME.ScriptEditor.";

/** @typedef {import("./script-tree.mjs").Path} Path */

/** As it stands in an attribute of the page. */
export const pathText = (path) => JSON.stringify(path);

/** The slots to show, as the card calls them: those it has, and one it lacks but that holds blocks, to take them out. */
export const slotsFor = (script, card) =>
  Object.keys(SLOTS)
    .filter((id) => isSlotShown(id, card) || asList(script?.[id]).length)
    .map((id) => slotOf(id, script, card));

/** Whether there are slots to show at all. */
export const isReadable = (script) => isRecord(script) && script.version === 1;

const spoken = (told) => told.map(({ text }) => text).join(" ");
const holdsBlocks = ({ kind }) => kind === "blocks" || kind === "branches";
/** Whether the branches of a field are options the user of the card chooses from, not cases with a test. */
const areOptions = ({ fields }) => !fields.some(({ kind }) => kind === "test");
const optionName = (index, say) => say(`${KEY}Option`, { number: index + 1 });
/** The option that a path names something of, "Option 2". Its own name would not do: that may be what is missing. */
function optionOf(script, path, say) {
  const around = fieldAt(script, path.slice(0, -1));
  return around?.kind === "branch" && areOptions(around) ? optionName(path.at(-2), say) : "";
}
const capital = (text) => text.replace(/^\s*\p{L}/u, (letter) => letter.toUpperCase());

/** How the list at a path is called: its slot, or the block around it with the part or the option of it. */
export function placeName(script, list, say, card) {
  if (list.length === 1) return say(slotOf(list[0], script, card).label);
  const block = nearest(script, list.slice(0, -1));
  const name = say(BLOCKS[read(script, block).type].label);
  const { label, optional } = fieldAt(script, list);
  const around = fieldAt(script, list.slice(0, -1));
  if (around.kind === "branch" && areOptions(around)) {
    const own = read(script, list.slice(0, -1))?.name;
    return `${name} › ${(typeof own === "string" && own.trim()) || optionName(list.at(-2), say)}`;
  }
  return optional ? `${name} › ${say(label)}` : name;
}

/* -------------------------------------------- */
/*  The script                                  */
/* -------------------------------------------- */

/**
 * @param {object} input
 * @param {import("./script-tree.mjs").Script} input.script
 * @param {import("./script-tree.mjs").Card} input.card
 * @param {boolean} input.canEdit
 * @param {(key: string, data?: object) => string} say
 */
export function scriptView({ script, card, canEdit }, say) {
  const problems = validateScript(script, card);
  if (!isReadable(script)) return { unreadable: problems.map(({ reason }) => say(reason)), canEdit };

  // There are warnings only when nothing is wrong. They are told like problems, but stand in the way of nothing.
  const isWarning = !problems.length;
  /** Those not shown yet. Blocks are drawn from the inside out, so each stands at the innermost one. */
  let open = (isWarning ? findWarnings(script, card) : problems).map((each) => ({ ...each, at: pathText(each.path) }));
  /** The reason by path, for whoever hears the control it is about. */
  const reasons = new Map(open.map(({ at, reason }) => [at, say(reason)]));
  const take = (path) => {
    const taken = open.filter((problem) => isWithin(problem.path, path));
    open = open.filter((problem) => !taken.includes(problem));
    return taken.map((problem) => {
      const field = fieldAt(script, problem.path);
      const isInside = problem.path.length > path.length;
      const name =
        isInside && (optionOf(script, problem.path, say) || (field?.label ? say(field.label) : problem.path.at(-1)));
      const reason = say(problem.reason);
      return {
        text: name ? say(`${KEY}ProblemAt`, { name, reason }) : reason,
        at: problem.at,
        isWarning,
        repair: canEdit && canRepair(script, problem) ? problem.at : "",
        reason: problem.reason,
      };
    });
  };

  /** What every control has: where it writes, its spoken name, what is wrong with it or should be known. */
  const base = (path, label) => {
    const at = pathText(path);
    return { path: at, label, isFaulty: !isWarning && reasons.has(at), said: reasons.get(at) ?? "", isOff: !canEdit };
  };

  /** Options that fit here, and the one that is chosen even if it does not. */
  const choices = (offered, chosen, all) => {
    const known = all.find(({ id }) => id === chosen);
    const extra = offered.includes(known)
      ? []
      : [{ id: chosen, label: known ? say(known.label) : String(chosen ?? "") }];
    const fitting = offered.map(({ id, label }) => ({ id, label: say(label) }));
    return [...extra, ...fitting].map((option) => ({ ...option, isChosen: option.id === chosen }));
  };

  /** One text of the registry with the controls of `fields` in it. Blocks inside are left out, they follow below. */
  const sentence = (key, fields, record, path, trail) =>
    say(key)
      // A box needs no quotes around it.
      .replace(/"(\{\w+\})"/g, "$1")
      .split(/\{(\w+)\}/)
      .flatMap((piece, i) => {
        if (i % 2 === 0) return piece ? [{ text: piece }] : [];
        const field = fields.find(({ name }) => name === piece);
        return field && !holdsBlocks(field) ? control(field, record, path, trail) : [];
      });

  const control = (field, record, outer, trail) => {
    const { name, kind, clause, optional, initial, options, instead } = field;
    if (!matters(field, record)) return instead && matters(instead, record) ? [{ text: say(instead.text) }] : [];
    const path = [...outer, name];
    const word = say(field.label);
    const label = trail ? `${trail}, ${word}` : word;
    const isMissing = !Object.hasOwn(record, name);
    const isAsked = optional && initial === null;
    if (isAsked && isMissing) return canEdit ? [{ add: { ...base(path, label), word } }] : [];
    if (clause) {
      const drop = isAsked && canEdit ? [{ drop: base(path, say(`${KEY}Without`, { name: word })) }] : [];
      const plain = { ...field, clause: undefined, initial: undefined };
      return [...sentence(clause, [plain], record, outer, trail), ...drop];
    }
    const place = placeOf(script, path, card);
    const value = isMissing && optional ? defaultOf(field, place) : record[name];
    switch (kind) {
      case "choice": {
        const offered = options.filter((option) => isOffered(option, place));
        return [{ select: { ...base(path, label), options: choices(offered, value, options) } }];
      }
      case "number":
        return [
          { number: { ...base(path, label), value: typeof value === "number" ? value : "", most: LIMITS.number } },
        ];
      case "text":
        return [{ area: { ...base(path, label), value: String(value ?? ""), most: LIMITS.text } }];
      case "tests":
        return tests(asList(value), path, trail, record.type);
      default:
        return [node(kind, value, path, label)];
    }
  };

  const node = (kind, value, path, label) => {
    const entry = entryOf(kind, value);
    const place = placeOf(script, path, card);
    const all = Object.values(ENTRIES[kind]);
    const offered = all.filter((each) => isOffered(each, place));
    const parts = entry
      ? sentence(entry.summary, entry.fields, value, path, label)
      : [{ text: value === undefined ? "" : JSON.stringify(value) }];
    return {
      node: {
        about: entry ? pathText([kind, entry.id]) : "",
        isValue: kind === "value",
        kinds: {
          ...base(path, say(`${KEY}Kind.${kind}`, { name: label })),
          kind,
          options: choices(offered, entry?.id, all),
        },
        parts,
      },
    };
  };

  const tests = (list, path, trail, type) => {
    const [, between] = say(ENTRIES.test[type].join).split(/\{\w+\}/);
    const parts = list.flatMap((test, i) => {
      const label = say(`${KEY}TestOf`, { number: i + 1, count: list.length });
      const at = [...path, i];
      const drop = canEdit && list.length > 1 ? [{ drop: base(at, say(`${KEY}Without`, { name: label })) }] : [];
      return [...(i ? [{ text: between }] : []), node("test", test, at, trail ? `${trail}, ${label}` : label), ...drop];
    });
    const more = { ...base(path, say(`${KEY}AddTest`)), word: between.trim() };
    return canEdit ? [...parts, { more }] : parts;
  };

  const list = (path) => ({
    path: pathText(path),
    blocks: asList(read(script, path)).map((each, i, { length }) => block(each, [...path, i], length)),
    canEdit,
    add: say(`${KEY}AddTo`, { place: placeName(script, path, say, card) }),
  });

  /** What stands below one another in a block: sentences and lists of blocks. */
  const rowsOf = (entry, value, path) => {
    const parts = sentence(entry.summary, entry.fields, value, path, "");
    const nested = entry.fields.filter(holdsBlocks).flatMap((field) => {
      const at = [...path, field.name];
      if (field.kind === "blocks") {
        const heading = field.optional ? [{ parts: [{ text: say(field.label) }] }] : [];
        return [...heading, { list: list(at) }];
      }
      const branches = asList(value[field.name]);
      const isOptions = areOptions(field);
      const [another, without] = isOptions ? ["AddOption", "DropOption"] : ["AddCase", "DropCase"];
      const opening = (branch, i) => {
        if (!isOptions) return sentence(i ? PHRASES.nextBranch : PHRASES.branch, field.fields, branch, [...at, i], "");
        const option = optionName(i, say);
        const own = field.fields.filter((each) => !holdsBlocks(each));
        return [{ text: `${option}: ` }, ...own.flatMap((each) => control(each, branch, [...at, i], option))];
      };
      const rows = branches.flatMap((branch, i) => {
        const words = opening(isRecord(branch) ? branch : {}, i);
        const drop = canEdit && branches.length > 1 ? [{ drop: base([...at, i], say(KEY + without)) }] : [];
        const lists = field.fields.filter(({ kind }) => kind === "blocks");
        return [
          { parts: starting([...words, ...drop]) },
          ...lists.map(({ name }) => ({ list: list([...at, i, name]) })),
        ];
      });
      return canEdit ? [...rows, { more: { ...base(at, say(KEY + another)), word: say(KEY + another) } }] : rows;
    });
    return parts.length ? [{ parts: starting(parts) }, ...nested] : nested;
  };

  const block = (value, path, length) => {
    const entry = entryOf("block", value);
    const label = entry ? say(entry.label) : say(`${KEY}Unknown`);
    const rows = entry ? rowsOf(entry, value, path) : [{ parts: [{ text: JSON.stringify(value) }] }];
    const told = take(path);
    return {
      path: pathText(path),
      group: entry ? groupOf(entry) : "unknown",
      about: entry ? pathText(["block", entry.id]) : "",
      label,
      grip: say(`${KEY}Grip`, { label, number: path.at(-1) + 1, count: length }),
      canEdit,
      rows,
      isFaulty: !isWarning && told.length > 0,
      said: spoken(told),
      problems: told,
    };
  };

  const slots = slotsFor(script, card).map(({ id, label, as = id }) => {
    const inside = list([id]);
    const told = take([id]);
    return { id, as, label: say(label), list: { ...inside, said: spoken(told) }, problems: told };
  });
  return { slots, others: take([]), canEdit };
}

/**
 * What to draw again so that a drawing of `old` says what `next` says: the innermost blocks around each difference, or null
 * when the difference is not within blocks.
 * @param {unknown} old   What a template was given. Undefined: nothing is drawn yet.
 * @param {unknown} next
 * @returns {{ path: string }[]|null}
 */
export function changedBlocks(old, next) {
  const found = [];
  const compare = (a, b) => {
    if (a === b) return true;
    if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
    const { length } = found;
    const keys = Object.keys(b);
    const isFine = keys.length === Object.keys(a).length && keys.every((key) => compare(a[key], b[key]));
    if (isFine || !b.rows) return isFine;
    // Drawn with all that is in it.
    found.splice(length, Infinity, b);
    return true;
  };
  return compare(old, next) ? found : null;
}

/** The first word of a sentence, when it is no control. */
const starting = ([first, ...rest]) => [first?.text ? { text: capital(first.text) } : first, ...rest].filter(Boolean);

/* -------------------------------------------- */
/*  What may be added                           */
/* -------------------------------------------- */

const GROUPS = ["effect", "flow", "ask"];

/** What a block is for, by what it is: a requirement, deciding and repeating, or doing something. */
export function groupOf({ slots, fields, asks }) {
  if (slots?.length === 1 && slots[0] === "requirements") return "ask";
  return asks || !fields.length || fields.some(holdsBlocks) ? "flow" : "effect";
}

const simple = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The items in whose name every word looked for is, or else those that have them in name or explanation. */
function search(items, query) {
  const words = simple(query).split(/\s+/);
  const having = (textOf) => items.filter((item) => words.every((word) => simple(textOf(item)).includes(word)));
  const named = having(({ label }) => label);
  return named.length ? named : having(({ label, about }) => `${label} ${about}`);
}

/**
 * Where a block of the palette goes: to the chosen spot or, when it does not fit there, to the end of the first slot in
 * which it does. Null when this card has none.
 * @returns {Path|null}
 */
export function targetOf(id, script, at, card) {
  const entry = BLOCKS[id];
  const { list } = spotAt(script, at);
  const fits = (slot) => isOffered(entry, { slot, ...card }) && isSlotShown(slot, card);
  if (fits(list[0])) return at;
  const other = Object.keys(SLOTS).find(fits);
  return other ? [other] : null;
}

/** @param {{ script: object, card: import("./script-tree.mjs").Card, at: Path, query: string }} input */
export function paletteView({ script, card, at, query }, say) {
  const place = placeName(script, spotAt(script, at).list, say, card);
  const items = Object.values(BLOCKS).flatMap((entry) => {
    const target = targetOf(entry.id, script, at, card);
    const label = say(entry.label);
    const about = say(`${KEY}About.block.${entry.id}`);
    if (!target) return [];
    const elsewhere = target === at ? "" : say(slotOf(target[0], script, card).label);
    return [{ id: entry.id, group: groupOf(entry), label, about, elsewhere }];
  });
  const found = search(items, query);
  const groups = GROUPS.map((id) => ({ id, items: found.filter(({ group }) => group === id) }));
  return { groups, place, isEmpty: !found.length };
}

/** @param {{ name: string, script: object }[]} examples  Only those that can run on this card are offered. */
export function examplesView(examples, { card, query }, say) {
  const items = examples.flatMap(({ name, script }, index) => {
    if (validateScript(script, card).length) return [];
    if (Object.keys(SLOTS).some((id) => !isSlotShown(id, card) && asList(script[id]).length)) return [];
    // As this card would say it. What the text leaves out is still an example.
    const { parts, folded, leftOut } = wordsOf(script, card, say);
    const about = parts.map(({ text }) => text).join(" ") || folded;
    return about || leftOut.length ? [{ index, label: name, about }] : [];
  });
  const found = search(items, query);
  return { groups: [{ id: "example", items: found }], isEmpty: !found.length };
}

/* -------------------------------------------- */
/*  In words                                    */
/* -------------------------------------------- */

/**
 * What the script does, in the words that the window of the card offers for its boxes (card-text.mjs): the same text, so
 * that what is read here is what the button there copies. A script with a problem has none: then each part to fix is named.
 * @returns {{ faulty: string[], parts: { label: string, text: string }[], folded: string, leftOut: string[] }}  `parts`
 *   are the boxes of the card that get a text, with their names where the card has two. `folded` is what the requirements
 *   ask and the text says in another way; `leftOut` a line for each block that the text cannot say.
 */
export function wordsOf(script, card, say) {
  const none = { faulty: [], parts: [], folded: "", leftOut: [] };
  const wrong = new Set(validateScript(script, card).map(({ path }) => path[0]));
  const slots = slotsFor(script, card).filter(({ id }) => wrong.has(id));
  if (wrong.size) return { ...none, faulty: slots.map(({ label }) => say(`${KEY}NoWords`, { slot: say(label) })) };
  const view = textView(script, card, say);
  if (!view) return none;
  const parts = view.boxes.flatMap(({ label, text }) => (text ? [{ label: card.hasEffect ? label : "", text }] : []));
  return { ...none, parts, folded: view.folded, leftOut: view.boxes.flatMap(({ leftOut }) => leftOut) };
}

const WAYS = ["up", "down", "in", "out"];

/**
 * @param {object} input
 * @param {Path} input.at
 * @param {Path|null} input.about  Kind and id of the entry the keyboard or the mouse is at.
 * @param {string[]} input.ways    Where the chosen block can go.
 * @param {boolean} input.hasCopied
 */
export function asideView({ script, card, at, about, ways, hasCopied, canEdit }, say) {
  if (!isReadable(script)) return {};
  const told = wordsOf(script, card, say);
  const { faulty, parts, folded, leftOut } = told;
  const words = { ...told, hasAny: Boolean(faulty.length || parts.length || folded || leftOut.length) };
  const isBlock = typeof at.at(-1) === "number";
  const block = isBlock ? entryOf("block", read(script, at)) : null;
  const [kind, id] = about ?? (block ? ["block", block.id] : []);
  const chosen = kind && { label: say(ENTRIES[kind][id].label), text: say(`${KEY}About.${kind}.${id}`) };
  const ofBlock = (way) => ({ action: way, way, isOff: !isBlock });
  const actions = [
    ...WAYS.map((way) => ({ action: "step", way, isOff: !ways.includes(way) })),
    ...["duplicate", "copy"].map(ofBlock),
    { action: "paste", way: "paste", isOff: !hasCopied },
    ofBlock("remove"),
  ];
  return { words, chosen, actions: canEdit ? actions : [] };
}
