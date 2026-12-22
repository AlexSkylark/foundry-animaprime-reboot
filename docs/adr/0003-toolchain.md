# 0003 — Plain JS + esbuild + native CSS

Status: accepted (2026-12-22)

## Context
The legacy system shipped 27 unbundled scripts and Sass compiled by gulp. An earlier reboot attempt chose
TypeScript + Vite + Sass. The owner wants the system light and the project efficient for agents to work in.

## Decision
- **JavaScript ES modules with JSDoc**, no TypeScript. There are no maintained type definitions for the v14 API; TS
  would mean `any` everywhere Foundry is touched, i.e. cost without the benefit. The part where types pay off most —
  the rules — is pure and covered by tests instead.
- **esbuild** bundles `src/animaprime.mjs` and `styles/animaprime.css` into one file each. One dev dependency, ~1 s builds.
- **Native CSS**: nesting, cascade layers and custom properties cover what Sass was used for. No preprocessor.
- **Vitest** for unit tests, **ESLint** for API hygiene, **Prettier** for formatting.
- **Zero runtime dependencies.** `tools/check-boundaries.mjs` rejects bare imports in `src/`.

## Consequences
- Shipping artifact is `dist/`: one `.mjs`, one `.css`, templates, lang, assets, packs.
- No compile-time type checking of Foundry calls: `qa-tester` smoke runs are the safety net there.
- Revisit TypeScript only if official v14+ types appear.
