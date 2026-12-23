/**
 * What the system stores on actors and items, read from src/data itself, so that a new field is known here at once.
 *
 * src/data takes Foundry's classes from the global `foundry`, which does not exist here. While it is loaded, stand-ins take
 * their place: they only remember what they were given.
 */

/** @typedef {{ kind: string, options: object, fields?: Record<string, Field>, element?: Field }} Field */
/** @typedef {{ fields: Record<string, Field>, migrate: (system: object) => object }} Model */

class TypeDataModel {
  static migrateData(source) {
    return source;
  }
}

const HOLDS_FIELDS = "SchemaField";
const HOLDS_ELEMENTS = ["ArrayField", "SetField"];

const standIn = (kind) =>
  class {
    constructor(first, second) {
      this.kind = kind;
      this.options = first ?? {};
      if (kind === HOLDS_FIELDS) Object.assign(this, { fields: first, options: second ?? {} });
      if (HOLDS_ELEMENTS.includes(kind)) Object.assign(this, { element: first, options: second ?? {} });
    }
  };

const standIns = {
  abstract: { TypeDataModel },
  data: { fields: new Proxy({}, { get: (_, kind) => standIn(kind) }) },
};

const describe = (models) =>
  Object.fromEntries(
    Object.entries(models).map(([type, model]) => [
      type,
      { fields: model.defineSchema(), migrate: (system) => model.migrateData(system) },
    ]),
  );

/** @returns {Promise<{ actors: Record<string, Model>, items: Record<string, Model> }>} By type. */
export async function loadModels() {
  const { foundry } = globalThis;
  globalThis.foundry = standIns;
  try {
    const { actorModels } = await import("../../src/data/actor-models.mjs");
    const { itemModels } = await import("../../src/data/item-models.mjs");
    return { actors: describe(actorModels), items: describe(itemModels) };
  } finally {
    globalThis.foundry = foundry;
  }
}

/* -------------------------------------------- */

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const initialOf = ({ options }) => (typeof options.initial === "function" ? options.initial() : options.initial);

/** The value a field would hold after Foundry cleaned it. Undefined when there is nothing to store: the initial value. */
function fitValue(field, value) {
  const { kind, options } = field;
  if (kind === "AnyField") return value;
  if (kind === "SchemaField") return isObject(value) ? fit(field.fields, value) : undefined;
  if (kind === "ArrayField" || kind === "SetField") {
    if (!Array.isArray(value)) return undefined;
    const list = value.map((one) => fitValue(field.element, one)).filter((one) => one !== undefined);
    return kind === "SetField" ? [...new Set(list)] : list;
  }
  if (value === null || value === undefined) return options.nullable ? null : undefined;
  if (kind === "BooleanField") return typeof value === "string" ? value === "true" : Boolean(value);

  let fitted;
  if (kind === "NumberField") {
    fitted = typeof value === "string" && !value.trim() ? NaN : Number(value);
    if (!Number.isFinite(fitted)) return initialOf(field);
    if (options.integer) fitted = Math.round(fitted);
    fitted = Math.min(Math.max(fitted, options.min ?? -Infinity), options.max ?? Infinity);
  } else if (kind === "StringField") {
    if (typeof value !== "object") fitted = String(value);
    if (fitted === "" && options.blank === false) fitted = undefined;
  } else throw new Error(`No rule for a ${kind}: add it to tools/convert-world/models.mjs`);
  const choices = options.choices && (Array.isArray(options.choices) ? options.choices : Object.keys(options.choices));
  if (choices && !choices.includes(fitted)) return initialOf(field);
  return fitted;
}

/**
 * The part of `system` that the fields can hold, as Foundry would store it. What is missing stays missing, because the
 * changes of a token hold only some of the fields.
 * @param {Record<string, Field>} fields
 * @param {object} system
 */
export function fit(fields, system) {
  const fitted = {};
  for (const [key, field] of Object.entries(fields)) {
    if (!Object.hasOwn(system, key)) continue;
    const value = fitValue(field, system[key]);
    if (value !== undefined) fitted[key] = value;
  }
  return fitted;
}

/** The fields of several types as one, for the changes of a token whose actor is gone. */
export const mergeFields = (models) => Object.assign({}, ...Object.values(models).map(({ fields }) => fields));
