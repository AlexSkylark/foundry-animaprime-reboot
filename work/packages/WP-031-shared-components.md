# WP-031 · Shared components

|                 |                                                         |
| --------------- | ------------------------------------------------------- |
| **Lead**        | lead-interface                                          |
| **State**       | accepted 2026-12-22                                     |
| **Base commit** | `9d41357`                                               |
| **Branch**      | shared working tree on `main`; the orchestrator commits |
| **Depends on**  | WP-030 (done) · **Blocks** WP-032 to 040                |

## Goal

The pieces every screen is built from, looking as the proofs do, and a gallery to view them. It is the first time the design is seen on a screen.

## Read first

- `docs/visual-identity.md` · the proofs in `.local/provas/pages/` · `work/ROADMAP.md` WP-031 · architecture §5 and §6 · the Gate of WP-030 ("to look at in the first styled package")

## Scope

**In:** partials and CSS components: action card, die pip, pool counter with ±, wound track with defense, condition chip, readout indicator, chat card frame, buttons, tabs; a dev-only gallery. **Out:** sheets, tracker, HUD, restyling the dialogs and chat cards built so far (WP-037, 038). **Files:** `styles/`, `templates/components/`, new component modules and the gallery in `src/apps`, own keys in `lang/`. The entry point only for registering the gallery. Not `src/documents`, `src/data`, `src/net` (WP-016), nor the options dialog and card context (WP-014 fixes).

## Acceptance

- [x] `npm run check` passes; budgets of architecture §6 kept, the gallery not loaded by players
- [x] Observed in Foundry: every component in every state, in both languages, with screenshots; fonts load, also in a popped-out window
- [x] Tokens only; no information by colour alone; keyboard focus visible

## Decisions and context

The owner pre-approved the gap proposals and adjusts later. No art from the proofs in the repository. Nothing shows a player an enemy's numbers.

---

## Plan

| # | Task | Who | Files | Done when |
| --- | --- | --- | --- | --- |
| 1 | Contexts of the components, partials, CSS, gallery, strings, tests | ui-engineer | `src/apps/components.mjs`, `src/apps/gallery.mjs`, `templates/components/`, `templates/gallery/`, `styles/components/`, own keys in `lang/`, `tests/apps/components.test.mjs`, one line in `src/animaprime.mjs` | lint, format, boundaries, i18n, tests; a build into a scratch copy |
| 2 | Review of the code: rules, hidden numbers, accessibility, budgets | lead-interface | - | findings fixed |
| 3 | Look at it in Foundry: both languages, player and GM, both core themes, popped out, keyboard, narrow; screenshots in `.local/wp-031/` | lead-interface | - | every state seen |
| 4 | Compare the screenshots with the proofs and the specs | visual-designer | findings | differences fixed or written down |

**Decisions of the lead**

- One module of pure functions makes the contexts (`components.mjs`); a partial draws one context. Screens never write the markup of a component themselves. What a player must not know is decided in the function: it leaves it out.
- The gallery is a file of its own, loaded when `game["animaprime-reboot"].gallery()` is called; until WP-032 nothing else loads the components, so players load no script for them.
- Signs are shapes cut by CSS, no letters and no pictures.
- Under a title of several lines the word of the type stands below the title inside the band, and the step of the band around the icon shrinks, as the icon then fits into the band.
- A window that uses the components has `tag: "form"`. While a button outside a form has the focus, Foundry 14 takes Tab and Space for its own shortcuts (next token, pause). The `button` partial carries `data-keyboard-focus`, as it also stands in the chat.

## Result

**Built.** `src/apps/components.mjs` (contexts, action names at its top), 12 partials in `templates/components/`, 8 files in `styles/components/`, `src/apps/gallery.mjs` with its template and `styles/gallery.css`, blocks `Component` and `Gallery` in both languages, 45 tests. The components stand on three surfaces: `.ap-on-dark`, `.ap-on-paper` and the quieter `.ap-on-plain` for back-office windows.

**Asked by the owner on the way:** card colours from the legacy cards; die outline and lower edge in darker tones of the face, 3 px on a success; card icons of 44 px.

**Verified.** `npm run check` passes in a copy of HEAD (`25948b3`) with only the files of this package. Observed in Foundry 14.371, in that copy: every component and state in the gallery, in Portuguese and English (after the last fixes in Portuguese; in English conditions, cards, dice, chat and controls); both colour schemes of Foundry; 420, 1024 and 1240 px wide; popped out (step buttons work, fonts load; read by script, not on a picture); Tab, Enter and the focus ring; GM and player; no errors in the console. The gallery is a file of its own and was not loaded before it was called. Pictures in `.local/wp-031/`.

**Sizes** (production build, bytes): entry for everyone 59,745 of 60,000 (142 of them from this package) · `gm.mjs` 19,271 · `animaprime.css` 37,278 of 40,000 · gallery 13,124 on demand.

**Found by looking and fixed:** black icons on the condition chips; the number of a die covered by signs and stroke; the gold line missing on the upright edge of the step; the type word touching the step; a wide scroll bar; the open divider on the plain surface; ornaments of narrow tabs over the edge; Tab and Space taken by Foundry; "Derrotado" is "A nocaute" as in the rest of the system.

**To change in `docs/visual-identity.md`** (ours, no drawing of the owner is touched):

- G2 and "Die": a die not rolled has no stroke, only the dashed outline, "×3" and the reason; on a lost die the stroke lies behind the number. The sign of edge dice is a chevron that points up (❯ read as "greater than"). `--ap-die-other` is `--ap-label-on-paper`, so that ✚ beside a number does not read as "+5". With a kind sign the number moves 3 px; on a die with a gain sign it is `--ap-size-limit` and centred.
- G5: the word of the type goes below a long title inside the band, not into the text.
- G10: a card that cannot be used also has the darker paper `--ap-surface-cells`, and does not light up under the mouse. That tells it from the grey extra.
- G13: the band "A nocaute" begins at 58% of the portrait, below the face. G23 still says "defeated".
- Buttons: disabled on paper and plain is `--ap-surface-cells` with `--ap-line-on-paper` and `--ap-text-on-paper-muted`.

**Open**

- The CSS budget has 2.7 kB left for the sheets, the tracker and the HUD, the entry 0.3 kB. To decide before WP-032.
- A − or + that reaches its limit is switched off and loses the keyboard focus.
- The last word of the threat readout in English is "Fatal Opening" here (legacy) and "wide open" in `Script.Readout`.
- Not built: the collapsing of the fourth and later targets in chat (G8) and rows of condition chips in chat, both WP-038.
- Not measured: a screen reader; Firefox.

## Gate

**Verdict: pass with follow-ups** (lead-quality, 2026-12-22, commit `749b32c`, Foundry 14.371, world `animaprime-reboot-test`). Nothing blocks the packages that build on it. D1 has to be fixed with or before the character sheet (WP-032), whose acceptance asks for play by keyboard.

**Checks run**, all on a clean copy of the commit:

| Check | Result |
| --- | --- |
| `npm run check` | passes: 43 files, 2050 tests, 564 keys × 2, development build with packs |
| Production build | everyone 59,745 bytes (limit 60,000) · `gm.mjs` 19,271 · `animaprime.css` 37,278 (40,000) · gallery 13,124. As the lead reports |
| What a player loads (production) | neither gallery nor components before `gallery()` is called; then the gallery's two files |
| What a player must not know | the contexts and the drawn page of an enemy's chips and readouts hold names, words and diamonds, no number, no attribute with one, no buttons |
| Texts of the user, in every field of card, chip, portrait, tabs, buttons and chat frame: a tag with a handler, quotes, `{{name}}` | shown letter by letter, in names for screen readers and tooltips too; nothing ran, no element or attribute came into being. No partial has a triple brace |
| Contrast of all 608 texts of the gallery, by script, against the worst colour of each gradient | none under 4.5: English with the dark scheme, Portuguese with the light one, popped out. Texts made pale on purpose are found |
| Text that leaves its component | none in Portuguese at 1240, 1024, 700 and 420 px, none in English at 1024; at 360 px one tab by 4 px |
| Styles outside our windows | no selector without `.animaprime` but `:root` and our connection banner. 1,171 elements of Foundry (interface, settings, user configuration, a dialog) look the same with our stylesheet switched off |
| Popped out by its menu | fonts loaded, contrast as above, + and tabs work, the focus stays on the button pressed |
| Keyboard | Tab goes through our buttons, not Foundry's tokens; the ring stands around the whole card; an unusable card says its reason in its name, and in the tooltip under the mouse |
| Against the proofs and the owner's changes, by eye | pools, wounds, portrait, cards, dice and chat cards as drawn; type colours, die outlines, icons of 44 px and the grey of extras as asked |
| Mutations of mine in `components.mjs` | 21, one unnoticed (D6); the unchanged file passes |

No error and no deprecation warning in the console.

**Findings**

- **D1 · A button that reaches its limit drops the keyboard focus, and the next Tab goes to the map. Medium.** `templates/components/step.hbs` and `wounds.hbs`, `disabled`. _Reproduce:_ focus on + of a pool with 1 of 2, Enter, Tab. _Happens:_ + is switched off, the focus falls to the page, and Tab selects a token on the canvas (observed); Space would pause the game for a GM (not pressed). It also happens to − at 0, so whenever a pool is spent. _Should:_ the focus stays. Suggestion: `aria-disabled` in place of `disabled`, as the card does, and the handler does nothing. The lead lists the lost focus as open, not what Tab then does.
- **D2 · The focus ring of wound circles and chip buttons is hardly seen on paper. Low.** `styles/components/unit.css` (`.ap-wounds`) and `chip.css` (`.ap-chip`) always set the gold ring. The box is as high as the button, so above and below the ring lies on paper: 1.2 to 1.4:1 (needs 3). Its two sides lie on the dark box and are seen. On the character sheet the wounds always stand on paper. _Should:_ lie inside the box, or have a dark second line.
- **D3 · From 10 wounds on, an untouched unit shows a red, struck circle. Low.** `woundTrack` in `src/apps/components.mjs`: `isTaken` is true for the first circle whatever `wounds` is, so "0 / 12" looks wounded. G13 only draws "3 / 12". _Should:_ be an empty circle at 0.
- **D4 · Long words without a space leave their frame. Low.** The title of a card (`.ap-card__title`), who speaks in chat, tabs, buttons and the name of a counter do not break inside a word: at 340 px from about 24 letters in a title and 29 in a speaker's name. The face of a button gets wider than its frame from about 13 bold letters in a pair 300 px wide (widths of the letters taken from the page). Texts on the paper of a card do break. Names are the user's, so `overflow-wrap: anywhere` there; ordinary Portuguese words fit.
- **D5 · Rerolls shrink where their parent has no width of its own. Low.** `styles/components/pool.css`, `min-inline-size: min(100%, 166px)`: in the gallery's row they are 110 px wide in Portuguese, and in English − 2 + touch each other. In a grid cell they are right. The info band of WP-032 must give them a width.
- **D6 · No test for exactly 10 wounds. Low.** The border between circles and numbers can move to 11 unnoticed.
- **D7 · Measures outside the tokens. Low, to be decided.** 43 declarations in `styles/components/` and `gallery.css` hold px values (no colour, no font size). Acceptance and `docs/visual-identity.md` say none outside `tokens.css`. With 2.7 kB left it seems wiser to allow, in the document, a measure used once inside its component.

**For the packages that follow**

- `isHostileToReader` left out means "not hostile": a screen that forgets it shows the numbers. `poolCounter` and `woundTrack` cannot know at all. WP-033, 036 and 038 need a test of their own for a player who looks at an enemy.
- Two points under "Open" are settled: the budget by ADR-0009, "Fatal Opening" in this commit.

**Not verified**

- A screen reader; names were read from the page and the templates. Firefox. High contrast mode, and "reduce motion" beyond reading the CSS.
- The keyboard inside a popped-out window (buttons were pressed by script there). The chat frame inside a real chat message, which is WP-038.
- English at 420 px and the light scheme in English.

## Acceptance by the orchestrator

Accepted 2026-12-22. D1 to D6 are fixed with WP-032, which uses these pieces. D7: a width, height or distance used by one component only may stand in its file (`docs/visual-identity.md`, top).
