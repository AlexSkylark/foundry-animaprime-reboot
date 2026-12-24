# WP-030 · Design system from the owner's proofs

|                 |                                                           |
| --------------- | --------------------------------------------------------- |
| **Lead**        | lead-interface                                            |
| **State**       | done; not yet seen on a screen                            |
| **Base commit** | `b49653b`                                                 |
| **Branch**      | shared working tree on `main`; the orchestrator commits   |
| **Depends on**  | the proofs (received 2026-12-22) · **Blocks** all styling |

## Goal

The owner's proofs, written down as a system an engineer can build from without guessing: tokens, component specs, and the list of what the proofs do not show.

## Read first

- The proofs: `.local/provas/Fantasy-Dreams-Foundry-v10.pdf`, with its pages rendered in `.local/provas/pages/`. Page 1 is the character sheet and chat log; 2 to 4 are the guide (type, colours, behaviour, sizes).
- `docs/visual-identity.md` (the five steps and the constraints) · `docs/architecture.md` §5 and §6 · `styles/tokens.css`
- `docs/legacy-analysis.md` §8 (the screens) · `docs/rules-spec.md` for what a screen must show

## Scope

**In:** steps 1 to 4 of `docs/visual-identity.md`: inventory, tokens in `styles/tokens.css`, component specs, gap list with a proposal for each gap. In the hand-in, the gaps and questions in plain words for the owner.

**Out:** styling components, templates, any `.mjs`. **Files:** `docs/visual-identity.md`, `styles/tokens.css`, `assets/fonts/` (added 2026-12-22), this file.

## Acceptance

- [ ] `npm run check` passes (its five parts other than the build pass; the build was not run, see Result)
- [x] Every colour, size and radius the proofs state or show is a token, with where it was read from (stated in the guide, or sampled)
- [x] Contrast measured for each text and background pair; any below 4.5:1 is listed, not silently changed
- [x] Every screen of legacy-analysis §8 is marked as shown, partly shown or missing
- [x] Each gap has a concrete proposal the owner can accept or refuse

## Decisions and context

- **The proofs, the page images and anything cut from them stay out of git** (they are under `.local/`). No character art, icon or screenshot from them goes into the repository.
- The guide says the texts, numbers and extra skills in the pictures are examples. The system's rules and card texts win; the picture of _Focus Mind_ does not change the card.
- **Do not download anything** (replaced below on 2026-12-22). The guide names Cormorant Garamond and Inter. Write the tokens with these families and a fallback; say which weights and styles are needed, their licence, and where the files would come from. The orchestrator asks the owner.
- "Fantasy Dreams" and "Aeon" are headings of the owner's document, not names of the system.
- The system is translated: components must hold longer Portuguese texts, as the guide already tests with long names.
- **Owner, 2026-12-22:** "pode pré-autorizar. Se precisar de ajustes, eu peço depois". As the orchestrator read it: the gap proposals are approved in advance and written as the specification, marked as ours; and the two fonts of the guide may be downloaded from their official source, only the weights and styles used, with their licence.

---

## Plan

| # | Task | Who | Files | Done when |
| --- | --- | --- | --- | --- |
| 1 | Read the proofs as drawing instructions, not pixels: the PDF is vector, 1 unit = 1 CSS px | lead-interface | none in the repository | every shape, colour and text size listed with its position |
| 2 | Tokens, component specs, inventory, gaps | visual-designer | `styles/tokens.css`, `docs/visual-identity.md` | acceptance above |
| 3 | Fonts: styles needed, licence, source | lead-interface | `docs/visual-identity.md` | licence text read at the source |
| 4 | Check: every number against the measurement, contrast recomputed, lint, format, boundaries, i18n, tests | lead-interface | none | results below |

## Result

- **`docs/visual-identity.md`**: inventory of the four pages and of every screen (three partly shown among ours, most missing), 12 contradictions with the reading used, 130 tokens with their origin, contrast, 20 components, 38 gaps with what we build.
- **`styles/tokens.css`**: the tokens and three `@font-face`. The names in use before stay. The four pool colours changed meaning (focus purple, strike red, charge gold, threat blue).
- **`assets/fonts/`**: Cormorant Garamond (400 and 700; 400 italic) and Inter (400 and 700), 109.7 kB in three `.woff2`, the two licences, and `README.md` with sources and sizes. The source offers the two upright families only as one file for all weights, so weights the specs do not use come along.

**Verified.** The PDF is vector at 1 unit = 1 CSS px, so values were read from its drawing instructions, not sampled. By script: all 70 colours of the proofs are tokens, but for the three of the page backdrop, listed as left out; every token named in the document exists and the reverse. Contrast of the drawn pairs recomputed apart from the designer's. Text widths in the shipped fonts equal the drawn ones in both families. Lint, format, boundaries, i18n and tests pass. The stylesheet was bundled in memory with the options of `tools/build.mjs`, writing nothing: 5.8 kB minified in all, and the font addresses stay `assets/fonts/...`, which is where the build copies them, beside `animaprime.css`.

**Not verified.** Nothing was seen on a screen: no build into `dist/`, no Foundry. Open for the first styled package: the fonts load in Foundry and in popped-out windows; the 9 px signs on dice are legible; the points marked "to be verified in Foundry" in the document (themes on nested surfaces, core's input properties, font-size setting, width of the chat column, scroll bars).

**Open questions for the owner** (we build the reading in the document meanwhile): G3 why a 6 is blue; G11 whether players may change their pools on a locked sheet; G18 what _Roll Luck_ is.

**For others:** `docs/architecture.md` §5 ("until the identity says otherwise") and the comment in `styles/animaprime.css` ("the visual identity itself is pending") are out of date.

## Gate

**Verdict (lead-quality, 2026-12-22): pass with follow-ups.** Tokens, sizes, contrast and fonts are right. The follow-ups are additions to the text of `docs/visual-identity.md`; F1 and F2 before the packages that build the tracker, the chat cards and the roll dialog.

**Checked, with my own scripts**

- **Proofs.** I read the drawing instructions of the PDF with my own reader. It has 70 colours; 67 are in `tokens.css`, the other three are the page backdrop the document leaves out. No colour in the file is missing from the proofs. The stops and directions of the gradients, the six named colours, all stated sizes and the drawn text sizes, cuts, boxes and distances of the components match what is drawn. The behaviour the guide describes is all in the specs: limit of focus, 17 px a line, rating centred, whole item selected, fixed buttons, scroll of resistances and cards, taller card of a pair, wound box growing left, result in words.
- **Tokens.** 130, the same names and values in the file and the document. All names in use before still exist.
- **Contrast.** Recomputed with the WCAG formula. All figures for flat colours and gradient stops agree. The worst points under a text depend on how wide the text is taken to be and differ by at most 0.7, all above 4.5. One to know: a selected trait at the widest text allowed (185 px) has 6.09, not 6.59. The zone for brown labels (42 to 240 px) is right.
- **Fonts.** Three valid `woff2`, 109,668 bytes: Cormorant Garamond 4.001 (weights 300 to 700), its italic (400) and Inter 4.001 (100 to 900). Letter widths of the italic and of Inter Regular equal those of the fonts inside the PDF. Both languages are covered but for ≠ ≥ ≤, which the texts use. Licences: SIL OFL 1.1, each with its own copyright line. Besides these only `README.md` was added.
- **Paths.** Stylesheet bundled in memory with the options of `tools/build.mjs`: 5.8 kB minified (limit 40). The three addresses stay `assets/fonts/...`, where the build copies the files.
- **Nothing private.** No picture or art. Of the example texts only "Local Knowl.: Varennia" (C3), needed to explain the point. `.local/` is ignored by git.
- Lint, format, boundaries and i18n pass on the shared tree. Tests were not run for this gate: nothing here has any.

**Follow-ups**

| # | Where | What is wrong | What should be there |
| --- | --- | --- | --- |
| F1 | Tracker row; G7, G8; Condition chip with G26 | Who builds from these alone shows players an enemy's numbers. The tracker row has wound circles and the number of threat dice, with no word about enemies. The result of a strike does not say that several wounds are not counted. The chip shows a condition's strength, for enemies too | Tracker row: for a hostile unit seen by a player, only the words of G24. Strike on a secret defense: "several wounds", never the number (rules-spec §4; the card of WP-015 does so). Strength of _shielded_ and _unguarded_ on an enemy: not decided; hide it from players until the owner answers |
| F2 | G28, strike dialog | It lists strike, focus and bonus dice. The dialog of WP-014 also asks for each target's modifier, damage type and weakness, and rules-spec §4 speaks of the modifier | A place for the three, in Portuguese lengths too |
| F3 | G38 against the strike card | "For enemies, only the GM sees" the power scale, yet the card of WP-015 tells every player "from power scale: 2" and "success lost, lower power scale", and G2 asks for the reason in words | One of the two. No decision of the owner makes the scale secret |
| F4 | G22 and others | Colours an engineer has to guess: hover "fill one step lighter", the "dark green" of G23 and G27, the blue of the threat diamonds in G24. On the panel `--ap-pool-threat-top` has only 1.96:1 and `--ap-pool-threat` 9.45:1; the green of a success as the bar of G27 has 1.73:1 on navy | Name the token for each. The bar needs an outline or a brighter fill |
| F5 | Section label against §2.2 | Letter spacing of pool labels: 1 px by the component, 0.8 px by the token table | One value. Both fit ("DADOS DE AMEAÇA": 134 or 131 of 144 px) |
| F6 | G11, question to the owner | The guide itself says, under "what stays in view during the turn", that the side buttons "let one spend or add a die at a time". That speaks for players using them, and the question does not mention it | Add it to the question |

**For the owner, besides G3, G11 and G18:** may players see how strong _shielded_ or _unguarded_ is on an enemy (F1), and an enemy's power scale (F3)?

Colour is never the only sign in the specs: kinds of dice, pools, results, teams, card types, readouts and wounds each have a word, a shape or a stroke as well.

**Not verified.** Nothing was seen on a screen: how the fonts load in Foundry and in popped-out windows, themes on nested surfaces, 9 px signs on dice. That the font files are the ones Google serves: I did not download them again. The widths given for Portuguese texts, but for four that I recomputed and that agree. `npm run build` and `npm run check` as a whole, by instruction. The first acceptance item stays open until the orchestrator has run them.

## Follow-ups of the gate (lead-interface, 2026-12-22)

| # | Done in `docs/visual-identity.md` |
| --- | --- |
| F1 | One rule for all components: players see no number of an enemy, the strength of a condition and power scale included. Repeated in the condition chip, the tracker row, G7, G8 ("several wounds"), G15 and G26 |
| F2 | Layout of a target's block in the strike dialog, with extra successes, damage type and weakness; Portuguese labels measured |
| F3 | G38: an enemy's scale is for the GM on sheet, tracker and dialog; the strike card stays as WP-015 builds it |
| F4 | A token named for each guessed colour, contrast in §2.4. Four tokens added for controls under the mouse (134 in all). The bar of a goal has a bright fill and an outline |
| F5 | Pool labels: 0.8 px (`--ap-tracking-tight`), 131 of 144 px |
| F6 | The guide is quoted in the question of G11 |

Found on the way, to be decided: the cards of WP-015 tell every player the threat an enemy gains, the dice its guard or resistance removed, and the threat a condition gives it. They were left as built and added to the question of G38. Also corrected: the contrast of a selected trait (6.09) and a leftover of _Roll Luck_ in G28. Lint, format, boundaries and i18n pass; tokens in file and document agree. Nothing seen on a screen.

## Acceptance by the orchestrator

2026-12-22: accepted. The gate passed and F1 to F6 are fixed. `npm run check` steps run on the committed files. Nothing has been seen on a screen: the first styled package does that. Open for the owner: G3, G11, G18, G38.
