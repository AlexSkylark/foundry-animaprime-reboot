/** What a file of `lang/` has to look like, compared with the English one. Used by check-i18n.mjs. */

const CATEGORIES = ["zero", "one", "two", "few", "many", "other"];
/** Amounts that turn up in a game. The forms for these are what a language needs. */
const AMOUNTS = Array.from({ length: 201 }, (_none, i) => i);

const isGroup = (value) => value && typeof value === "object";

/** One text for each form of the plural, as `Intl.PluralRules` names them. */
const isPlural = (value) =>
  isGroup(value) && "other" in value && Object.keys(value).every((key) => CATEGORIES.includes(key));

/** @returns {string[]} The forms of the plural this language uses for whole numbers. */
export function pluralForms(language) {
  const rules = new Intl.PluralRules(language);
  return CATEGORIES.filter((form) => AMOUNTS.some((amount) => rules.select(amount) === form));
}

/** Said in two ways by the code, as some languages need the other one: "of the target" beside "the target". */
const TWINS = { who: "whose", to: "into" };

const placeholders = (text) => new Set(Array.from(text.matchAll(/\{(\w+)\}/g), ([, name]) => name));

/**
 * @param {string} language  As in the name of the file, "pt-BR".
 * @param {object} base      The English texts.
 * @param {object} texts     Those of the language.
 * @returns {{ missing: string[], wrong: string[] }}  Keys that are not there, which Foundry shows in English, and
 *   sentences about what is a mistake.
 */
export function compareLanguage(language, base, texts) {
  const missing = [];
  const wrong = [];
  const compareText = (key, english, text, allowed = placeholders(english)) => {
    if (typeof text !== "string") return wrong.push(`"${key}" has to be a text`);
    const twins = Object.keys(TWINS)
      .filter((name) => allowed.has(name))
      .map((name) => TWINS[name]);
    for (const name of placeholders(text))
      if (!allowed.has(name) && !twins.includes(name)) wrong.push(`"${key}" has an unknown {${name}}`);
    return text;
  };
  const compareGroup = (path, english, own) => {
    for (const key of Object.keys(own))
      if (!(key in english)) wrong.push(`"${[...path, key].join(".")}" is not in en.json`);
    for (const [key, value] of Object.entries(english)) compare([...path, key], value, own[key]);
  };
  const comparePlural = (path, english, own) => {
    const allowed = placeholders(Object.values(english).join());
    for (const form of pluralForms(language)) if (!(form in own)) missing.push([...path, form].join("."));
    for (const [form, text] of Object.entries(own)) {
      const key = [...path, form].join(".");
      if (CATEGORIES.includes(form)) compareText(key, english.other, text, allowed);
      else wrong.push(`"${key}" is no form of the plural`);
    }
  };
  function compare(path, english, own) {
    const key = path.join(".");
    if (own === undefined) missing.push(key);
    else if (!isGroup(english)) compareText(key, english, own);
    else if (!isGroup(own)) wrong.push(`"${key}" has to be a group of texts`);
    else if (isPlural(english)) comparePlural(path, english, own);
    else compareGroup(path, english, own);
  }
  compareGroup([], base, texts);
  return { missing, wrong };
}

/**
 * @param {{ lang: string, name: string, path: string }[]} entries  `languages` of the manifest.
 * @param {string[]} files  The names of the files in `lang/`.
 * @returns {string[]} What is wrong between the two.
 */
export function compareManifest(entries, files) {
  const listed = entries.map(({ path }) => path);
  return [
    ...files.filter((file) => !listed.includes(`lang/${file}`)).map((file) => `system.json does not list lang/${file}`),
    ...entries
      .filter(({ path }) => !files.includes(path.replace("lang/", "")))
      .map(({ path }) => `${path} does not exist`),
    ...entries
      .filter(({ lang, path }) => path !== `lang/${lang}.json`)
      .map(({ lang, path }) => `system.json calls ${path} "${lang}": the file has to be named after its language`),
  ];
}
