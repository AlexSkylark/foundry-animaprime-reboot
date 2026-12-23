# WP-042d · Turns and warnings in the script editor

|                 |                            |
| --------------- | -------------------------- |
| **Lead**        | lead-interface             |
| **State**       | built, not seen in Foundry |
| **Base commit** | `bd24c14`                  |
| **Branch**      | `wp/042d-turns-block`      |
| **Depends on**  | WP-027, WP-042 (built)     |

## Goal

A GM builds everything that WP-027 added with the editor, understands it without knowing how to program, and is told when a card may give away a secret.

## Scope

- What "For the script editor" in the Result of WP-027 lists and the editor lacked: `changeTurns`, and the warnings of `findWarnings`.
- The explanations of the new blocks, the same in the editor and in the GM's guide; the recommended cost while a script with turns is edited.
- Three defects of the card's window seen in Foundry on build db59a64: Escape opens Foundry's main menu over the question; the first click after typing is lost in the tab "Custo"; the focus after "Usar custo", and the question of a popped-out window.

Not: `src/scripting`, the tracker, the sheets of units.

## Result

Built and checked without a browser: **ready to look**.

### The list of WP-027

| Item | State |
| --- | --- |
| `events`, `fires`, `lasts`, `length`, `choose`, `chooseNumber`, `chosen`, `choiceAfterDice`, `noName`, `nobodyChooses` | Were drawn and marked already |
| `changeTurns` | Is drawn from the registry without a line of its own, as intended; now with tests, and an explanation that says when each of the three counts |
| `extraAction` among the GM's own additions to the cost | Was there already |
| `findWarnings` | New |

### Warnings

- They stand at the block and at the control they are about, like problems, and never together with them: a script with a problem has no warnings yet.
- A problem is bold with a red "!", and its block has a red line. A warning has the word "Aviso:", plain letters and a broken line; its block stays as it is. The foot says "Avisos: 1. A carta pode ser salva e usada mesmo assim."
- "Ir ao próximo problema" or "aviso" goes to the control, or to the handle of the block. Both have the reason as their description (`aria-description`), so it is spoken there. For problems this is new too: until now only "invalid" was.
- **Found on the way:** that button never got beyond the first problem, as the focus was on the button itself by then, nor beyond the first of two in one block. Mended.

### The three defects

1. **Escape.** Foundry closes all windows with Escape and opens its main menu when none has closed. A window that stays now gives Foundry no answer, so nothing follows. Listening for the key in the window, as `question.mjs` does, would not help: after a click on an empty spot the key does not reach the window.
2. **The lost click.** A field tells of what was typed when it is left, which is while the mouse is down on the next control. Both the window and the script editor now draw only after the click (`src/apps/press.mjs`). In the editor the controls stayed the same ones, but a reason that came or went moved them away from under the mouse. "Desfazer" now also counts when it was pressed to leave the first changed field, although the page still shows it as not possible.
3. **The focus** goes to the tab "Custo" when "Usar custo" goes away. **The question** stands in the browser window of the card.

### Checked, and how

- `npm run check` passes, with new tests for every point above; 14 faults put in on purpose were all caught.
- In jsdom with the real templates: turns, warnings, from problem to problem, a field left by a click; 720 random steps, the same page as a new drawing each time. With Foundry's own window classes of 14.371: the lost click, "Usar custo", Escape.

### Sizes (production)

|  | Now | Limit |
| --- | --- | --- |
| Script editor | 24.7 kB code, 5.8 kB styles; `press.mjs`, 0.4 kB, belongs to the card's window and is loaded with it | 25 and 6 kB |
| Back office | 54.8 kB code, 13.9 kB styles | 60 and 15 kB |
| Recommended cost, `gm.mjs` | unchanged, 27.0 and 24.7 kB | 30 and 25 kB |

The script editor is as good as full: the next thing in it needs room made first.

### Not verified

Anything in a browser: the look of a warning, a screen reader, whether every first click counts with a real mouse, a pen or a finger, Escape in Foundry, the question in a popped-out window, the turns in a fight. Steps Q19 to Q24 of `work/smoke-checklist.md`.

### For the owner

- A warning does not ask again when the card is saved. **Recommended: leave it**, as it is told in the editor all the time, and such a card may be meant.
