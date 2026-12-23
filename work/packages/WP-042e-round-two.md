# WP-042e · The script editor after the second round in Foundry

|                 |                             |
| --------------- | --------------------------- |
| **Lead**        | lead-interface              |
| **State**       | built, not seen in Foundry  |
| **Base commit** | `786ccb0`                   |
| **Branch**      | `wp/042e-round-two`         |
| **Depends on**  | WP-042d, WP-027c (accepted) |

## Goal

Put right what the tester saw in the script editor (`.local/rodada-2/07-editor-de-automacao.png`).

## Result

- **The empty box beside every number** is now a small calculator with an arrow, both drawn by us, with "Quantidade: de onde vem o número" as its tooltip. The accessible name of the list is the same as before. A number stays on one line with its box. Where a card can only be read the box is left out: the sentence says it already.
- **The GM's notice about a script that was stopped** says where in the editor's words: "(Em: Antes da rolagem, bloco 1: Para cada alvo, bloco 1: Alterar esta rolagem)". Blocks inside others are named from the outside in. A mistake of the script as a whole says "Automação". A notice for the GM may now hold other notices (`Notice`, `tellGM`).
- **Order:** air before "+ Força"; no quotes around a box to write in, which is now as high as its text (Foundry gave every one the height of three lines); the buttons of a block in two equal columns, in pairs: Subir and Descer, Pôr no bloco acima and Tirar de dentro, Duplicar and Copiar, Colar and Excluir. "Colar" and "Excluir" have changed places.

To make room in the styles, rules that said the same were put together. That changes nothing in the pictures.

## Sizes, minified

|                       | Before | After  | Limit  |
| --------------------- | ------ | ------ | ------ |
| The editor's own code | 24,706 | 24,738 | 25,000 |
| Its styles            | 5,844  | 5,926  | 6,000  |
| `gm.mjs`              | 23,929 | 24,004 | 25,000 |

## Verified

`npm run check` (4033 tests) and `build:prod`. Nine mutations of the changed lines, each caught by a test.

Looked at in a headless Edge with a profile of its own, as a static page: the editor's real templates and styles with the stylesheet and signs of the installed Foundry, wide and narrow, in both themes, and read only. The page shows the fault of the tester's picture without the change. Pictures: `.local/wp-042e/`.

Not seen in Foundry: the open list, the tooltip and the notice (Q27 to Q29 of the smoke checklist).
