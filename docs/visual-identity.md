# Visual identity

**Status: waiting for the owner's proofs.** The owner will supply visual proofs ("provas") for a new identity once the
project is under way. Nothing in the legacy look is to be carried over by default.

Until they arrive:

- Build structure and behaviour only. Use the provisional tokens in `styles/tokens.css`; do not invest in appearance.
- Never hard-code a colour, font, radius or spacing outside `styles/tokens.css`.
- Do not port legacy SCSS. It is in `reference/legacy-v11/templates/**.scss` for layout reference only.

## When the proofs arrive (WP-030)

`lead-interface` hands them to `visual-designer`, who turns them into a written system **before** any component is styled:

1. **Inventory**: list every proof, what surface it shows, and which screens of §8 of legacy-analysis.md it covers or leaves open.
2. **Tokens**: colours (with light and dark values and contrast ratios), type scale and fonts (licensed for
   redistribution, shipped as `.woff2` in `assets/fonts/`), spacing, radii, shadows, motion. Written into `styles/tokens.css`.
3. **Components**: the reusable pieces — action card, die pip per kind, pool counter, wound track, condition chip,
   tracker row, chat card frame, buttons, tabs — each with states and the tokens it uses. Written into this file.
4. **Gaps**: surfaces the proofs do not cover, with a proposal for each. Sent to the owner through the orchestrator
   **before** implementation.
5. Only then do `ui-engineer` packages style components, one per package, with a screenshot in the result.

## Constraints the identity must respect

- Dice kinds must be distinguishable without relying on colour alone (shape, icon or label as well).
- Text contrast at least 4.5:1 against its background in both core themes, unless the identity defines its own
  surfaces — then on those.
- The six surfaces players stare at during play come first: action card, chat card, tracker, action HUD, character
  sheet, roll dialog.
- Performance budgets in architecture.md §6 apply: no multi-megabyte textures, no web fonts fetched at runtime.

## Recorded decisions

_None yet. Append: date, what the owner approved, link to the proof._
