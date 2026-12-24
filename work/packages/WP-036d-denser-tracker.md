# WP-036d · A denser tracker, and the threat of enemies at a glance

|                 |                                                   |
| --------------- | ------------------------------------------------- |
| **Lead**        | lead-interface                                    |
| **State**       | built, seen as a static page only, not in Foundry |
| **Base commit** | 8ab1b7b                                           |
| **Branch**      | `wp/036d-denser-tracker`, in `.local/wt/036b`     |
| **Depends on**  | WP-036c                                           |

## Goal

The owner, on 2026-12-22, after seeing the pictures of the tracker:

1. "Pode condensar mais o texto e as células de turno, pra que mais turnos sejam visíveis na tela."
2. "em vez de time azul e time vermelho, use a nomenclatura de adversarios e Principal / Aliados"
3. "O sistema antigo dava um feedback pros jogadores com as faixas de quanto threat aquela unidade tem em relação à defesa. Isso não deveria ter saído."

## Result

### What was built

- **Rows:** a unit is two lines, 44 px, whatever it has; a goal one line, 27 px. Nothing wraps. What has no room ends in an ellipsis and is whole in the tooltip and the spoken name. The full rules: "Tracker row" in `docs/visual-identity.md`.
- **Short words** (`Tracker.Short`) for where a unit stands, its turns and its scale. The words of WP-036c are the tooltip and the spoken name.
- **Conditions:** three icons, or two and "+2". The time each lasts is in the tooltip as before.
- **Wounds:** circles up to six, from seven on one circle and "4 / 9" (before: from ten on).
- **Around the rows:** the round stands beside the GM's buttons, bands are 24 px, step buttons 26 px.
- **Names:** Principal, Aliados, Adversários. With allies alone, the band is theirs.
- **Readings of enemies:** a component of its own, `ap-reading`, with a sign, the word, marks that fill up and a colour for each of the six bands. "Totalmente aberto" is a red box with all five marks, "Indefeso" has four and no box. The GM has the marks beside the number.
- **Time of conditions on enemies:** players see it like the GM (Q67), in the tracker, the reduced window and the chips. The strength stays secret (Q46), and so do the turns an enemy has each round.
- **Reduced window:** the same look, as it uses the same component. The strike dialog has these words as text only, and stays.

**What was shortened:** both words and the buttons do not fit with "Estado crítico" and "Totalmente aberto". So the wounds of an enemy are sign, marks and colour in every row, with the word in the tooltip and the spoken name. In every row and not only in the narrow ones, so that the readings of threat stand below one another.

### Measured

A static page of the real templates and styles with Foundry's own stylesheet, drawn by a headless Edge with a profile of its own. 300 x 900 px, Portuguese.

|                                                | Before       | After                 |
| ---------------------------------------------- | ------------ | --------------------- |
| 6 against 6 with two goals, GM: units in sight | 8 or 9       | all 12, and the goals |
| The same, player                               | 9            | all 12, and the goals |
| 18 against 18, GM                              | 11           | 16                    |
| 18 against 18, player                          | 13           | 18                    |
| Height of a unit                               | 54 to 113 px | 44 px                 |

No row or button runs over its box, with and without a scroll bar, in both languages; every button is at least 24 x 24; no text is below 12 px. In the pictures only the names "Benedita Sete-Marés de Altaluz" and "Arauto da Maré Escura e Profunda" are shortened.

Contrast of the words of the levels: 6.77 or more on the panel, 4.71 or more in the row of who acts; dark text on the red box 5.75.

Pictures: `.local/wp-036d/`, `antes-*` and `depois-*`.

### Checked

- `npm run check` passes: 3,885 tests in 94 files, 1,217 keys in both languages.
- Tests: the six bands with word, marks and key, for players and the GM; nothing of the kind for friends; no digit in what a player's page gets of an enemy but the time of a condition, in both languages.

### Sizes

Production build, in bytes:

|                          | Before | After  | Limit  |
| ------------------------ | ------ | ------ | ------ |
| Everyone, code           | 53,738 | 53,738 | 60,000 |
| `animaprime.css`         | 38,682 | 39,415 | 40,000 |
| A player's windows, code | 84,041 | 84,897 | 85,000 |
| A player's windows, css  | 30,565 | 30,609 | 32,000 |

**103 bytes of code are left for the windows of players.** The styles did not shrink: the readings took what the rows saved.

### Not checked

- Foundry: C15 to C17, C20 to C22, F1 and F2 of the smoke checklist. Tooltips, keyboard, screen reader, hovering and the popped-out tab were not tried on the static page.
- The light theme was not drawn. The surfaces are the same in both; Foundry's header is not.

### Questions for the owner

1. **Wounds of an enemy without the visible word:** is sign, marks and colour enough? Recommendation: yes; the word is one hover away, and threat keeps the room.
2. **Seven wounds or more as "4 / 9" instead of circles:** recommendation: keep, it reads faster than counting.

## Gate

## Acceptance by the orchestrator
