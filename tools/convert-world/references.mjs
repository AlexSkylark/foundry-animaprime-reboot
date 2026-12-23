/**
 * Addresses inside texts that change with the world: pictures and cards of the old system, and files in the folder of the
 * world itself. Works on any text, so it also reaches pages of journals, macros and settings, which are JSON in a text.
 */

export const OLD_SYSTEM = "animaprime";

/** The Forge serves from here what its users upload, and its own copies of what every Foundry has. */
const FORGE = String.raw`https?:\/\/assets\.forge-vtt\.com\/`;
/** Characters an address does not contain. Backslashes, because a setting is JSON. */
const REST = String.raw`[^\s"'<>()\\?#]*`;

const FORGE_CORE = new RegExp(String.raw`${FORGE}bazaar\/core\/(?=(?:icons|sounds|ui)\/)`, "g");
const SYSTEM_FILE = new RegExp(
  String.raw`(?:${FORGE}[^\s"'<>()\\/]+\/)?(?<![\w-])systems\/${OLD_SYSTEM}\/(${REST})`,
  "g",
);
const SYSTEM_PACK = new RegExp(
  String.raw`(?<![\w./-])(@?Compendium[.[])?${OLD_SYSTEM}\.(basic-(?:vehicle-)?actions)(?![\w-])`,
  "g",
);

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\/-]/g, String.raw`\$&`);

/**
 * @typedef {object} References
 * @property {(text: string, count?: (kind: string, value?: string) => void) => string} rewrite
 *   Tells `count` of each address it changed ("systemFile", "systemPack", "worldFile", "forgeCore") and of each file of
 *   the old system that the new one does not have ("missingFile").
 */

/**
 * @param {object} options
 * @param {string} options.systemId   Of the new system.
 * @param {string[]} options.assets   Its files under assets/, as "icons/blood.svg".
 * @param {string} options.oldWorld   Id of the world that is read.
 * @param {string} options.newWorld   Id of the world that is written.
 * @returns {References}
 */
export function makeReferences({ systemId, assets, oldWorld, newWorld }) {
  const byPath = new Set(assets);
  const byName = new Map(assets.map((asset) => [asset.split("/").at(-1), asset]));
  const newPlace = (file) => {
    if (!file.startsWith("assets/")) return null;
    const asset = file.slice("assets/".length);
    return byPath.has(asset) ? asset : byName.get(asset.split("/").at(-1));
  };
  // An address on another computer stays: that file is not in this folder.
  const worldFile = new RegExp(String.raw`(https?:\/\/${REST})?(?<![\w-])worlds\/${escaped(oldWorld)}(?=\/)`, "g");

  const rewrite = (text, count = () => {}) => {
    if (!text.includes(OLD_SYSTEM) && !text.includes(oldWorld) && !text.includes("forge-vtt")) return text;
    return text
      .replace(FORGE_CORE, () => {
        count("forgeCore");
        return "";
      })
      .replace(SYSTEM_FILE, (address, file) => {
        const asset = newPlace(file);
        if (asset) count("systemFile");
        else count("missingFile", address);
        return asset ? `systems/${systemId}/assets/${asset}` : address;
      })
      .replace(SYSTEM_PACK, (_, link = "", pack) => {
        count("systemPack");
        return `${link}${systemId}.${pack}`;
      })
      .replace(worldFile, (address, host) => {
        if (host || oldWorld === newWorld) return address;
        count("worldFile");
        return `worlds/${newWorld}`;
      });
  };
  return { rewrite };
}

/** `value` with every text in it, at any depth, passed through `change`. Returns the same object when nothing changed. */
export function mapTexts(value, change) {
  if (typeof value === "string") return change(value);
  if (value === null || typeof value !== "object") return value;
  let changed = false;
  const entries = Object.entries(value).map(([key, one]) => {
    const mapped = mapTexts(one, change);
    changed ||= mapped !== one;
    return [key, mapped];
  });
  if (!changed) return value;
  return Array.isArray(value) ? entries.map(([, one]) => one) : Object.fromEntries(entries);
}
