# Adding a language

The interface comes from one file per language in `lang/`. Each person at the table reads their own. Names and texts of cards are not translated: they stay as their author wrote them.

## Steps

1. Copy `lang/en.json` to `lang/<code>.json`, for example `lang/de.json`. The code is the one Foundry uses for the language: `de`, `fr`, `es`, `pt-BR`.
2. List it in `system.json`, under `languages`:

   ```json
   { "lang": "de", "name": "Deutsch", "path": "lang/de.json" }
   ```

3. Translate the texts, never the words before the colon.
4. Run `npm run check:i18n`. It names mistakes, which have to be mended, and lists the texts that are still missing.

A text you leave out is shown in English, so take out what you have not translated and add it later. Only English and Brazilian Portuguese have to be complete.

To see it in Foundry, run `npm run build`, start Foundry again (it reads `system.json` at the start only) and choose the language in the settings. Foundry's own menus need a translation of their own, which is a module.

## Rules for the texts

- **Words in braces** are filled in: `{name}`, `{count}`. Keep them as they are and put them where your language wants them. A new one is a mistake, as nothing would fill it in. Two have a twin for other word orders: where English has `{who}` you may write `{whose}` ("of the target"), and for `{to}` you may write `{into}` (the receiver without "to").
- **Plurals** are a group with one text for each form: `one` and `other` in English. Use the forms of your language, as named by `Intl.PluralRules`: Polish needs `one`, `few`, `many` and `other`, Japanese only `other`. The check says which are missing.
- **The text of a card** (`CardText`) is put together from excerpts: "for each target, add 2 bonus dice". An excerpt may start a sentence or stand in the middle of one, so write it without a capital, as in English. Try some cards in the script editor before you call it done.
- **Room:** windows hold texts about 40% longer than the English ones. Buttons and the labels of numbers have the least, so prefer the short word there.
