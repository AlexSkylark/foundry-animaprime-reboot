# WP-031 · Shared components

|                 |                                                         |
| --------------- | ------------------------------------------------------- |
| **Lead**        | lead-interface                                          |
| **State**       | done by the lead, waiting for the gate                  |
| **Base commit** | `dd01aaf`                                               |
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

**Verified.** `npm run check` passes in a copy of HEAD (`6d124de`) with only the files of this package. Observed in Foundry 14.371, in that copy: every component and state in the gallery, in Portuguese and English (after the last fixes in Portuguese; in English conditions, cards, dice, chat and controls); both colour schemes of Foundry; 420, 1024 and 1240 px wide; popped out (step buttons work, fonts load; read by script, not on a picture); Tab, Enter and the focus ring; GM and player; no errors in the console. The gallery is a file of its own and was not loaded before it was called. Pictures in `.local/wp-031/`.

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
