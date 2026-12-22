import { readFileSync } from "node:fs";

const read = (name) => JSON.parse(readFileSync(new URL(`../../lang/${name}.json`, import.meta.url), "utf8"));
export const languages = { en: read("en"), "pt-BR": read("pt-BR") };

/** `say` in a language. Throws for a key without text and for a value the text asks for and does not get. */
export const sayIn = (language) => (key, values) => {
  const found = key.split(".").reduce((node, part) => node?.[part], languages[language]);
  if (typeof found !== "string") throw new Error(`No text in ${language}: ${key}`);
  return found.replace(/\{(\w+)\}/g, (_, name) => {
    if (values?.[name] === undefined) throw new Error(`No ${name} for ${key}`);
    return values[name];
  });
};
