# 0009 — Each window is loaded when it is first opened

Status: accepted (2026-12-22). Built in WP-032 (`src/apps/windows.mjs`, `WINDOWS` in `tools/bundle.mjs`); seen in Foundry 14.371 the same day, with a missing and a slow file too.

## Context

Before the first sheet exists, what every client loads measures 59.7 of 60 kB and the stylesheet 37.3 of 40 kB. The sheets, the tracker, the HUD, the dialogs and the back office are still to come. Raising both limits until all fits would give up the reason for the rewrite: to be light.

## Decision

- The limits of the entry (60 kB) and of `animaprime.css` (40 kB) stay. They hold what is needed from the first moment: documents, queries, tokens and the shared components. (Chat cards too, until WP-038 made them a file that comes with the first card.)
- **A window is a file of its own**, code and styles: the sheets, the tracker, the HUD, the dialogs, the card editor with its scripts. The entry holds only what registers it and loads it at the first opening. Its styles come in the same step, before the first drawing, so that nothing flashes unstyled. Windows that are mostly the same code are one file together: the sheets of the four kinds of unit, and the two small windows of actors (WP-036e). Each file has 250 to 1,200 bytes of imports and exports of its own.
- Together, the windows a **player** can open may take 60 kB of code and 25 kB of styles. (Raised to 85 and 32 kB on 2026-12-22: the code of the chat cards moved here from the entry, and a card can ask for a choice. See architecture §6.) The **back office** (item sheets, script editor, cost) and the gallery may take 60 kB and 15 kB; scripting and cost keep their own limits.
- A window whose loading failed says so and can be opened again. The pattern of `src/net/on-demand.mjs` is reused.

## Consequences

- A player who opens everything loads at most 145 kB of code, against about 180 kB in the legacy system, and far less at the start.
- The first opening of a window costs one or two requests. The entry may fetch the character sheet and the tracker quietly once the world is ready.
- `tools/build.mjs` gets entry points for the windows and prints the sums.
