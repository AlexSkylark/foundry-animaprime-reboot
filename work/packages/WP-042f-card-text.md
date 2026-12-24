# WP-042f · Card text from the automation

|                |                                                                     |
| -------------- | ------------------------------------------------------------------- |
| **Lead**       | orchestrator; built by one worker on the model the owner named      |
| **State**      | built; not run in Foundry                                           |
| **Branch**     | `wp/042f-card-text`, in the working copy `.local/wt/042f`           |
| **Depends on** | WP-042 (editor), WP-042b (one list of effects; base of this branch) |

## Goal

The owner, 2026-12-23: a dictionary with which a friendly text for the fields "Effect" and "Also" of a card can be put together from what its automation does; a button copies it into the text box. "This dictionary must use excerpts to create a text that reads naturally. Proper names of the system (such as AÇÃO, CARGA, FOCO) are in all caps."

So this is rules text as printed on a card, for players. It is not the summary in words of the script editor, which reads block by block and stays as it is.

## Read first

- `CLAUDE.md`, `src/scripting/README.md`, `src/scripting/registry.mjs` (every block, value, test and field), `summarize.mjs`, `docs/gm-guide-abilities.pt-BR.md`, `docs/card-effects.md`
- `src/apps/item-sheet.mjs`, `item-fields.mjs`, `item-draft.mjs`, `templates/items/`, `src/apps/card-cost.mjs` (loaded on demand; its "use" button is the pattern)
- The tone: the texts of `packs-src/` ("Remove up to 2 STRIKE from self. Then, for each die removed, remove 1 THREAT."). The terms: `lang/en.json`, `lang/pt-BR.json`

## Scope

- **The dictionary**: excerpts in `lang/en.json` and `lang/pt-BR.json`, whole phrases and not single words, so that each language has its own order, gender, number and prepositions. English and Portuguese are equally natural; Portuguese is what the owner reads. Common shapes get an excerpt of their own ("Recupere todo o seu FOCO", "O alvo perde 2 dados de GOLPE", "Se acertar, …", "Para cada …, …") before the general one.
- **The composer**: a pure, tested module. Script and card in, text out. Requirements, choices, repeats, conditions, strength and duration, extra turns, boosts and what fires a card included.
- **Terms in all caps**: resources, actions and conditions of the game, wherever the text names them; ordinary words are not. Write down the list of what counts as a term and keep it in one place.
- **The button**: at the boxes Effect and Also of a card's window, for a GM, when the card has a script. It puts the text into the box as if typed: nothing is stored before Save. What was in the box is never lost without a way back. Say which part of the script goes to which box, per type of card, and why.
- What cannot be said well is said plainly, or is left out **and told** to the GM beside the button. Never a text that says something the script does not do.

**Out:** new blocks, the script summary, the recommended cost, changes to cards that exist.

## Acceptance

- [x] Every block, value, test, option and condition of the registry has words in both languages; a test fails when a new one has none
- [x] No text ever holds a key, a `{place}`, a double space or a double full stop; a test over generated scripts and over `tests/scripting/saved-v1.json`, the packs and `templates/scripts/examples.json`
- [x] A table with the texts of all shipped cards and examples, in both languages, in the Result, read line by line for whether a person would write it so
- [x] Budgets of `docs/architecture.md` §6 hold; what is new is loaded by a GM only, on demand
- [x] The six checks pass
- [x] A picture of the button in the card's window, in Portuguese

## Decisions of the owner while it was built (2026-12-23)

They replace what the brief says above where the two differ.

- The first block of the script, with everything inside it, is "Effect"; the blocks below it are "Also".
- Whatever is lost is lost "up to" an amount. A price that a requirement makes sure of is "spent".
- Transferring is a block of its own (`transferPool`, WP-042g): only it reads "steal", "hand over", "transfer".
- A card defines whether its target is friendly or hostile (`system.targetSide`, WP-042h), and the text names the side.
- "In words" in the script editor shows this text. The old summary block by block (`summarize.mjs`) is gone, with its tests and its texts.

## Result

**The composer** is `src/scripting/text/`: `compose.mjs` decides what goes into which box, in which order and with which timing, and what is left out; `say.mjs` makes a clause of every block, value and test. It is pure and knows no Foundry. **The dictionary** is the group `ANIMAPRIME.CardText` in both language files: 492 excerpts, whole phrases chosen by who, which pool, one or several, and number or value. How it works and how to add words is in `src/scripting/README.md`, "The text of a card".

**The button.** `src/apps/card-text.mjs` turns the text into what the windows show. In the window of a card a GM sees below "Effect" and "Also": "What the automation says", the text, "Copy to the box", and a line for each block that the text does not say. The copy is typed into the draft: nothing is stored before Save. What the box held can be put back with "Put back what was there" until the window is saved, cancelled or closed. When the box already holds the text, it says so and offers nothing to copy. The text goes by the card as it is typed (type, side of the target, what sets it off, cost, what a boost goes with), not as it is stored. A player gets none of this, and the file is loaded only when a GM opens a card that has automation and can be changed.

**"In words"** in the script editor is the same text from the same function, live: under the names of the boxes where the card has two, then what the requirements ask when the text says it another way, then what the text does not say, in the words used below the boxes. A script with a problem has no text; it still says which part to fix. The examples of the palette are told in this text too, as the card being edited would say them; searching them works as before.

### Which part of the script goes where

| Type of card | Boxes | What goes where |
| --- | --- | --- |
| power, extra, reaction | Effect, Also | The first block of "Effects" is Effect, the rest is Also |
| boost | Effect, Also | The same, over "before the roll" and then "after the roll" of the boosted action |
| achievement | Effect, Also | The same, over "before the roll" and then "after the roll" |
| maneuver, strike | Also | Everything: these types have no box "Effect" |

- A block that only chooses or rolls a number goes with the block after it. A price goes with what it is paid for.
- Requirements are no effect. They open the first box: "Usable only if …", and for a card that fires by itself "Fires by itself after a STRIKE against you, but only if …". Three kinds are said another way instead and are then shown under "In words" only: the side of the target ("a hostile target"), exactly one target ("a target"), and a pool that is spent ("Spend 1 FOCUS die").
- Timing is said where a card has a roll: "before attempting this STRIKE", "after this STRIKE resolves". A sentence about the result of the roll needs none. A boost says it only when it does something after the roll too.
- Each box reads alone. Where "Also" needs something of "Effect", it names it again: "for each STRIKE die you removed", "the number chosen for the effect", "the result of the dice rolled for the effect". The target is "a hostile target" where it is first named and "the target" after that.

### Names in capitals

|  | English | Portuguese |
| --- | --- | --- |
| Pools | STRIKE, CHARGE, THREAT, FOCUS, PROGRESS, EDGE, GUARD | GOLPE, CARGA, AMEAÇA, FOCO, PROGRESSO, VANTAGEM, GUARDA |
| Actions | ACTION, MANEUVER, STRIKE, ACHIEVEMENT, POWER, BOOST, REACTION, EXTRA | AÇÃO, MANOBRA, GOLPE, PROEZA, PODER, REFORÇO, REAÇÃO, EXTRA |
| Conditions | the fifteen of `ANIMAPRIME.Condition`, as BURNING, MARKED | as EM CHAMAS, MARCADO |

In lower case: wounds, rerolls, counter points, countdown turns, defense, difficulty, resistance, bonus dice, modifier, turns, rounds, and how a unit looks to others ("exposed").

### The shipped cards

| Card | On | Box | English | Portuguese |
| --- | --- | --- | --- | --- |
| Focus Mind | power | Effect | Usable only if you have fewer FOCUS dice than your maximum. Recover all your FOCUS. | Use somente se você tiver menos dados de FOCO do que o seu máximo. Recupere todo o seu FOCO. |
| Power Strike | boost | Effect | Add 2 bonus dice to a STRIKE. | Adicione 2 dados de bônus a um GOLPE. |
| Tactical Assist | reaction | Effect | Spend 1 FOCUS die to apply the SUPPORTED condition to a target. | Gaste 1 dado de FOCO e aplique a condição APOIADO a um alvo. |
|  |  | _(asked, said another way)_ | Usable only if you have at least 1 FOCUS die and there is exactly 1 target. | Use somente se você tiver pelo menos 1 dado de FOCO e houver exatamente 1 alvo. |
| Attack Support | reaction | Effect | Add 1 EDGE die to a friendly target. | Adicione 1 dado de VANTAGEM a um alvo amigável. |
|  |  | _(asked, said another way)_ | Usable only if there is exactly 1 target and the target is friendly. | Use somente se houver exatamente 1 alvo e o alvo for amigável. |
| Defensive Maneuvers | power | Effect | Remove up to 2 STRIKE dice from self. | Remova até 2 dados de GOLPE de si mesmo. |
| Defensive Maneuvers | power | Also | Remove up to 1 THREAT from self for each STRIKE die you removed. | Remova até 1 de AMEAÇA de si mesmo para cada dado de GOLPE que você removeu. |
| Ramming | strike | Also | Add 1 THREAT to self after this STRIKE resolves. | Adicione 1 de AMEAÇA a si mesmo depois que este GOLPE for resolvido. |
| Supercharge Engine | boost | Effect | Add 2 bonus dice to a STRIKE or an ACHIEVEMENT. | Adicione 2 dados de bônus a um GOLPE ou a uma PROEZA. |

### The examples of the editor

Each on a type of card it fits, with a side for its target where that shows something.

| Card | On | Box | English | Portuguese |
| --- | --- | --- | --- | --- |
| Bonus dice against each target / Dados de bônus contra cada alvo | strike | Also | Add 2 bonus dice to this STRIKE. | Adicione 2 dados de bônus a este GOLPE. |
| Bonus against the Marked / Bônus contra quem está Marcado | strike, hostile | Also | If a hostile target has the MARKED condition, add 2 bonus dice to this STRIKE against that target. | Se um alvo hostil tiver a condição MARCADO, adicione 2 dados de bônus a este GOLPE contra esse alvo. |
| Stronger with each wound / Mais forte a cada ferimento | strike | Also | Add 1 bonus die to this STRIKE for each wound you have, up to a maximum of 3. | Adicione 1 dado de bônus a este GOLPE para cada ferimento que você tiver, até o máximo de 3. |
| A near miss still hurts / O quase-acerto ainda dói | strike, hostile | Also | If the STRIKE does not hit a hostile target and the roll has at least 2 successes, apply the BURNING condition to that target. | Se o GOLPE não acertar um alvo hostil e a rolagem tiver pelo menos 2 sucessos, aplique a condição EM CHAMAS a esse alvo. |
| Pressure on a hit / Pressão ao acertar | strike, hostile | Also | If the STRIKE hits a hostile target, add 2 THREAT to that target. | Se o GOLPE acertar um alvo hostil, adicione 2 de AMEAÇA a esse alvo. |
| Give the targets a condition / Dar uma condição aos alvos | power, hostile | Effect | Apply the WEAKENED condition to each hostile target. | Aplique a condição ENFRAQUECIDO a cada alvo hostil. |
| Threat on every enemy / Ameaça em todos os inimigos | extra | Effect | Add 1 THREAT to each enemy. | Adicione 1 de AMEAÇA a cada inimigo. |
| Rally the allies / Animar os aliados | power, friendly | Effect | Add 1 STRIKE die to each friendly target, and remove up to 1 THREAT from each of them. | Adicione 1 dado de GOLPE a cada alvo amigável, e remova até 1 de AMEAÇA de cada um deles. |
| Heal a wound / Curar um ferimento | power, friendly | Effect | Heal 1 wound from each friendly target. | Cure 1 ferimento de cada alvo amigável. |
| The card takes its price / A carta cobra um preço | strike | Also | Add 1 THREAT to self after this STRIKE resolves. | Adicione 1 de AMEAÇA a si mesmo depois que este GOLPE for resolvido. |
| Pay with focus / Pagar com foco | power | Effect | Spend 1 FOCUS die. | Gaste 1 dado de FOCO. |
|  |  | _(asked, said another way)_ | Usable only if you have at least 1 FOCUS die. | Use somente se você tiver pelo menos 1 dado de FOCO. |
| A single target / Um único alvo | power | Effect | Usable only if there is exactly 1 target. | Use somente se houver exatamente 1 alvo. |
| Only against the Marked / Só contra quem está Marcado | strike, hostile | Also | Usable only if the hostile target has the MARKED condition. | Use somente se o alvo hostil tiver a condição MARCADO. |
| Last Breath / Último Suspiro | power | Effect | Usable only if your number of wounds plus 1 is at least your maximum number of wounds and your amount of THREAT is at least your defense. | Use somente se o seu número de ferimentos mais 1 for pelo menos igual ao seu máximo de ferimentos e o seu total de AMEAÇA for pelo menos igual ao seu valor de defesa. |
| Let luck decide / Deixar a sorte decidir | maneuver | Also | Roll 1d6 after this MANEUVER resolves. If the result is 5 or more, add 1 CHARGE die to self. | Role 1d6 depois que esta MANOBRA for resolvida. Se o resultado for 5 ou mais, adicione 1 dado de CARGA a si mesmo. |
| Spikes: whoever strikes gains threat / Espinhos: quem ataca ganha ameaça | reaction, fires: struck | Effect | Fires by itself after a STRIKE against you. Add 1 THREAT to the attacker. | Dispara automaticamente depois de um GOLPE contra você. Adicione 1 de AMEAÇA ao atacante. |
| A condition for a short time / Uma condição por pouco tempo | power, hostile | Effect | Apply the MARKED condition to each hostile target until the end of its next turn. | Aplique a condição MARCADO a cada alvo hostil até o fim do próximo turno dele. |
| Choose between two effects / Escolher entre dois efeitos | power | Effect | Choose one: add 1 THREAT to each target; or remove up to 1 THREAT from self. | Escolha uma opção: adicione 1 de AMEAÇA a cada alvo; ou remova até 1 de AMEAÇA de si mesmo. |
| Trade focus for strike dice / Trocar foco por dados de golpe | extra | Effect | Remove any number of FOCUS dice from self. | Remova qualquer quantidade de dados de FOCO de si mesmo. |
| Trade focus for strike dice / Trocar foco por dados de golpe | extra | Also | Add 1 STRIKE die to self for each FOCUS die you removed. | Adicione 1 dado de GOLPE a si mesmo para cada dado de FOCO que você removeu. |
| Steal strike dice from the target / Roubar dados de golpe do alvo | power, hostile | Effect | Steal up to 2 STRIKE dice from a hostile target. | Roube até 2 dados de GOLPE de um alvo hostil. |

All 33 lines were read one by one in both languages. Beyond them a test checks 2,285 generated cards for broken text; many of them were read while the dictionary was written, not all.

### What the text does not say

A block that no sentence makes clear is left out as a whole and told to the GM with its place and the reason, below the box and under "In words": a note (it is shown on the chat card and is no rule); a way out inside another block, and what follows it; tests that mix "all" and "any"; cases inside cases; a calculation too long to say; an amount below zero; a number chosen or rolled by a block that was left out; a repeat of more than one simple effect; an option that does too much for one sentence. A way out at the top of the list is not left out: it becomes the condition of what follows ("If the target does not have the SHIELDED condition, …"). A note inside another block is left out without a line.

### Sizes, minified

|  | Before | After | Limit |
| --- | --- | --- | --- |
| What every client loads | 58,967 | 59,083 | 60,000 |
| Back office, code | 55,734 | 59,259 | 60,000 |
| Back office, styles | 14,004 | 14,388 | 15,000 |
| Of that, the script editor's own code and styles | 24,282 and 5,926 | 24,599 and 5,949 | 25,000 and 6,000 |
| `scripted-action.mjs` | 32,741 | 32,939 | 35,000 |
| The text of a card (`src/scripting/text`), loaded on demand | not there | 29,773 | none yet |
| `lang/en.json`, `lang/pt-BR.json`: the excerpts | not there | 25,812 and 26,932 | none |

"Before" is `main` at the merge of WP-019b. The 116 bytes for every client are two more files that the entry names, because it shares them with the new one; no code of this package is in the entry.

### Verified

The six checks pass: lint, format, layer boundaries, i18n, 4,273 tests in 109 files, production build. Six mutations of lines of this package, each caught by a test.

Looked at in a headless Chrome with a profile of its own, as static pages drawn with the real templates and the built styles, in Portuguese: `.local/wp-042f/carta-texto.png` (the window of a card with both states of the button), `em-palavras.png` (the script tab) and `exemplos.png` (the examples). The scripts that draw them are beside them.

**Not seen in Foundry:** everything. In particular that the file is loaded when a card is opened, the click on the two buttons and the focus after it, the text following the fields while they are typed, the dark theme, and a window that is popped out.
