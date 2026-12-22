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

export default [
  { ignores: ["dist/", "node_modules/", "reference/", "packs-src/"] },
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
      "no-restricted-syntax": [
        "error",
        {
          selector: "NewExpression[callee.name='Function']",
          message: "No dynamic code outside src/scripting (see docs/adr/0005-action-scripts.md).",
        },
        {
          selector: "CallExpression[callee.name='setTimeout'][arguments.1.value>0]",
          message: "Do not sequence logic with timers; await the operation instead.",
        },
      ],
      "no-unused-vars": ["error", { argsIgnorePattern: "^_", caughtErrors: "none" }],
      eqeqeq: ["error", "always", { null: "ignore" }],
      "prefer-const": "error",
      "no-var": "error",
    },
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
