# WP-042f · Card text from the automation

|                |                                                                     |
| -------------- | ------------------------------------------------------------------- |
| **Lead**       | orchestrator; built by one worker on the model the owner named      |
| **State**      | in progress                                                         |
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

- [ ] Every block, value, test, option and condition of the registry has words in both languages; a test fails when a new one has none
- [ ] No text ever holds a key, a `{place}`, a double space or a double full stop; a test over generated scripts and over `tests/scripting/saved-v1.json`, the packs and `templates/scripts/examples.json`
- [ ] A table with the texts of all shipped cards and examples, in both languages, in the Result, read line by line for whether a person would write it so
- [ ] Budgets of `docs/architecture.md` §6 hold; what is new is loaded by a GM only, on demand
- [ ] The six checks pass
- [ ] A picture of the button in the card's window, in Portuguese
