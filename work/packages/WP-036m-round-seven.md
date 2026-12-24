# WP-036m · The small findings of round 7

|                 |                                                               |
| --------------- | ------------------------------------------------------------- |
| **Lead**        | lead-interface                                                |
| **State**       | built, checked without Foundry                                |
| **Base commit** | 3f437ed                                                       |
| **Branch**      | `wp/036m-round-seven`, in `.local/wt/036b`                    |
| **Depends on**  | WP-036l (the button), WP-029b (the way back and its question) |

## Goal

The seventh round in Foundry found six small things around the tracker and the question of going back. They are fixed here, after making room in the files of a player's windows, which were almost full.

## Result

| Finding | Cause | Now |
| --- | --- | --- |
| 1. "Rodada 8" pale on the light parchment | Foundry colours it only in the row of buttons that it has there, ours lacks it, so it had the light text of the page | It takes the same colour of Foundry's scheme. The dark scheme looks as before |
| 2. The focus is lost after the question | Foundry answers when the button is pressed, and the modal window goes about 250 ms later; until then the page takes no focus | `isSure` in `src/documents/sure.mjs` answers when the window is gone. It asks for going back, ending a fight, asking the GM again, and restoring the basic actions, where the focus was lost as well |
| 3. A token's new picture late in its row | Foundry writes the picture into the combatant only once | The tracker makes the combatants of that token ready anew, the still of a video too; and those of an actor without a token when its portrait changes |
| 4. "Yes" and "No" in a Portuguese game | Foundry's own words | Labels of ours in both languages: "Voltar ao turno", "Recomeçar o turno", "Encerrar combate", "Pedir de novo" and "Não pedir", "Restaurar"; else "Cancelar" |
| 5. Always the plural, "Voltar" for starting over, "Desconhecido" | One text for all | One turn or several, each unit named once; a title and a text of its own for starting over; a unit that is gone has the name of its last card, else "uma unidade que saiu do combate" |
| 6. The scripts of WP-029 and 029b | Plain messages have no `toObject`; `active: true` put another fight aside | `cards` leaves plain messages out, for `shot()` and `shown()`; `active: false` |

## Decisions

- **"Voltar ao turno", not "Voltar".** On a button beside "Cancelar", a bare "Voltar" means leaving the window in Portuguese.
- **Ending a fight has a title and a text of ours too.** Foundry's `COMBAT.EndTitle` and `COMBAT.EndConfirmation` are English in the same way, and would stand above a Portuguese button.
- **Not changed:** the question of a card's window ("Descartar", "Continuar editando") and that about numbers changed by a player had labels of their own.
- **The going-back question stays a file of its own.** It now makes only the texts; `isSure` is in the entry, as four places need it.
- **Other text of ours on Foundry's ground:** none found without a colour. In the tracker measured in both schemes for GM and player; the basic actions, the notice about the connection and the texts in Foundry's messages and dialogs by reading.

## Savings

No change in look or behaviour.

- Code, 451 bytes: finding the focus again was written four times (`focusIn` in `draw-changes.mjs`); a trait and a card were used by two equal functions; the files of sheets had each a table to find a sheet's `prepare`, which `openWindow` finds by itself; "nobody can act" four times in `play.mjs`.
- Styles, 638 bytes: the polygon of the four cut corners stood in three more places and is now one rule in `base.css`; the colours of an outcome stood twice; three declarations of the tracker did nothing.
- Not taken: `confirm-delete.mjs` within the file for playing cards would give 389 bytes of code more, but whoever only deletes a card would load 17 kB for it.

## Sizes

| `npm run build:prod`        | WP-036l | WP-036m | Limit  | Left  |
| --------------------------- | ------- | ------- | ------ | ----- |
| Windows of a player, code   | 86,884  | 86,604  | 87,000 | 396   |
| Windows of a player, styles | 32,904  | 32,266  | 33,000 | 734   |
| Entry, code                 | 58,158  | 58,534  | 60,000 | 1,466 |
| Entry, styles               | 39,855  | 39,789  | 40,000 | 211   |

## Checked

- `npm run check` and `npm run build:prod`.
- **The focus**, with Foundry's own `DialogV2`, modal, in a headless browser, by real keys: yes, no and Escape. Without the wait it was on the page after yes and no, as found in round 7; with it on the button. `tests/late-dialog.mjs` does the same without a browser: five tests fail without the wait.
- **The savings:** for the tracker the computed colours, fonts, borders and sizes of all its elements before and after, GM and player, both schemes: only the title in the light one differs. For chat cards with every outcome, open and closed, and for the bar of a goal at seven lengths: the same picture, byte for byte.
- **Pictures:** in a test one is stored once as in Foundry; a new one, a video, another video and a portrait each reach their row.
- **The texts** in both languages in `tests/documents/going-back.test.mjs`.
- The two scripts are still valid JavaScript.

## Not checked

Nothing of this was run in Foundry: C61 to C64, and N41 with a plain message in the chat. Not tried: a popped-out tracker, another browser than Edge, a screen reader. The name of a unit that is gone comes from the chat; if its cards were deleted or it was hidden when it played them, it is "a unit that has left the fight".
