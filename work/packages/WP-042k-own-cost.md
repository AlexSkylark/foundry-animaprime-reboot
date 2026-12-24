# WP-042k · The recommended cost by default

Asked by the owner on 2026-12-24: "the same logic for the cost as for the automatic texts: follow the recommended one by default, but let the GM change it."

- A new card costs what is recommended, and the cost follows its numbers, its automation and what the GM says in the tab "Cost". The field has a dashed line and says "Recommended".
- To type another cost, or to press − or +, makes it the GM's own (`system.ownCost`). Below stands "Recommended: 3", which a click takes.
- **Cards that exist keep their cost.** Only those whose cost is the recommended one already follow it from now on.
- While the automation has a problem the last cost stays: nobody knows what the card does.
- The cost is calculated and stored in the window of the card, on the GM's page. When the category of an NPC changes, its cards keep their cost until each is saved again; opened, a card says at its foot that the automatic cost has changed.
- The rules still take the stored cost and know nothing of a recommendation.

## Result

Lint, format, i18n, boundaries and tests pass; drawn offline. **Not run in Foundry**: Q34 of the smoke checklist.
