# WP-036f · Sheets and tracker after the third Foundry round

|                 |                                            |
| --------------- | ------------------------------------------ |
| **Lead**        | lead-interface                             |
| **State**       | built, checked without Foundry             |
| **Base commit** | 66ed5b0                                    |
| **Branch**      | `wp/036f-round-three`, in `.local/wt/036b` |
| **Depends on**  | WP-036c, 036d, 036e, 042e                  |

## Goal

Seven findings of the third round in Foundry: one medium, six low. Added while it was built (2026-12-23): what the tracker tells of wounds and threat (Q69), and a calmer row.

## Result

| Finding | What it does now |
| --- | --- |
| 1. The + beside the chips did nothing on a locked sheet | The list opens at the click, for the GM only, whatever padlock and pencil say, and unlocks nothing else. The strip stands for the GM with the + alone when a unit has no chip, or the first condition could not be given. In a locked compendium there is no + |
| 2. After a deletion by keyboard the focus fell to the page | It goes to the bin of the next item, else of the one before. With none left: the tab for cards, the + of the list for traits and resistances, which have no tab. Not if somebody has the focus elsewhere meanwhile |
| 3. Words about extra turns cut the name in the tracker | They stand in the second line. Where that has no room they go into the first as a number with a sign ("+1" and an arrow). No word is cut any more, only names |
| 4. The tooltip of a name covered the threat of its row | Only when the name is cut, and at its left. The same for the name in the top line, there only the first half applied |
| 5. "Principal e aliados escolhem quem age" with allies alone | The line follows the band: "Principal", "Aliados", "Principal e aliados", "Adversários" |
| 6. Two options without a name, two identical problems | "Opção 2: Dê um nome a esta opção…" |
| 7. A tick on "Descartar", a cross on "Continuar editando" | A bin and a pencil. The other questions of ours (restore basic actions, ask again, end the combat) are answered with yes or no, where tick and cross are right |

### Wounds and threat (Q69)

- Every unit's name has the colour of its threat stage, for the GM and players, also after it has acted; knocked out it is struck out without colour. The stages 2 to 5 have new colours: each is at least 9.5 from its neighbour in OKLab (stage 1 to 2: 7.7) and has 4.65:1 or more on each ground of a row. For that the row that acts is a little darker.
- The GM reads "2/5", "3/10" and the word of the stage. A player reads the wounds suffered of everybody, the threat of friends as a number, that of enemies as a word. The maximum of an enemy and its defense are not in the data of the row. Of a knocked-out enemy, or one with all its wounds, there is no number, as it would be the maximum.
- In the reduced window, the dialogs and the gallery "2 ferimentos" stands instead of a word for health. `healthReadout`, its texts and tests are gone (rules-spec §8).

### A calmer row

Three levels of type, columns, no lines, buttons only where the row is used: "Tracker row" in `docs/visual-identity.md`. Two variants were drawn as pictures. **Built is A, our recommendation; the owner had not chosen when this was written.** The other differs in the styles only.

## Sizes

| `npm run build:prod`                 | Before            | After             | Limit             |
| ------------------------------------ | ----------------- | ----------------- | ----------------- |
| Windows of a player, code            | 82,742            | 83,803            | 85,000            |
| Windows of a player, styles          | 31,808            | 31,867            | 32,000            |
| What everyone loads, code and styles | 56,084 and 39,415 | 56,084 and 39,275 | 60,000 and 40,000 |
| The back office, code                | 55,139            | 55,310            | 60,000            |
| The editor's own code                | 24,738            | 24,855            | 25,000            |

The editor's styles are untouched (5,926 of 6,000). Room in the styles came from rules written several times: in the sheet, in the dialogs, and the bands of the card types, which cards and dialogs now share. The sheet of a player, of an editing GM and of a vehicle is the same to the pixel before and after; in the dialogs every computed value is.

## Checked

- `npm run check` and `npm run build:prod`. 14 of the tests for the seven findings fail on the old source, at least one for each finding.
- Pictures from a headless browser with Foundry's own styles, in Portuguese: the tracker at 300 px for GM and player, at rest and with its buttons, with long names, four conditions, scale and turns gained and lost; the sheet with the list open and with the + alone; the strike and maneuver dialogs.
- `tests/apps/level-colours.test.mjs` computes contrast and distance of the stage colours from the tokens.

## Not checked

Nothing of this was run in Foundry: C16, C20, C22 to C29, E15, E16, F3, P2, Q30 and Q31 of the smoke checklist. Above all the focus after a deletion, the tooltips and the buttons that appear under pointer, finger and keyboard, which depend on the running application.
