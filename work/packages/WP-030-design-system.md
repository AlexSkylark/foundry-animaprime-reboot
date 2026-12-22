# WP-030 · Design system from the owner's proofs

| | |
|---|---|
| **Lead** | lead-interface |
| **State** | in progress |
| **Base commit** | `5557e3f` |
| **Branch** | shared working tree on `main`; the orchestrator commits |
| **Depends on** | the proofs (received 2026-12-22) · **Blocks** all styling |

## Goal

The owner's proofs, written down as a system an engineer can build from without guessing: tokens, component specs, and the list of what the proofs do not show.

## Read first

- The proofs: `.local/provas/Fantasy-Dreams-Foundry-v10.pdf`, with its pages rendered in `.local/provas/pages/`. Page 1 is the character sheet and chat log; 2 to 4 are the guide (type, colours, behaviour, sizes).
- `docs/visual-identity.md` (the five steps and the constraints) · `docs/architecture.md` §5 and §6 · `styles/tokens.css`
- `docs/legacy-analysis.md` §8 (the screens) · `docs/rules-spec.md` for what a screen must show

## Scope

**In:** steps 1 to 4 of `docs/visual-identity.md`: inventory, tokens in `styles/tokens.css`, component specs, gap list with a proposal for each gap. In the hand-in, the gaps and questions in plain words for the owner.

**Out:** styling components, templates, any `.mjs`; `assets/fonts` (see below). **Files:** `docs/visual-identity.md`, `styles/tokens.css`, this file.

## Acceptance

- [ ] `npm run check` passes
- [ ] Every colour, size and radius the proofs state or show is a token, with where it was read from (stated in the guide, or sampled)
- [ ] Contrast measured for each text and background pair; any below 4.5:1 is listed, not silently changed
- [ ] Every screen of legacy-analysis §8 is marked as shown, partly shown or missing
- [ ] Each gap has a concrete proposal the owner can accept or refuse

## Decisions and context

- **The proofs, the page images and anything cut from them stay out of git** (they are under `.local/`). No character art, icon or screenshot from them goes into the repository.
- The guide says the texts, numbers and extra skills in the pictures are examples. The system's rules and card texts win; the picture of *Focus Mind* does not change the card.
- **Do not download anything.** The guide names Cormorant Garamond and Inter. Write the tokens with these families and a fallback; say which weights and styles are needed, their licence, and where the files would come from. The orchestrator asks the owner.
- "Fantasy Dreams" and "Aeon" are headings of the owner's document, not names of the system.
- The system is translated: components must hold longer Portuguese texts, as the guide already tests with long names.

---
