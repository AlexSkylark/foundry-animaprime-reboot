import { readFileSync } from "node:fs";
import js from "@eslint/js";
import globals from "globals";

/**
 * The only Foundry globals runtime code may touch. Everything else must be
 * reached through the `foundry.*` namespace: the legacy global aliases
 * (Actor, Dialog, mergeObject, renderTemplate, …) are removed in Version 15,
 * and `no-undef` turns any use of them into a lint error here.
 */
const foundryGlobals = {
  foundry: "readonly",
  game: "readonly",
  CONFIG: "readonly",
  CONST: "readonly",
  Hooks: "readonly",
  ui: "readonly",
  canvas: "readonly",
  Handlebars: "readonly",
};

const syntaxRules = [
  {
    selector: "NewExpression[callee.name='Function']",
    message: "No dynamic code outside src/scripting (see docs/adr/0005-action-scripts.md).",
  },
  {
    selector: "CallExpression[callee.name='setTimeout'][arguments.1.value>0]",
    message: "Do not sequence logic with timers; await the operation instead.",
  },
];

const VIEWED = "A fight is the one its combatants are in, on their scenes, whatever is being looked at.";
const SHARED_ID =
  "Copies share the id of their actor, and duplicated scenes their token ids. Compare unit ids, or uuids.";

/**
 * The ways the legacy system mistook one token, actor or side for another (WP-025). `src/documents/units.mjs` answers
 * these questions; an exception elsewhere needs a comment that says why it is safe. These rules know names, not
 * meanings: `const a = unit.actor; a.id` passes, and so does `token.id`, which has too many good uses.
 */
const identityRules = [
  {
    selector: "MemberExpression[property.name='getActiveTokens']",
    message: "Finds tokens on the viewed scene only, and not which one is meant. Carry the token's uuid.",
  },
  {
    selector: "MemberExpression[object.property.name=/^(scenes|combats)$/][property.name=/^(viewed|active|current)$/]",
    message: VIEWED,
  },
  {
    selector: "MemberExpression[object.name='game'][property.name='combat']",
    message: VIEWED,
  },
  {
    selector: "MemberExpression[object.property.name='combat'][property.name='viewed']",
    message: VIEWED,
  },
  {
    selector:
      "MemberExpression[property.name=/^(scene|tokens)$/]:matches([object.name='canvas'], [object.property.name='canvas'])",
    message: VIEWED,
  },
  {
    selector:
      "VariableDeclarator:matches([init.name=/^(canvas|game)$/], [init.property.name=/^(scenes|combats)$/]) > ObjectPattern > Property[key.name=/^(scene|tokens|combat|viewed|active|current)$/]",
    message: VIEWED,
  },
  {
    selector:
      ":matches(MemberExpression[property.name=/^(actorId|tokenId|getCombatants?By(Actor|Token))$/], ObjectPattern > Property[key.name=/^(actorId|tokenId)$/])",
    message: SHARED_ID,
  },
  {
    // As the `_id` of an update it is what Foundry asks for.
    selector:
      "MemberExpression[property.name=/^_?id$/]:matches([object.name=/^(actor|owner|baseActor)$/], [object.property.name=/^(actor|owner|baseActor)$/]):not(Property[key.name='_id'] > MemberExpression)",
    message: SHARED_ID,
  },
  {
    selector: "MemberExpression[object.property.name='actors'][property.name=/^(get|getName|tokens)$/]",
    message: "Does not find the actor of an unlinked token. Start from the token.",
  },
  {
    // The changes an update hook receives may be asked whether the disposition is among them.
    selector:
      ":matches(MemberExpression[property.name='disposition']:not([object.name=/^change[ds]?$/]), ObjectPattern > Property[key.name='disposition'])",
    message: "A disposition is not a side. Use the side of a unit.",
  },
  {
    selector:
      ":matches(CallExpression[callee.property.name=/^update(Documents|EmbeddedDocuments)?$/], Property[key.name='update']) ObjectExpression > Property:matches([key.name='disposition'], [key.value=/(^|\\.)disposition$/])",
    message: "Moves one token or the prototype and leaves the rest behind. Write what `sideChanges` returns.",
  },
];

const { documentTypes } = JSON.parse(readFileSync(new URL("system.json", import.meta.url), "utf8"));
const gmOnly = Object.values(documentTypes).flatMap((types) =>
  Object.values(types).flatMap(({ gmOnlyFields = [] }) => gmOnlyFields),
);
const GM_ONLY = `/^(${[...new Set(gmOnly)].join("|")})$/`;

/**
 * Every field that only a GM may write, as system.json names them, read from `system` where the GM's client decides. An
 * unlinked token may hold a player's value there, so ask first; an exception says who has asked, or why it does no harm.
 * Like the rules above these know names: a `system` that is called something else passes.
 */
const gmOnlyRules = [
  {
    selector: [
      `MemberExpression[property.name=${GM_ONLY}]:matches([object.name='system'], [object.property.name='system'])`,
      `ObjectPattern > Property[key.name='system'] > ObjectPattern > Property[key.name=${GM_ONLY}]`,
      `VariableDeclarator:matches([init.name='system'], [init.property.name='system']) > ObjectPattern > Property[key.name=${GM_ONLY}]`,
      `CallExpression > Literal[value=${GM_ONLY.replace("^", "^(_source\\.)?system\\.")}]`,
    ].join(", "),
    message: "A player may have written this on an unlinked token. Use `trustedValue`, or ask `isTrusted` first.",
  },
];

export default [
  { ignores: ["dist/", "dist-converter/", "node_modules/", "reference/", "packs-src/", ".local/"] },
  js.configs.recommended,
  {
    // Pure game rules get no globals at all: no browser, no Foundry.
    files: ["src/**/*.mjs"],
    ignores: ["src/rules/**"],
    languageOptions: { globals: { ...globals.browser, ...foundryGlobals } },
  },
  {
    files: ["src/**/*.mjs"],
    languageOptions: { ecmaVersion: 2023, sourceType: "module" },
    rules: {
      "no-restricted-globals": [
        "error",
        { name: "$", message: "No jQuery. Use the DOM API." },
        { name: "jQuery", message: "No jQuery. Use the DOM API." },
        { name: "event", message: "Use the event passed to the handler." },
        { name: "name", message: "Probably an undeclared variable." },
        { name: "length", message: "Probably an undeclared variable." },
      ],
      "no-restricted-syntax": ["error", ...syntaxRules, ...identityRules],
      "no-unused-vars": ["error", { argsIgnorePattern: "^_", caughtErrors: "none" }],
      eqeqeq: ["error", "always", { null: "ignore" }],
      "prefer-const": "error",
      "no-var": "error",
    },
  },
  {
    files: ["src/documents/**/*.mjs", "src/net/**/*.mjs", "src/gm*.mjs"],
    rules: { "no-restricted-syntax": ["error", ...syntaxRules, ...identityRules, ...gmOnlyRules] },
  },
  {
    // Where ids and dispositions are read for everyone else.
    files: ["src/documents/units.mjs"],
    rules: { "no-restricted-syntax": ["error", ...syntaxRules, ...gmOnlyRules] },
  },
  {
    files: ["tests/**/*.mjs", "tools/**/*.mjs", "*.js", "*.mjs"],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: "module",
      globals: { ...globals.node },
    },
  },
];
