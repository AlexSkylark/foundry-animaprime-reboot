/** Stands for `foundry.data.operators`, and for what Foundry does with an update of a document of plain data. */
class DataFieldOperator {
  constructor(value) {
    this.value = value;
  }
  static get = (value) => (value instanceof DataFieldOperator ? value.value : value);
}
class ForcedDeletion extends DataFieldOperator {}
class ForcedReplacement extends DataFieldOperator {}
export const operators = { DataFieldOperator, ForcedDeletion, ForcedReplacement };

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const readPath = (object, path) => path.split(".").reduce((value, key) => value?.[key], object);

/**
 * An object goes into the one that is there, a list takes the place of the other.
 * @param {(value: any) => any} [copy]  What is stored of a value.
 */
export function applyUpdate(target, update, copy = (value) => value) {
  for (const [path, value] of Object.entries(update)) {
    if (path === "_id") continue;
    if (value === undefined) throw new Error(`Foundry ignores "${path}": undefined`);
    const keys = path.split(".");
    const last = keys.pop();
    const parent = keys.length ? readPath(target, keys.join(".")) : target;
    if (value instanceof ForcedDeletion) delete parent[last];
    else if (value instanceof ForcedReplacement) parent[last] = copy(value.value);
    else if (parent[last] instanceof Set) parent[last] = new Set(value);
    else if (isObject(value) && isObject(parent[last]))
      for (const [key, inner] of Object.entries(copy(value))) applyUpdate(parent[last], { [key]: inner });
    else parent[last] = copy(value);
  }
}
