# WP-042j · The text of the automation by default

Asked by the owner on 2026-12-24: the text that the automation makes is what a card says by itself; in the main tab the GM may write their own, and go back to the automatic one. It replaces the button "Copy to the box" of WP-042f.

- "Effect" and "Also" of a card with automation hold the automatic text, read-only, and follow the automation, the side of the target and the rest as they are typed. Below: "Write my own text", which starts from it.
- With words of one's own: what the automation says below the box, and "Back to the automatic text". Until the window is saved or closed, "Put back my text" undoes that.
- The text is stored with the card, in the language of the GM who saves it, so that players need no script and no dictionary. `system.ownText` holds for each box whose words it has.
- **Words that stand on a card already stay** and count as somebody's own, unless they are those of the automation. Empty boxes are automatic; they are filled when the card is next saved.
- The names of the fields on a card end in a colon ("Effect: ...").
- A player who writes into an automatic box makes it their own. While the automation has a problem, the last text stays.

## Result

Lint, format, i18n, boundaries and 4288 tests pass; drawn offline with the real templates and styles. The limit of the back office went from 74 to 75 kB (architecture.md §6). **Not run in Foundry**: Q33 of the smoke checklist.
