/** The models of documents with stand-ins for Foundry's fields, for tests that go by what a model has. */
import { vi } from "vitest";

class Field {
  constructor(options = {}) {
    Object.assign(this, options);
  }
  get first() {
    return this.initial;
  }
}
class AnyField extends Field {}
class BooleanField extends Field {}
class NumberField extends Field {}
class StringField extends Field {}
class ArrayField extends Field {
  constructor(element, options) {
    super({ element, ...options });
  }
  get first() {
    return [];
  }
}
class SetField extends ArrayField {}
class SchemaField extends Field {
  constructor(fields, options) {
    super({ fields, ...options });
  }
  getField(path) {
    const [key, ...rest] = path.split(".");
    const field = this.fields[key];
    return rest.length ? field?.getField?.(rest.join(".")) : field;
  }
  get first() {
    return Object.fromEntries(Object.entries(this.fields).map(([key, field]) => [key, field.first]));
  }
}
const fields = { AnyField, ArrayField, BooleanField, NumberField, StringField, SetField, SchemaField };

const before = globalThis.foundry;
vi.stubGlobal("foundry", { abstract: { TypeDataModel: class {} }, data: { fields } });
const { itemModels } = await import("../../src/data/item-models.mjs");
const { actorModels } = await import("../../src/data/actor-models.mjs");
vi.stubGlobal("foundry", before);

export const TYPES = Object.keys(itemModels);

/** The schema of a type of actor or item, with what a new document of it holds as `first`. */
export const schemaOf = (type) => new SchemaField({ ...actorModels, ...itemModels }[type].defineSchema());

const own = { name: new StringField({ blank: false }), img: new StringField() };

/** The document of an item: what the windows read of it. */
export function makeItem(type, { name = "Card", system = {}, ...more } = {}) {
  const schema = schemaOf(type);
  const source = { name, img: "card.svg", type, system: { ...schema.first, ...system } };
  return {
    ...{ type, name, img: source.img, _source: source },
    schema: new SchemaField(own),
    system: { schema },
    ...more,
  };
}

/** The field at a path of the document, as the window looks it up. */
export const fieldAtOf = (item) => (path) =>
  path.startsWith("system.") ? item.system.schema.getField(path.slice(7)) : item.schema.getField(path);

/** Paths of all fields of a model. A group is told by what is in it, unless `isWhole` says that it is edited as one. */
export function pathsOf(item, isWhole) {
  const within = (path, field) =>
    field instanceof SchemaField && !isWhole(path)
      ? Object.entries(field.fields).flatMap(([key, inner]) => within(`${path}.${key}`, inner))
      : [path];
  return Object.entries(item.system.schema.fields).flatMap(([key, field]) => within(`system.${key}`, field));
}
