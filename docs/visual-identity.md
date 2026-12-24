# Visual identity

**Status (2026-12-22): the proofs have arrived and are written down here (WP-030). The whole document is the specification to build from.** Section 4 fills what the proofs do not show with our own proposals. The owner approved them in advance and adjusts them later.

- Never hard-code a colour, font, text size, line width, cut or motion outside `styles/tokens.css`. A width, height or distance that only one component uses may stand as px in that component's file; as soon as a second one needs it, it becomes a token (decided 2026-12-22, WP-031 D7).
- Do not port legacy SCSS, nor the legacy look. It is in `reference/legacy-v11/templates/**.scss` for layout reference only.
- The proofs are the owner's and are not in the repository. "Proof page 1" is the character sheet with the chat log; pages 2 to 4 are the owner's guide. No picture, icon or portrait from them may be committed.
- The guide says that texts, numbers and extra skills in the pictures are examples. The rules and the real card texts win.

**Where values come from.** The proofs are vector drawings at 1 unit = 1 CSS px, so all values are exact, not sampled from pixels. **Stated**: the guide writes it. **Drawn**: read from the drawing. **Proposed** or **ours**: by us, not in the proofs; the owner adjusts later.

## The five steps (WP-030)

1. **Inventory**: every proof, what it shows, which screens it covers or leaves open. Section 1.
2. **Tokens**: colours with contrast ratios, type, spacing, corners. In `styles/tokens.css`, explained in section 2.
3. **Components**: the reusable pieces, each with states and tokens. Section 3.
4. **Gaps**: what the proofs do not cover, with a proposal for each. Section 4. Sent to the owner through the orchestrator, who approved them in advance (2026-12-22).
5. Only then do `ui-engineer` packages style components, one per package, with a screenshot in the result.

## Constraints the identity must respect

- Dice kinds must be distinguishable without relying on colour alone (shape, icon or label as well).
- Text contrast at least 4.5:1 against its background in both core themes, unless the identity defines its own surfaces — then on those. (It does: see section 2.)
- The six surfaces players stare at during play come first: action card, chat card, tracker, action HUD, character sheet, roll dialog.
- Performance budgets in architecture.md §6 apply: no multi-megabyte textures, no web fonts fetched at runtime.

---

## 1. Inventory

| Proof page | Shows |
| --- | --- |
| 1 | Character sheet at 1024 x 736: title bar, portrait, traits, name header, passion, resistances, rerolls, four pools, two tabs, four action cards. Chat log, 344 wide, with three trait checks: failure, partial, success |
| 2 | Guide: the two typefaces and their sizes, one card up close, six named colours, notes on size, sample texts and chat |
| 3 | Guide: focus counter empty, in between and full; the other three counters; trait list with long names and scroll; resistances scrolled |
| 4 | Guide: portrait with wounds 0 of 2, 3 of 5 and 2 of 6; how the wound box grows; the defense diamond. Drawn 1.25 times larger than on page 1 |

| Screen | In the proofs | What is missing |
| --- | --- | --- |
| Character sheet | partly shown | Unlocked state, wounds and defense controls, personality traits, resistance ratings, conditions, edge, guard, counter, power scale, empty lists (G11 to G20, G38) |
| NPC and vehicle sheets, full | missing | All (G25). The pieces of the character sheet serve |
| The same, compact view for non-owners | missing | All (G26) |
| Goal sheet | missing | All (G27) |
| Item sheets: action, skill, resistance | missing | All (G31) |
| Action card | partly shown | Cost, trigger, three of the seven type colours, gear, "cannot use", one-use changes (G5, G6, G10) |
| Combat tracker | missing | All (G23, G24) |
| Action HUD | missing | All (G29) |
| GM HUD, GM tools | missing | All (G30) |
| Chat card: trait check | partly shown | Critical, "with help" (G4, G7) |
| Chat cards: maneuver, strike, achievement, action, condition | missing | Kinds of dice, lost dice, several targets, waiting for a reroll (G2, G7 to G9) |
| Roll dialogs, confirmation dialogs | missing | All (G28) |
| Script editor | missing | All (G32) |
| Settings | missing | Nothing of ours to draw but the accent colour question (G33) |
| Connection banner | missing | All (G33) |
| Component gallery (developers) | missing | Needs no design: it shows section 3 on both surfaces |
| Hidden shortcut _Refresh Basic Actions_ | missing | A teal button in the unlocked sheet (G19) |
| Foundry's sidebar and chat log around our cards | shown on page 1 | Proposed to be left to Foundry (G35) |

**The guide checked against the drawing.** These agree: type sizes 36, 20, 21, 25 and 13/17; 4 px between icon and card line; 17 px for each extra line; action area 401 px high; messages 320 px wide; dice 32 px with 10 px between; Rerolls centred over Threat Dice; the box of six wounds ends 4 px before the cut of the portrait. These do not agree, with each other or with the game:

| # | Contradiction | Reading used here |
| --- | --- | --- |
| C1 | The padlock is closed on page 1, yet all − and + are active. In the old system a locked sheet hides them | G11 |
| C2 | _Basic Attack_ is 185 high on page 2 and 196.5 on page 1. The pairs on page 1 (196.5 and 194.5) are taller than their text, stretched to fill 401 | The guide's rule: the taller card sets the pair. No stretching |
| C3 | The chat card shortens a name ("Local Knowl.: Varennia") | Names are never shortened; they wrap |
| C4 | "Total Failure" and "Total Success" are not names in the rules, which have four outcomes | The rules' names, G4 |
| C5 | _Roll Luck_ was no roll of the rules; it is one since 2026-12-22 | G18 |
| C6 | RNG shows 0; range is now Short or Long. _Focus Mind_ recovers one die; the real card fills the pool | The rules |
| C7 | The title bar has Sheet, Tokenizer, Prototype Token and Close, as in older Foundry versions. Tokenizer is another module's button | Foundry decides which controls exist; we only style them (G35) |
| C8 | The scroll bar is drawn three ways: gold (resistances), dull gold (cards), brown on beige (traits, page 3) | One for dark, one for paper: see Scroll bar |
| C9 | Resistances have a box of their own on page 3 and none on page 1 | Page 1. The box is taken as the guide's way to show the piece alone |
| C10 | On page 4 WOUNDS and "3 de 5" stand where page 1 has BACKGROUND | Page 1. Page 4 is taken as a sample |
| C11 | A failure shows no number of successes; the other results do | As drawn: zero needs no number |
| C12 | Card numbers are 16 px in the type sample of page 2 and 14 px on every card | 14 px |

---

## 2. Tokens

**The identity has its own surfaces, the same whatever Foundry theme is chosen.** There are no light and dark values. A component must therefore set background _and_ text colour together, never inherit text colour from Foundry. Where Foundry's own controls stand on our surfaces (inputs, selects, checkboxes, `<prose-mirror>`, `<color-picker>`, tooltips, context menus):

- A dark surface (base, panel) opts into Foundry's dark theme and a paper surface into the light one, so what we did not restyle stays legible. Core has `.themed` with `.theme-dark` or `.theme-light` for this (foundry-migration.md §2). _To be verified in Foundry:_ that a nested element may differ from its window, and that it holds in a popped-out window.
- Then core's custom properties for inputs and buttons are set from our tokens on that surface. _To be verified in Foundry:_ their names in 14.371.
- Tooltips and context menus are drawn outside our window and stay Foundry's.
- _To be verified in Foundry:_ how the core font-size setting reaches our windows. Sizes are px, as in the proofs, and would ignore it.

### 2.1 Colours

| Token | Value | Use | Origin |
| --- | --- | --- | --- |
| `--ap-surface-base` | #102331 | title bar, − and + buttons, portrait frame, wound box | stated p2 "Fundo" |
| `--ap-surface-panel` | #172F40 | window body, chat card | stated p2 "Painéis" |
| `--ap-surface-paper` | #F3EDDF | card body, dice area | stated p2 "Papel" |
| `--ap-surface-cells` | #E9DFC9 | foot of a card | drawn p1, p2 |
| `--ap-surface-rating` | #E8DDC5 | rating hexagon | drawn p1, p3 |
| `--ap-selection` | #134C50 | open tab, defense diamond, start of the selected row | stated p2 "Seleção" |
| `--ap-accent` | #E6C689 | labels on dark, icon frames, marks, active controls | stated p2 "Ouro" |
| `--ap-text-on-paper` | #172D37 | all text on paper, gold and dice | stated p2 "Tinta" |
| `--ap-text-on-paper-muted` | #526168 | cell labels | drawn p1, p2 |
| `--ap-text-on-dark` | #F7F1E1 | all text on dark | drawn p1 |
| `--ap-text-on-dark-muted` | #C2D0D4 | window subtitle, time, closed tab, "1–4 of 6" | drawn p1 |
| `--ap-label-on-dark` | the accent | section labels on dark | drawn p1 |
| `--ap-label-on-paper` | #876537 | section labels on paper, line of the gold button, paper scroll thumb | drawn p1, p3 |
| `--ap-disabled` | #658094 | line and sign of a disabled − or + | drawn p3 |
| `--ap-line` | #B79B67 | frames and ornaments on both surfaces | drawn p1 |
| `--ap-line-soft` | #837656 | chat card frame, line under the tabs | drawn p1 |
| `--ap-line-on-paper` | #C9BA9D | between traits and between cells, paper scroll track | drawn p1, p3 |
| `--ap-line-on-dark` | #48606A | between parts of the info band, dark scroll track | drawn p1 |
| `--ap-fill-paper` | #E9DFCA, #FBF6EB 25%, #F3ECDD 50%, #F6F0E5 75%, #E8DECA | paper column, left to right | drawn p1 |
| `--ap-fill-header` | #1E5052, #173E4B 50%, #152D3E | name header, left to right | drawn p1 |
| `--ap-fill-chat-title` | #234956, #143341 | title band of a chat card, left to right | drawn p1 |
| `--ap-fill-selection` | #134C50, #266A6B | selected row, left to right | drawn p1, p3 |
| `--ap-fill-button` | #346069, #123C44 | teal button, top to bottom | drawn p1, p3 |
| `--ap-fill-button-gold` | #F5DCA5, #D9B472 | gold button, top to bottom | drawn p1, p3 |
| `--ap-card-strike` | #732B39, #984143 | title band, left to right | drawn p1 _Basic Attack_ |
| `--ap-card-maneuver` | #224476, #305C88 | the same | drawn p1 _Basic Maneuver_ |
| `--ap-card-power` | #513967, #695186 | the same | drawn p1 _Focus Mind_ |
| `--ap-card-extra` | #4B4A4D, #676568 | the same | the legacy grey, G5; p1 _Movement_ draws #285253, #386B68 |
| `--ap-card-achievement` | #1B5443, #2C6F58 | the same | the legacy green, G5 |
| `--ap-card-boost` | #7F4419, #9F5A26 | the same | the legacy orange, G5 |
| `--ap-card-reaction` | #16586A, #287386 | the same | the legacy cyan, G5 |
| `--ap-pool-focus` `--ap-pool-focus-top` `--ap-pool-focus-mid` | #DAC2FF #573E80 #2F244C | bright line and signs; fill at the top; fill at half | drawn p1, p3 |
| `--ap-pool-strike` `--ap-pool-strike-top` `--ap-pool-strike-mid` | #FFB4A4 #803F45 #452831 | the same | drawn p1, p3 |
| `--ap-pool-charge` `--ap-pool-charge-top` `--ap-pool-charge-mid` | #98DFFF #225E80 #17364C | the same | the blue drawn for threat; for charge by the owner, 2026-12-23 |
| `--ap-pool-threat` `--ap-pool-threat-top` `--ap-pool-threat-mid` | #FFB057 #84481A #452A1C | the same | orange by the owner, 2026-12-23; the tones are ours |
| `--ap-pool-end` | #121F30 | fill at the bottom, all pools | drawn p1, p3 |
| `--ap-wound` `--ap-wound-line` `--ap-wound-empty` | #CF4F4D #FFBC97 #243B48 | wound taken, its line, wound not taken | drawn p1, p4 |
| `--ap-wound-sign` | #D95655 | the drop before the wounds in the tracker: a little lighter than a wound, or it had less than 3:1 on the green and the blue row under the pointer | ours |
| `--ap-level-0` to `--ap-level-5` | #7DDBA6 #C6E67F #FFE680 #FFBE55 #FF9548 #FF7A80 | how much threat a unit has for its defense, from fine to the worst: the lower line of its row in the tracker, the word of the stage; in a reading the last is a ground for dark text. The last three were moved apart on 2026-12-23, since they stand under each other in the tracker | ours, asked by the owner, G24 |
| `--ap-side-friendly-lit` `--ap-side-allies-lit` `--ap-side-hostile-lit` | #A2C0EB #9DCBA8 #E7ACB0 | lit border of the row of who acts | ours, asked by the owner, G23 |
| `--ap-side-friendly-rest` `--ap-side-allies-rest` `--ap-side-hostile-rest` | #0F2138 #0B231D #2A1921 | ground of the rows of the sides | ours, asked by the owner, G23 |
| `--ap-side-friendly-line` `--ap-side-allies-line` `--ap-side-hostile-line` | #4584CB #3F9A67 #D35464 | line between two rows of a side, and the line of each portrait | ours, asked by the owner, G23 |
| `--ap-side-none-rest` `--ap-side-none-line` | #26272A #55565B | the queue: ground of its rows, line between them | ours, asked by the owner, G23 |
| `--ap-outcome-failure` `--ap-outcome-failure-text` | #642E39 #FFBCB3 | result bar | drawn p1 |
| `--ap-outcome-partial` `--ap-outcome-partial-text` | #674920 #FAD899 | result bar | drawn p1 |
| `--ap-outcome-success` `--ap-outcome-success-text` | #174F4C #A6EAD6 | result bar | drawn p1 |
| `--ap-outcome-critical` `--ap-outcome-critical-text` | #225E80 #F7F1E1 | result bar | ours, G4 |
| `--ap-die-face` `--ap-die-face-success` `--ap-die-face-six` | #FFFCF1 #AEE5D4 #AFD9ED | die that failed, succeeded, shows 6 | drawn p1 |
| `--ap-die-line` `--ap-die-ledge` | #94793F #BDA46C | outline of a die that failed; its lower edge | darker tones of the face, asked by the owner 2026-12-22 (p1 draws them grey) |
| `--ap-die-line-success` `--ap-die-ledge-success` | #2F7D68 #5FAE98 | the same, success | as above |
| `--ap-die-line-six` `--ap-die-ledge-six` | #2F6F92 #66A3C2 | the same, 6 | as above |
| `--ap-die-line-strike` `--ap-die-ledge-strike` | #A3483C #CF7F70 | the same, a die that gives a strike die | as above |
| `--ap-die-line-threat` | #AD441C | outline and lower edge of a success that gives threat | ours, asked by the owner (2026-12-23) |
| `--ap-die-strike` `--ap-die-charge` `--ap-die-focus` `--ap-die-threat` | the `-top` colour of the pool | mark of the kind of a die | values drawn, use ours (G2) |
| `--ap-die-progress` `--ap-die-other` | #174F4C #876537 | mark of a progress die; of bonus, edge and condition dice | ours, G2 |
| `--ap-hover-on-dark` `--ap-hover-on-paper` | #243B48 #E8DDC5 | fill under the mouse | ours, G22 |
| `--ap-fill-button-hover` `--ap-fill-button-gold-hover` | #346069, #266A6B; #F5DCA5, #E6C689 | the two buttons under the mouse, top to bottom | ours, G22 |
| `--ap-focus-on-dark` `--ap-focus-on-paper` | #E6C689 #134C50 | ring of keyboard focus | ours, G22 |

**Left out:** #1D2D33, #111B25 and #172532, the backdrop behind the proofs. It is the paper the owner drew on, not part of any window. No colours were merged.

### 2.1a The base colour (owner, 2026-12-24)

Each user may choose another base colour in Foundry's settings. The tokens named in `THEMED` of `src/apps/theme.mjs`, all that are made of the petrol blue, then take its hue and strength; their lightness stays, so contrast hardly moves, and so does their distance in hue from the base, so gradients run as in the original (owner, 2026-12-24). What has a meaning keeps its colour: types of cards, pools, wounds, threat levels, sides, results. So do paper and gold. A new token made of the petrol blue has to be named there.

### 2.2 Type

| Token | Value | Use | Origin |
| --- | --- | --- | --- |
| `--ap-font-display` | Cormorant Garamond | names and titles | stated p2 |
| `--ap-font-body` | Inter | everything else | stated p2 |
| `--ap-font-mono` | system monospace | scripts, developer views | ours |
| `--ap-size-name` | 36 px, display bold | name of the unit | stated p2 |
| `--ap-size-name-small` | 26 px, display bold | the same in a window of 420 px (G26, G27) | ours |
| `--ap-size-passion` | 25 px, display italic | passion | stated p2 |
| `--ap-size-section` | 22 px, display bold | "Traits and Abilities" | drawn p1 |
| `--ap-size-background` | 21 px, display italic | background; also the action name in chat, bold | stated p2, chat drawn p1 |
| `--ap-size-title` | 20 px, display bold | card title, tab (closed tab: regular) | stated p2, tab drawn p1 |
| `--ap-size-speaker` | 19 px, display bold | who speaks, in chat | drawn p1 |
| `--ap-size-window` | 18 px, display bold | name of the system in the title bar | drawn p1 |
| `--ap-size-pool` | 33 px, bold | number in a pool | drawn p1 |
| `--ap-size-counter` | 23 px, bold | rerolls | drawn p1 |
| `--ap-size-defense` | 20 px, bold | defense | drawn p1 |
| `--ap-size-die` | 19 px, bold | face of a die | drawn p1 |
| `--ap-size-limit` | 17 px, regular | "/ 2" in the focus counter (drawn 16.83) | drawn p1 |
| `--ap-size-value` | 14 px, bold | cell value, result line | drawn p1 |
| `--ap-size-lead` | 13.5 px, regular | profession | drawn p1 |
| `--ap-size-body` | 13 px, regular or bold | descriptions, traits, ratings, buttons | stated p2 |
| `--ap-size-control` | 12.5 px, regular | title bar | drawn p1 |
| `--ap-size-note` | 12 px, regular | difficulty in chat | drawn p1 |
| `--ap-size-plate` | 11 px, bold | the power scale on a portrait in the tracker, nothing else | ours, asked by the owner, the one exception to G21 |
| `--ap-size-meta` | 12 px, regular | time, "1–4 of 6" | ours, G21 (drawn 11.5) |
| `--ap-size-label-strong` | 12 px, bold capitals | pool label, BACKGROUND | ours, G21 (drawn 11) |
| `--ap-size-label` | 12 px, bold capitals | other labels | ours, G21 (drawn 10.5) |
| `--ap-leading-body` | 17 px | line height of body text | stated p2 |
| `--ap-tracking-label` | 1 px | labels | ours, G21 (drawn 1.1, 1.45, 1.5 and 1.8 on smaller letters) |
| `--ap-tracking-tight` | 0.8 px | cells, pool labels, window title (drawn 0.7, 0.9 and 0.82: **merged**) | drawn p1 |

Larger sizes on pages 2 to 4 (12 to 55 px texts of the guide itself) belong to the guide, not to a screen, and are left out. Cormorant Garamond draws old-style figures ("3 de 5" on page 4), as the proofs do. Numbers that matter in play are always in Inter.

### 2.3 Space, lines, corners, boxes

| Token | Value | Use | Origin |
| --- | --- | --- | --- |
| `--ap-space-1` `--ap-space-2` `--ap-space-3` `--ap-space-4` | 4, 8, 12, 16 px | general spacing. 4 = icon to card line (stated); 8 = between the two buttons; 12 = around chat cards; 16 = sides of the right column | ours, all seen on p1 |
| `--ap-space-gap` | 10 px | between cards, pools and dice | dice stated p2, rest drawn |
| `--ap-space-inset` | 11 px | inside a card, a pool, a chat card | drawn p1 |
| `--ap-line-width` | 1 px | ordinary lines (drawn 0.6 to 1.15: **merged**) | drawn |
| `--ap-line-width-frame` | 1.5 px | window, portrait, wound box, defense (drawn 1.25 to 1.4: **merged**) | drawn |
| `--ap-line-width-glyph` | 2 px | open tab, signs − + ×, wound stroke (drawn 1.5 to 2.1: **merged**) | drawn |
| `--ap-cut-step` | 5 px | − and + buttons | drawn p1 |
| `--ap-cut-box` | 6 px | padlock, wound box | drawn p1 |
| `--ap-cut-button` | 7 px | buttons, message field | drawn p1 |
| `--ap-cut-card` | 8 px | action card, chat card | drawn p1 |
| `--ap-cut-icon` | 9 px | icon in chat, step of the card's title band (drawn 9.5) | drawn p1 |
| `--ap-cut-pool` | 11 px | pool counter | drawn p1 |
| `--ap-cut-portrait` | 28 px | portrait | drawn p1 |
| `--ap-radius` | 6 px | dice, the only round corners in the identity | drawn p1 |
| `--ap-box-column` | 296 px | paper column | drawn p1 |
| `--ap-box-bar` | 34 px | title bar | drawn p1 |
| `--ap-box-pool` | 86 px | height of a pool | drawn p1 |
| `--ap-box-defense` | 56 px | defense diamond, corner to corner: twice `--ap-cut-portrait` | drawn 54 on p1; owner, 2026-12-22 |
| `--ap-box-icon-chat` | 46 px | icon in chat | drawn p1 |
| `--ap-box-button` | 37 px | height of a button | drawn p1 |
| `--ap-box-icon-card` | 44 px | icon on a card of the sheet | drawn 33 on p1; the owner asked for a somewhat larger one, 2026-12-22 |
| `--ap-box-die` | 32 px | die | stated p2 |
| `--ap-box-band` | 31.5 px | title band of a card | drawn p1 |
| `--ap-box-cells` | 29 px | foot of a card | drawn p1 |
| `--ap-box-step` | 26 px | − and + buttons | drawn p1 |
| `--ap-box-rating` | 38 px | rating hexagon, corner to corner | owner, 2026-12-23 (drawn p1: a diamond of 25) |
| `--ap-box-wound` | 16 px | wound circle | drawn p1 |
| `--ap-box-mark` | 6 px | small ornamental diamond (drawn 5.6, 6 and 6.8: **merged**) | drawn |
| `--ap-box-scrollbar` | 3 px | scroll thumb (drawn 2.8 to 3.4: **merged**) | drawn |

**Lines inside lines.** A second line parallel to a cut corner, `d` px further in, has a cut of `outer cut − 0.586 × d`. This gives the inner lines of the portrait (25.7 and 23.9), of the buttons (drawn 5) and the frame of the card icon (5.7), so they need no tokens.

**Shadows and motion:** the proofs draw no blurred shadow, so there is no token for one. Motion cannot be seen in them: `--ap-motion` (120 ms) and `--ap-motion-wound` (200 ms) are ours, G36, and both become 0 when the computer asks for reduced motion.

### 2.4 Contrast

WCAG ratios. Text needs 4.5. For a gradient: the worst point under the text, then the colours at its stops, left to right or top to bottom.

| Text                               | Background                                 | Ratio                 |
| ---------------------------------- | ------------------------------------------ | --------------------- |
| `--ap-text-on-dark` #F7F1E1        | base / panel / `--ap-selection`            | 14.25 / 12.28 / 8.55  |
| `--ap-text-on-dark-muted` #C2D0D4  | base / panel                               | 10.15 / 8.75          |
| `--ap-label-on-dark` #E6C689       | base / panel                               | 9.80 / 8.44           |
| `--ap-text-on-paper` #172D37       | paper / cells / rating                     | 12.26 / 10.81 / 10.62 |
| `--ap-text-on-paper`               | `--ap-accent` (rating of the selected row) | 8.73                  |
| `--ap-text-on-paper-muted` #526168 | cells / paper                              | 4.85 / 5.50           |
| `--ap-label-on-paper` #876537      | paper, flat                                | 4.56                  |

| Text on a gradient | Worst under the text | At the stops |
| --- | --- | --- |
| Name on `--ap-fill-header` | 8.09 | 8.01, 10.19, 12.61 |
| Race, #E6C689, on `--ap-fill-header` | 5.56 | 5.51, 7.01, 8.67 |
| Traits, #172D37, on `--ap-fill-paper` | 12.01 | 10.82, 13.28, 12.17, 12.62, 10.72 |
| BACKGROUND, #876537, on `--ap-fill-paper` | **4.52** | **4.02**, 4.94, 4.52, 4.69, **3.99** |
| Selected trait on `--ap-fill-selection`, at the widest text allowed | 6.09 | 8.55, 5.55 |
| Teal button | 7.46 | 6.16, 10.61 |
| Gold button, #172D37 | 8.23 | 10.68, 7.31 |
| Chat title / its label, on `--ap-fill-chat-title` | 9.26 / 6.37 | 8.63, 11.79 / 5.93, 8.11 |
| Card title: strike / maneuver / power / extra | 6.18 / 6.46 / 6.27 / 5.62 | 8.73, 5.87 / 8.64, 6.18 / 8.74, 5.97 / 7.69, 5.37 |
| Pool label: focus / strike / charge / threat | 8.57 / 7.65 / 7.02 / not measured | top 7.74 / 6.86 / 6.25 / 6.37; half 12.60 / 11.63 / 11.16 / 11.63; bottom 14.73 |
| Pool number: focus / strike / charge / threat | 11.62 / 10.64 / 10.09 / not measured | as the label |
| "/ 2", #DAC2FF | 8.20 | 5.46, 8.89, 10.39 |

| Text                                              | Background            | Ratio                       |
| ------------------------------------------------- | --------------------- | --------------------------- |
| Result: failure / partial / success               | its own bar           | 6.58 / 6.02 / 6.80          |
| Face of a die, #172D37                            | plain / success / six | 13.94 / 10.20 / 9.52        |
| Sign on − and +: focus / strike / charge / threat | base                  | 10.06 / 9.43 / 10.97 / 8.88 |

| Ours, on the worst point | Ratio |
| --- | --- |
| Critical bar; title of achievement / boost / reaction | 6.25; 5.75 / 7.31 / 10.38 |
| Marks strike / focus / threat / progress on a success face; threat on a six | 5.51 / 6.22 / 5.12 / 6.62; 4.78 |
| Maneuver dice: number on the strike / charge face; its mark | 8.40 / 9.77; 4.54 / 4.81 |
| Ring of a success on its face; ring of keyboard focus on panel / paper | 6.62; 8.44 / 8.26 |
| Number of a lost die #526168 on a plain face; its red stroke (not text) | 6.26; 4.19 |
| Die not rolled, on paper: "×3" and dashed outline #526168; its red stroke (not text) | 5.50; 3.69 |
| Under the mouse: teal / gold button; signs of the pools and muted text on #243B48 | 5.55 / 8.73; 6.47 or more |
| Words of the levels 0 to 5 (G24) on panel; in the tracker on all grounds of its rows | 8.28 / 9.90 / 11.13 / 8.40 / 6.36 / 5.50; 5.01 or more |
| Lit border of who acts (not text): on its row, on other rows, beside a lit heading; drop of the wounds on all rows | 6.55, 7.77 and 3.1 or more; 3.25 or more |
| The queue at rest / under the pointer: names; grey text; levels 0 to 5, the lowest; drop (not text) | 13.25 / 11.18; 9.44 / 7.96; 5.94 / 5.01; 3.85 / 3.25 |
| Lines of the sides, blue / green / red (not text): on their own rows; round a portrait in the queue, under the pointer | 4.18 / 4.74 / 4.15; 3.25 / 3.62 / 3.13 |
| Headings of the tracker, blue / green / red: quiet, on the ground of their rows; lit, at the lighter end | 8.71 / 9.07 / 8.67; 6.18 / 5.29 / 5.87 |
| Dark text #102331 on level 5 #FF7A80; that box on panel (not text) | 6.39; 5.50 |

| Ours, marks and bars (at least 3)                                                               | Ratio              |
| ----------------------------------------------------------------------------------------------- | ------------------ |
| Line of a harmful condition #FFBC97 / sign of the threat (G24) #FFB057, on panel                | 8.50 / 7.65        |
| Bar of a goal: fill #A6EAD6 / outline #837656, on its track; outline on panel                   | 11.76 / 3.59; 3.09 |
| Line of a red bar or button #FFBCB3 on panel; the golden focus on a lit red / blue heading      | 8.63; 4.04 / 4.25  |
| Brown line #876537 on paper / on a row under the mouse; line of a faulty block #CF4F4D on paper | 4.56 / 3.95; 3.69  |

**Text under 4.5:1**

| Pair | Ratio | What to do |
| --- | --- | --- |
| Section label #876537 at the edges of the paper column | 3.99 right, 4.02 left | BACKGROUND, where it really stands, passes with 4.52. A label on the column must stay between 14% and 81% of its width (42 to 240 px from the left edge) |
| Section label #876537 on `--ap-surface-cells` | 4.02 | Not in the proofs. Do not combine; use `--ap-text-on-paper-muted` |
| Gold #E6C689 on the title band of a card | 3.69 to 4.25 at the right end | Not in the proofs. Do not combine; use `--ap-text-on-dark` |
| Disabled − or +, #658094 on base | 3.88 | WCAG exempts disabled controls. Kept as drawn |

**Parts that are not text, under 3:1**

| Part | Ratio | Does it matter? |
| --- | --- | --- |
| Line #B79B67 on paper; on the rating hexagon | 2.28; 1.97 | No, ornament. The number carries the rating |
| Rating diamond #E8DDC5 on paper | 1.15 | No, same reason |
| Lines between traits and cells #C9BA9D on paper / cells | 1.64 / 1.44 | No, spacing separates them too |
| Lines #48606A on panel | 2.08 | No, ornament. **Not enough for the outline of a field**: use `--ap-line-soft` on base (3.59) |
| Open tab #134C50 on panel | 1.44 | No, its gold line (8.44), bold text and diamonds show it |
| Scroll thumb on its track: cards #B79B67 / traits #876537 | 2.50 / 2.79 | Little: thumb against the surface is 5.21 / 4.56 |
| Plain, success and six faces on paper; outline of a die | 1.14, 1.20, 1.29; 2.91 | **Yes.** The number is legible, but the colours of the faces hardly differ from each other (success and six: 1.07). G2 adds a ring and marks |
| Wound #CF4F4D against an empty circle | 2.72 | No, the stroke (3.82) shows it |

---

## 3. Components

Sizes are those of the compact sheet, 1024 x 736, page 1. "Drawn" and "proposed" mark each state. All proposed states depend on G22 and the gap named.

**Rules for all**

- **Enemies: no player sees a number of a hostile unit**, on any surface, tooltips and spoken names included: not its defense, threat, strike or charge dice, not how many wounds it can take, edge, guard, counter, the strength of a condition (_shielded_ and _unguarded_ too). Players get its power scale, on every surface (owner, 2026-12-23; Q46, G38), the number of wounds it has suffered (Q69) and the word of G24 for its threat, and of conditions the names and how long they last (Q67); the GM sees everything. What is hidden is not sent to the template, not just made invisible. It goes by the side (rules-spec §4, §8). The strike card is the exception and stays as WP-015 builds it: every die rolled, and that power scale changed a result. Decided by the owner (2026-12-22): that card also goes on telling everyone the threat an enemy gains and how many dice its guard or resistance removed, and the card of a condition goes on telling the threat it gives: they happened in the roll, in view of the table.
- **Cut corners:** cut the layer that paints (a pseudo-element or an inner element), not the control itself; `clip-path` on a control also cuts off its `outline`, and with it the focus ring. The line is a second layer 1 px larger, not `border`, which does not follow the cut. Such a layer is not put on whole pixels: where a frame stands at a fraction of one, its line is softer on one side. The buttons are therefore made in another way, see "Buttons"; portraits, cards, fields and signs are not.
- **Text grows.** No fixed height on anything with text; sizes in this section are minimums. Portuguese is up to 40% longer; widths given for Portuguese texts are measured with the shipped fonts, which reproduce the widths drawn in the proofs. Names wrap and are never shortened.
- **Hover, focus-visible, pressed, disabled** are the same everywhere, see G22, and named below only where they differ.
- Ornaments (diamonds, lines) are decoration: hidden from screen readers.

### Edge of the sidebar

Asked by the owner on 2026-12-23: "there is no division between the sidebar and the rest of the window". Foundry's sidebar has no edge in any of its tabs, so all but the chat get it: a gold line `--ap-line` of 2 px between two of 1 px in `--ap-surface-base`, so that it is seen on every scene. It lies in the 12 px that Foundry keeps free at the left of the open sidebar, so nothing gets narrower. The tabs lose the round corners at that side. The chat has none (owner): there it ran between the scroll bar and the messages, which lie on the scene themselves. A closed sidebar has none, a tab in a window of its own has the frame of that window.

### Window frame and title bar

- **Size:** 1024 x 744 (736 in the proof, 8 more for the header), square corners, frame `--ap-line` at `--ap-line-width-frame`. Title bar 34 high (`--ap-box-bar`), inside the 744.
- **Structure:** on `--ap-surface-base`: a hollow 12 px diamond with a filled one inside, "Anima Prime: Reboot" (`--ap-size-window`, accent), the document's name (`--ap-size-control`, muted), controls at the right (`--ap-size-control`), × 9 px. A line `--ap-line` below. Body on `--ap-surface-panel`.
- **States:** default drawn. Long name: cut with an ellipsis here only, as the full name is in the header below. Narrow: the system's name goes first.

### Paper column

- 296 wide (`--ap-box-column`), full height, `--ap-fill-paper`, right edge a frame line. Two thin upright lines `--ap-line` 7 px from each side and 5 px from top and bottom.
- Order from the top of the column: portrait at 17; BACKGROUND at 241 and its text at 263 (baselines); divider at 276; list title at 302 (baseline); list from 311 to 637; line at 640; buttons at 650; 15 px left below.
- **Only the list scrolls; the buttons stay** (guide p3). Longer background text wraps and takes the height from the list.

### Section label

- Capitals, bold, `--ap-size-label`, `--ap-tracking-label`; accent on dark, `--ap-label-on-paper` on paper. BACKGROUND and pool labels are `--ap-size-label-strong`; pool labels and the labels of cells take `--ap-tracking-tight`.
- With a line (guide p2, p3): label, 21 px, a line `--ap-line-soft` to the end of the row, a 6 px diamond on its end. Long: wraps; the line starts after the longest line.

### Divider with diamond

- Two lines `--ap-line`, 14 px apart, a 6.8 px diamond `--ap-line` in the middle. In the column 244 wide; in a card from inset to inset, 13 px above the bottom.

### Portrait, wounds, defense

- **Portrait** 202 x 185, cut 28. Fill base, line `--ap-line` at `--ap-line-width-frame`; a second line in accent 4 px in; the picture and a third line in accent 7 px in, 188 x 171. Picture: fills the frame, cropped from the bottom first (proposed). At half height, on both sides, a 25 px line with a diamond of 8 px (`--ap-label-on-paper`) and one of 4 px at its end.
- **Defense:** a 56 px diamond that fills the cut lower right corner of the portrait: its upper left edge is the diagonal of the frame, end to end, and the two lines are one (owner, 2026-12-22; drawn 54 and 16 px further left): base with `--ap-line`, inside it a 46 px diamond in `--ap-selection` with an accent line, number `--ap-size-defense`. It shows the defense with conditions counted; when they change it, the tooltip explains the sum (proposed).
- **Wounds:** box 27 high, cut 6 on its left corners only; its right side ends under the centre of the diamond. 5 px, then circles of 16 px every 20 px, one for each wound the unit can take; the last ends 6 px before the diamond. **The box grows to the left** (guide p4).
- **Circle:** not taken: `--ap-wound-empty`, line accent. Taken: `--ap-wound`, line `--ap-wound-line`, diagonal stroke 6 x 8 in `--ap-text-on-dark`, 2 px; in smaller circles smaller in proportion. They fill from the left.
- **States:** 0, some and up to 6 wounds drawn. All wounds taken (defeated), more than 6, and editing: G12, G13. Hostile, seen by a player: no empty circles and no defense, only those suffered, G24. In the reduced window the circles stand without box and diamond, for friends too: there both belong to the threat dice, G26.

### Name header and padlock

- 81 high (73 in the proof; 8 px between the name and the line below it, owner, 2026-12-24), `--ap-fill-header`, line `--ap-line` below. Name `--ap-size-name` 18 px from the left. Below: race as a label, a 5.6 px diamond, profession in `--ap-size-lead`.
- **Padlock** 38 x 34, cut 6, base with `--ap-line`, 18 px from the right, centred. Icon 18 x 21 in accent.
- **States:** locked drawn; open: G19. Only a GM can press it; others see it without hover. Long name: wraps to two lines at line height 36, the header grows by 36. Race or profession empty: its text and the diamond go away.

### Info band

- 75 high, three parts: passion 240, resistances 300, rerolls 188. Upright lines `--ap-line-on-dark`, 52 high. Labels on one line.
- **Passion:** `--ap-size-passion`, italic. Long: wraps; the band grows. Empty: a dash in muted text (proposed). It is one of a fixed list (rules-spec Q59): a select while editing; a small ⓘ at the right of the label shows what the passion is and its trigger, on hover, focus and press, or on touch (ours).
- **Resistances:** two columns of 125 px, rows of 18 px, each with a 5.6 px diamond in `--ap-line` and `--ap-size-body` text. Own scroll, two rows visible; "1–4 of 6" at the right tells which are visible of how many (guide p3). **Long names use both columns.** Up to four: no scroll bar and no count (proposed).
- **Rerolls:** centred over Threat Dice; − and + in accent, as far apart as in a pool; number `--ap-size-counter`. NPCs have none.

### Pool counter

- 166.5 x 86, cut 11, four in a row with 10 px between, sharing the width equally. Fill from `-top` to `-mid` at half to `--ap-pool-end`. Line in the bright colour. On the top edge a 3 px strip: `-mid`, bright at the centre, `-mid`.
- Label centred, `--ap-size-label-strong`, `--ap-tracking-tight`, 18 px down (baseline). Number `--ap-size-pool`, centred. − and + in the bright colour, 11 px from the sides, 35 px from the top.
- **Focus** adds "/ 2" in the bright colour (`--ap-size-limit`) and, 76 px down, a 9 px diamond every 19 px for each die of the maximum: filled when there, hollow when not.
- **States:** default, 0 (− disabled) and focus at its maximum (**+ disabled**) drawn p3. The other pools have no maximum on characters: + is always on. Focus above its maximum: G14. A vehicle's charge: G25. Read-only: no buttons, the number stays centred (proposed).
- Three digits fit (59 of 92 px). Long label ("DADOS DE AMEAÇA", 131 of 144 px) fits; longer wraps and the counter grows.

### Step button (− and +)

- 26 x 26, cut 5, base, line 1 px and sign 10 px at `--ap-line-width-glyph`, both in the colour of what it changes; accent for rerolls.
- **States:** default drawn; disabled drawn p3 (`--ap-disabled` for line and sign, same fill); hover and pressed G22. Each has a spoken name with the pool ("Add one strike die").

### Tabs

- Row 31 high above a line `--ap-line-soft`. Two tabs of 348. Closed: display regular, muted. Open: a shape in `--ap-selection`, 13 px narrower on each side at the top, display bold, a 6 px accent diamond at both sides, an accent line of 2 px below.
- Open and closed drawn. Long ("Ações do Personagem", 172 of 300 px) fits. More than two: G37.

### Trait row and rating hexagon

- Row at least 35 high (31 drawn; 4 more for air around the rating: owner, 2026-12-23); **each extra line adds 17** (guide p3). Text 37 px from the edge of the column, at most 185 wide (proposed; the breaks drawn agree). Line `--ap-line-on-paper` between rows, 236 wide.
- **Rating:** the level, which is what the trait adds to the 2 dice of a generic roll ("+1" for three dice: owner, 2026-12-23; the stored `rating` stays the number of dice, and the window of the trait takes and shows the level, 1 or more) in a long hexagon of 38 × 21 px (drawn as a diamond of 25; the owner asked for the hexagon on 2026-12-23) at the right, `--ap-surface-rating` with `--ap-line`, bold `--ap-size-body`, **centred on the height of the name**.
- **Selected:** `--ap-fill-selection`, 264 wide (254 beside a scroll bar), over the whole item with all its lines; bold text on dark; a 6 px accent diamond before it; rating hexagon in accent. It hides the lines above and below it.
- Default, selected and long drawn. Clicking a row rolls it. Hover: `--ap-surface-rating` behind the row (proposed). Editing G19, empty list G20.

### Buttons

- 124 x 37 at least, cut 7, a second line 3 px in, bold `--ap-size-body`. A pair shares the width with 8 px between.
- **The two lines run parallel, at the same distance on every side and at the corners** (owner, 2026-12-23, who saw buttons that were not symmetrical; WP-036q). They are borders with corners cut by `corner-shape: bevel`, not cut layers as in the rest of the design, because a browser puts a border on whole pixels wherever the button stands. The inner cut follows from the outer one of the same button: 5.2 for 7. In the tracker, where a button is 24, 28 or 30 high, the cut is 5, the second line 2 px in and its cut 3.8. The ring of the focus has cut corners as well.
- In a browser without `corner-shape` the corners are round, in the same sizes. The owner agreed to round buttons.
- **Teal:** `--ap-fill-button`, outer line base, inner line `--ap-line`, text on dark. **Gold:** `--ap-fill-button-gold`, both lines `--ap-label-on-paper`, text on paper.
- Default drawn. Disabled: fill `--ap-wound-empty`, lines and text `--ap-text-on-dark-muted` (7.4:1), no inner line (proposed); on paper and plain: fill `--ap-surface-cells`, line `--ap-line-on-paper`, text `--ap-text-on-paper-muted`. Which one is for what: G28.
- Long ("Rolagem genérica", 114 of 102 px in a pair; the pair stays, G18): the text wraps and the button grows; in a pair both grow.

### Action card

- 343 wide, two in a row, 10 px between, cut 8, `--ap-surface-paper`, line `--ap-line`. The whole card is the button that uses the action.
- **Title band** 31.5 high in the colour of the type, `--ap-size-title`, 11 px from the left. **It continues around the icon** (guide p2): 42.5 px from the right it steps down 9.5 px along a slanted cut, and is 41 high from there. Line `--ap-line` below, following the step.
- **Icon** 44 x 44 (owner, 2026-12-22; drawn 33), 4 px from top and right (stated), accent line, cut 5.7. The step of the band follows it: it begins 11 px further left and ends 11 px lower than drawn, and the text of the card starts beside it, not below.
- **Body:** `--ap-size-body` on `--ap-leading-body`, 11 px at the sides, first line 54 px down (baseline). 10 px of air between two fields: the description, then each named line ("**Damage type** Physical"), its name bold (owner, 2026-12-22; drawn 4).
- **Foot with cells** 29 high, `--ap-surface-cells`, line `--ap-line-on-paper` above. Cells are as wide as their content needs and share what is left, lines of 17 px between them; not equal quarters, since "DADOS 10d+2" needs 96 px of the 85. Label `--ap-size-label`, `--ap-tracking-tight`, muted; value bold `--ap-size-value`. One cell stands in the centre.
- **No cells:** no foot, a divider with diamond instead.
- **Height:** the taller card sets the height of the pair; foot and divider stand at the bottom of both. **If they do not fit, the action area scrolls; effects are never cut** (guide p2). Seen alone, _Basic Attack_ is 185 high.
- **States:** default drawn. Hover: line in accent, 2 px. Cannot be used, changed by the GM, gear: G6, G10. Title too long: wraps, at most 285 px wide, the band grows and the icon stays at the top. Longer cells: G6.

### Chat card

- 320 wide at most, fills what there is (_to be verified in Foundry:_ the width of the chat column). Cut 8, panel, line `--ap-line-soft`, 9 px between cards.
- **Head** 35: who, `--ap-size-speaker`; when, `--ap-size-meta`, muted. **Title band** 60: `--ap-fill-chat-title`; at the left an icon box 59 x 60 in base with `--ap-line`, its right corners cut 9, icon 46 with accent line; label, name (`--ap-size-background`, bold), difficulty at the right (`--ap-size-note`). **Dice** 58: paper, dice centred, 13 px above. **Result bar** 35: bold `--ap-size-value`, centred, "4 successes · Success".
- **The result is written in words** (guide p2), not only shown by colour. Three tones drawn: failure, partial, success.
- Dice wrap after 7 at full width, 10 px between rows. Long: name wraps and the band grows by 21 a line; a difficulty that does not fit beside the label goes below the name; the result wraps.
- Foundry replaces nothing here: with our own `renderHTML` head and buttons are ours to draw (foundry-migration.md §3). Other kinds of card: G7 to G9.
- **As built** (WP-038; ours): the head is Foundry's own, in our look, so the time, the bin of the GM and "To: …" stay where modules look for them; the message itself is the frame. Beside a roll the texts of the card are closed behind "Text of the card"; without one they are in view, 10 px between two fields. Why dice or successes were lost stands in words below them. In a cancelled card one grey-blue bar replaces all results. Popped out or beside a closed sidebar, a card higher than its place scrolls between its head and its buttons, and one that waits for this user does not fade with the others.

### Die

- 32 x 32, `--ap-radius`, face colour by result. **Outline and lower edge (2 px) are darker tones of the face, never grey** (owner, 2026-12-22): `--ap-die-line…` and `--ap-die-ledge…` of the result. Number `--ap-size-die`, bold.
- Drawn: white = failed, green = success, blue = 6. Kind of die, lost dice, dice not rolled: G2.
- A die that gives a charge die has the outline and edge of a six.
- **In a strike that did not hit, a success tells whether it gives threat** (owner, 2026-12-23): the thick outline and the edge are orange when it does, the outline is thin and green when it does not, and the tooltip says it in words. Only natural dice give threat, and no more are marked than the cap lets count. A hit gives none, so there all successes look as usual; so do they in achievements.

### Condition chip (proposed, G15)

- 24 high, cut 5, base, line 1 px, icon 14, name `--ap-size-note` on dark, then a strength other than the rules' own in bold accent. Line in accent for conditions that help (boosted, supported, shielded, quickened, empowered), `--ap-wound-line` for the rest; the name always says which it is.
- **Boosted** (owner, 2026-12-23) says that the unit has a boost armed: the chip of a helpful condition with the icon of _supported_, on the sheets, in the tracker (first, as only a few fit) and on the token. It is no condition of the rules: it is read from the armed boost and goes with it, when an action uses it, when it is taken back and when the turn ends. Nobody gives or takes it by hand.
- **On an enemy, for players: icon, name and how long it lasts** (Q67), never the strength, nor the number of edge, guard or counter.
- 8 px between, wraps. The same shape carries edge, guard, counter and armed boost, with their number.
- **With − and + it is 28 high, cut 7** (owner, 2026-12-24): the steps, 20 with cut 5, stand 4 px inside its edge on every side, so all lines run parallel. Chip and step are drawn with borders, which keep to the pixels of the screen.

### Tracker row (G23)

A mix of two drawings, chosen by the owner on 2026-12-23: the names of the one in the display type, the word of the stage of the other in the plain type, a line between two units and more space. Later that day he made the names white, the lower line of one colour, the wounds circles, gave who acts a lit border, and asked for larger portraits with a line in the colour of the side, such lines between the units too, and a grey queue. Last he found the cell still cluttered: threat and word are one label, further left, with more air and smaller type (WP-036n).

- **61 high at 300 px:** two lines of 24, as high as the buttons that stand in them, 2 px between them, 5 above and below, and the line. From the name to its numbers it is 26 px, from there to the next name 35, so that what belongs together stands together. It was 53 before, when the two distances were 24 and 29. In a sidebar 900 px high with a queue, two sides and two goals 9 whole units are seen of many, 11 before.
- **The portrait is 40 with cut 5** (owner, 2026-12-23: "between the two sizes", 32 and 48), centred, 6 px from the edge and 4 before the name, so that the lit border stands free of it. **Its line, 2 px, has the colour of the side**, `--ap-side-…-line`, in every list and for the knocked out too: it is what tells the side in the queue. It was 1 px and grey. In a row of one line the portrait is 40 x 20, the upper half of the picture, so that all names stand under each other.
- **The line** below each unit is 1 px in the colour of its side, `--ap-side-…-line` (owner, 2026-12-23, who remembered it from the old system), but **darker**: 60% of it on the ground of the row, 2.32:1 or more; in the queue it is grey, between two goals `--ap-line-on-dark`, both 1.5:1. The full colour is that of **the border above and below each block** (owner, the same day), see "Tracker lists". The line of a portrait keeps it too.
- **All that stands at the right ends at one edge**, 14 px before the edge of the panel, with a scroll bar in its block or without (owner, the same day): conditions, words, _Take_, the numbers and the hourglass of a goal, and in the headings the diamond, the arrows and "choosing who acts". So the room of a scroll bar is always kept, and nothing moves when one comes or goes. Beside a bar of 10 px, as Foundry has it in Edge, 4 px are left. The grounds, lines and the lit border run on to the edge or the bar.
- **The ground tells the side** (owner, 2026-12-23): a light tint, `--ap-side-…-rest`, blue for the main side, green for the allies, red for the adversaries. It goes by side and kind, so an ally of the adversaries is red. Units that are knocked out keep it. Rows in the queue do not have it, see "Tracker lists".
- **Who acts has a lit border** (owner, 2026-12-23, who found a bright cell too much): 2 px all around in `--ap-side-…-lit`, a light and less saturated tone of its side, and nothing else (owner, the same day: "the border alone does the job"): the ground is that of the rest of the queue, without tint or glow. It is found without its hue: 7.77 to 8.21:1 on that grey, twice as bright as the line of the portrait, 3.1:1 or more against every row and lit heading beside it. It lies over the line below the row and takes no room, so nothing moves. The golden edge at the left is gone: with it the row had two marks for one thing, and gold is for the focus.
- **Under the pointer** the ground gets 6% of the light text colour, on every row: brighter and greyer, not stronger in colour. Every text keeps 4.5:1 on all these grounds, the coloured lines 3:1, the grey ones 1.7:1. The worst is "À mercê" under the pointer in the queue, 5.01. `tests/apps/level-colours.test.mjs` computes them.
- **Goals** have no tint: they take no turn, stand in a list of their own, and their sign tells the side.
- **Three levels of type:**
  1. the name, in the display type, bold `--ap-size-window`, white (`--ap-text-on-dark`) for every unit (owner, 2026-12-23; before, it had the colour of the stage);
  2. the threat, bold `--ap-size-body` with figures of one width: the one bold thing in its line;
  3. all else in `--ap-size-note`, the word of the stage in weight 500, as its colour alone would be thin. The icons of conditions, 16 px, are nearly white, or their thin lines are lost.
- **The lower line has the colour of the threat stage** (`--ap-level-…`; owner, 2026-12-23), of friends and enemies, for GM and players alike, also after the unit has acted: ▼, threat, defense, word and turns. Nothing of it is faded, as the last stage has no contrast to spare; what matters more is larger or bold. Not in it: the wounds, the button, and what moved up to the first line, which stays grey.
- **The wounds are the circles of the sheet** (owner, 2026-12-23), the same element at 11 px every 12, after a drop that is always red, `--ap-wound-sign`. What has no room as circles is a number alone (the circle that stood before it read as one wound):

| Wounds | Circles | Beyond |
| --- | --- | --- |
| GM | taken and not taken, for up to 6 that the unit can take | "**10**/12" |
| Player | only the taken ones, up to 9, a small gap after the fifth when there are 7 or more; up to 6 of an enemy whose turn the player may take, beside the button | "**10**" |
| Player, none | a small grey 0, no circle |  |

For a player nothing of this depends on how many wounds the unit can take, friend or enemy: no empty circle, no gap, no width; a test compares the rows. Where the line is full the circles move over each other, never closer than 7.5 px, as below 7 they cannot be counted. **No number ever shrinks, is covered or cut:** the circles give way first, and what has no room then stands elsewhere or is a number. `tests/apps/tracker-line.test.mjs` adds up every line that can occur, in both languages, against the room beside a scroll bar, with the widths of the letters; a longer word in a translation fails there. Units of the old world of the owner can take 1 or 2.

- **The power scale** (owner, 2026-12-23: "only a +X in the corner of the picture"; WP-036q) is on no line: "+1", "+10" or "−1" stands on a plate in the lower right corner of the portrait, for every unit that does not have the ordinary one, friend or enemy, for the GM and for players (Q46). The plate is part of the frame: 15 high, and 21 wide with "+1", its line that of the frame, its corners cut like it, its ground that of the row, so it reads the same on a light, a dark and a grey picture; the number is in the text colour, bold `--ap-size-plate`. That is 11 px, below the 12 of G21: the owner wanted the plate "a tiny bit smaller" (2026-12-23), and it holds for this plate alone, whose words are in the tooltip and spoken. On the short rows it is the same, with 3 px of the picture above it. "Power scale +1" is the tooltip of the portrait and is spoken after the name.
- **First line:** the name; up to three conditions, of more two and "+2"; where the unit stands, in short words ("acts again"). Who acts is told by the border of the row and who has acted by its place in the queue; who may act is told by the lit heading of its block (WP-036s). All three are only spoken, so that the name has the room.
- **Second line:** a drop and the wounds, ▼ and the threat, the word of the stage; at the right the turns. **Threat and word are one label** (owner, 2026-12-23), the word 4 px after the numbers. It begins 58 px after the start of the line, which leaves room for three circles; units can take 2 unless their sheet says more. A fourth circle pushes it on by 10 px and each further one by 12, which the owner accepts. It stands further left only where the line has no room (a long word beside a note, for instance). For a player it is the circles drawn that push, so only the wounds suffered.

| Second line | GM, every unit | Player, a friend | Player, an enemy |
| --- | --- | --- | --- |
| Wounds | suffered and maximum | suffered; the maximum in the tooltip | suffered; the maximum nowhere, in the data of the row neither |
| Threat | threat / defense, and the word | threat | the word |

- **Knocked out:** name struck out, muted; the lower line grey but for the wounds; grey picture; the words. A player reads no numbers of an enemy then, as its wounds would be the maximum. **Has acted:** nothing but its place in the queue; the picture is no longer darker, as in the queue it would be so for all but one, and faces are what one aims by. **The worst stage** has its colour and its word; the line of the portrait no longer turns red, as that is an adversary now.
- **The word of the stage is always there and whole for the GM** (owner, Q69): nothing takes its place, and it has room beside the longest numbers and the button at 300 px, with a scroll bar too. The last stage is "À mercê" in Portuguese (owner, 2026-12-23, who found "Totalmente aberto" too long); the longest words are now "Resguardado" and, in English, "Fatal Opening", 8 px short of the full line.
- **The buttons** (24 x 24, muted) stand at the end of the first line while the row is pointed at or has the focus, in the place of where the unit stands and of what moved up from the second line; the conditions stay. The button _Take_ is 28 high, 2 px higher and lower than its line, with 8 px beside its word (owner, 2026-12-23, who found it without room; WP-036q). The row does not grow, and the first line is not touched. For the GM it is the sign alone, 24 x 24. It is always at the end of the second line; for the GM it is a square with the sign "play", as the word and the numbers need the room, and says the rest in its tooltip.
- **What has no room:** the turns go into the first line, always beside the button, the longest word or more than three wounds, and when several things are told of them beside a word, in short ("+1" and a sign); the name ends in an ellipsis. Of the other words only two that are told together, such as "knocked out · hidden on the map", may be cut. All is in the tooltip and the spoken name. The tooltip of a name appears only when it is cut, at its left, where it covers no row, for the pointer and for the keyboard.
- **A goal:** one line of 31: sign of its side, name, progress, and the rounds left as an hourglass and a number on `--ap-outcome-failure`.

### Tracker lists (G23)

Asked by the owner on 2026-12-23: no strip that says who acts, a maximum height for the two sides, so that they do not crush the goals, and on top the queue of the turns.

- **The queue, "Turns"**, stands above the two sides: the turns of this round in the order in which they were taken, oldest first, who acts last and lit. Who takes a turn goes from the list of its side to the queue; a turn that is cancelled brings the unit back, one that is redone is lit again, a new round empties the queue. All of it follows from `system.turn.acted`; nothing else is stored. Without a turn there is no queue, but for the GM its heading stays, see below.
- **The queue is a block of its own** (owner, 2026-12-23: "a clearer division"; "in the old system the dividers were in the colour of the team, and in the turn list everybody was dark grey"). Its rows are all on one neutral grey, `--ap-side-none-rest`, with grey lines, below a grey heading without a sign. The row that acts has the same grey and the lit border of its side. **The side is told by the line of the portrait** (owner, the same day, after a bar at the left edge of the row).
- **The headings are all of one kind** (owner, 2026-12-23, who asked for "the same visual theme as the group of goals" and chose it in the colour of the group): sign, name in capitals, a line, a small diamond, as the component `ap-label`. They stand on the ground of the rows below them, in the light tone of their side, `--ap-side-…-lit`, with the line in `--ap-side-…-line`; the queue in grey, the goals in gold. 32 px high, 9 above the text and 5 below it, so that a new block begins with more room; in a window less than 583 px high the 9 shrink, to 7 at 500. They stay in sight while their list scrolls. The coloured bands of before are gone, but for the side that chooses.
- **The side that chooses lights up** (owner, the same day: "instead of the golden line, just light up the heading with the colour of the old one"): its heading gets the full ground of the band it had before, that of the maneuver, achievement or strike cards, with sign and name in `--ap-text-on-dark`, and in the place of the line the words "choosing who acts". So it is not told by colour alone. On this ground of its own the text stands in the middle, 7 px from both edges, so 2 px higher than when quiet; the height is the same, and nothing else moves. "Main" and "Allies" light up each for itself, when a unit below it may act.
- **"Allies" is a lower heading** (owner, the same day): within the friendly side, 27 high with 5 px above and below its text, without sign and diamond. In the place of the sign is a short piece of its line, so that the names of all headings but those of the queue and the goals stand under each other: line, word, line, with 10 px at both sides of the word, measured from its letters (owner, the same day). When the characters have all acted it is the first of its block, and has the height and the border of the others.
- **The blocks touch** (owner, the same day, who chose it from two pictures; WP-036q). What divides them is the change of ground, the border between them and the room above the heading. A golden line and a gap of 18 px, both tried before, are gone. Below the last block the panel is `--ap-surface-base`.
- **Each block has a border above and below** (owner, the same day), 1 px over its width in the full colour that the lines between its rows have in a darker tone: grey, blue, red, and `--ap-line-on-dark` for the goals, whose gold stays for the heading. **Where two blocks touch there is one, the upper border of the lower block**; two colours on each other look like a mistake. So only the last block has a lower one. "Main" and "Allies" have no border between them, as the green ground divides them. The borders stay in place while the list scrolls. The upper one is part of the heading, also of a lit one. When the last row of a block acts, its lit border stands right on the border below it.
- **Its rows are those of the sides**, with both lines: whom one aims at has as often acted as not. There is no number before them: a player would read a gap in it where a hidden unit has acted.
- **More than one turn:** each turn has its place. The row of the unit, with its numbers, is there once: at the turn in progress, else in the list of its side while it has turns left, as there the button is, else at its last turn. The other places are one line of 31 with portrait and name. While it acts and has turns left, such a line with "acts again" stands in the list of its side.
- **Of an enemy** a player sees no turn that is left: it goes to the queue after its first turn like one that has no other, and comes back only when it may act again, which was already the rule for the words (rules-spec §8). **A hidden unit** that has acted has its place for the GM; for a player it is not there, and nothing tells that something is missing.
- **The lists of the sides** hold who has not acted, with who is knocked out or acts from the next round on, unless they took a turn. The heading names who is there: when the characters have all acted, it is that of the allies. Without units it goes; whose choice it is, it could not say either, as nobody is left to choose.
- **Back and forward by a turn** (owner, 2026-12-23: "just a control to go back and redo turns, without blocking things"; WP-036o): two arrows, 24 x 24, at the right end of the heading "Turns", for the GM only. Under the pointer they are gold; with nothing in their direction they have 35% and are disabled, without a reason, a question or a notification. They replace a clock in every row with a question behind it (WP-036l and 036m).
- **They stay in their place,** whatever happens in the fight: the heading is there for the GM from the beginning of the fight on, also without a turn, right below the title, and nothing above it comes or goes. A player has neither the arrows nor an empty heading.
- **The keyboard focus** stays on the arrow that was pressed, and goes to the other one when it has become disabled.
- **Every question in Foundry's own dialog has labels of ours** (WP-036m), named after the act: Foundry's "Yes" and "No" are in English when there is no translation of Foundry itself.
- **The buttons of the turn** are there while a unit acts, for whoever may end it. **They are at the bottom, for GM and players** (owner, the same day), below the goals and always in sight; so "Turns" begins right below the title. While a side chooses there is none: _Resume last turn_ is gone (owner, 2026-12-23), as the arrow forward does it.
- **The GM has the buttons of the fight below them,** _End fight_ and _Next round_, always there and at one place. **Both rows stand in one lit zone** (owner, 2026-12-23), `--ap-selection`, with one line `--ap-line` above the whole and 8 px above, between and below the buttons. While no unit acts the zone is only behind the lower row, with its line above that, and the ground above it is plain; no button moves. When nobody is left to act, _Next round_ becomes the golden one where it is, and does not come to the buttons of the turn: a second quick click on _End turn_ never meets it. The second click of a double click does nothing on any of these buttons; only the arrows can be pressed as fast as one likes.
- Both rows are of one kind: buttons 30 high with 8 px above and below, 46 for one row and 84 for both (owner, the same day, who found those of the GM without room). In a window below 527 px they shrink, to 26 and 4 px at 500, or the lists would lose their one whole unit. After cancelling a turn of theirs _Redo turn_ is there, for as long as it can be done. **Without a button it is only the ground of the panel, as below any fight that does not fill it, but its place stays free**, 46 px for a player who has a unit in the fight and 38 above the zone for the GM, or the lists would become longer and shorter with it and _Take_ would move under the pointer. A player without a unit never has a button and no such room.
- **What is told without buttons:** that a unit acts by its row, that a side chooses by its heading, and both to a screen reader, once, by a text that is not seen; so is that nobody is left. The strip has words only when there is no fight, when it has not begun (both on top, for all), and for a player when nobody whom they see can act: they always read the same, "Waiting for the Gamemaster", at the bottom, so that nothing tells of a hidden unit.
- **The keyboard** goes on, when a button of the turn is gone, from the strip, the heading of the side that chooses, or the name of who acts. When nobody is left it waits in the empty place of the strip, so that Tab goes on to the buttons of the fight and Enter presses none of them. A name that has the focus keeps it when its unit goes to the queue or comes back.
- **Heights:** the goals have what they need, up to 31% of the room between the strip and the foot, and scroll beyond that. The queue and the two sides share the rest: each is as high as its rows, up to a third; what one does not need the others may use. As units only move from a side to the queue, the whole grows by its heading alone. Nothing is stretched; an empty list takes no room. So all follows the height of the sidebar, without a number in pixels. In a window 500 high with 18 units and three goals each list shows its heading and one whole unit.
- **Each list scrolls by itself**, with our scroll bar for dark grounds; its heading stays. That there is more is told by the scroll bar, and mostly by a row that is cut; a cut row is not guaranteed.
- **The row of who acts is brought into sight**, by scrolling the queue only and only as far as needed: once when a turn begins, and whenever the tab is opened. At any other time the lists stay where the reader has scrolled them, also when something in them changes.

### Scroll bar

- **Dark:** track `--ap-line-on-dark` 2 px, thumb accent 3 px. Drawn so for the resistances; the cards have `--ap-line` instead: accent for both, as it stands out from its track (4.06 against 2.50). **Merged, C8.**
- **Paper:** track `--ap-line-on-paper`, thumb `--ap-label-on-paper` (p3).
- In a gutter of 16 px of its own, never over text. Hover: thumb 6 px (proposed). _To be verified in Foundry:_ what core sets for scroll bars, and that all browsers in use can draw it.

### Field (mostly proposed; only the message box of page 1 is drawn)

- **On dark:** base, line `--ap-line-soft`, cut 7, text on dark, placeholder muted. **On paper:** `--ap-die-face`, line `--ap-label-on-paper` (5.18 against the field, 4.56 against the paper), text on paper, placeholder `--ap-text-on-paper-muted`. At least 28 high, 8 px at the sides, `--ap-size-body`.
- Focus: line 2 px (G22). Wrong value: line `--ap-wound`, 2 px, and the reason in words below. Read-only: no box, only the text. Checkbox: a 16 px diamond, filled when on. Label above the field, so longer words never squeeze it.

### Dialog (proposed, G28)

- Same frame and title bar. 480 wide, height by content, at most 80% of the window's height; only the middle scrolls. Panel, 16 px inside. Buttons at the foot, at the right: gold for the step forward, teal for the others.
- **Strike, block of a target**, on 448 px, labels above the controls, lines 8 px apart, 12 px and a line `--ap-line-on-dark` between blocks. Name in bold; then:
  1. three columns of 142 px, 10 px between: strike, focus and bonus dice, each − number +. Focus only for characters. + stops when the shared budget is used up;
  2. extra successes (the modifier; − number +, 142 px; starts at the action's, never below 0) and the damage type (text field, 296 px, starts with the action's);
  3. weakness: a box to tick with its sentence, over the full width. Portuguese fits: the longest label, "SUCESSOS EXTRAS", needs 132 of 142 px; the sentence wraps if needed. **Achievement:** the same without damage type and weakness. Narrower than 440 px: one column.
- **A choice a script asks for** (WP-027; ours) is the same window: the words of the GM, below them how many to choose, then the options as rows, each behind a diamond that is hollow and filled once it is chosen, one or several alike; up to eight numbers as tiles like those of the difficulty, with the same diamond above the number, more as a field. Nothing is chosen before the player does; the golden frame of the focus on the first one, there for who opened it by a key, is no choice, and the diamond tells them apart.
- **As built** (WP-037; ours): under the title bar a band in the colour of the card's type (G5) with icon, name, what it costs and what it rolls. A target has the picture of its token, not of its portrait. The total that hits or completes stands at the right of the name, with what power scale makes of each success (G38). A choice that is refused stays: the reason is a line in the colours of a failure between fields and buttons. A maneuver without styles is rolled at once; a power, boost, reaction or extra is confirmed, unless its script is certain to ask at once. The focus starts on the first thing to choose, when deleting on _Cancel_.
- **While it is open it follows what it shows** (WP-036t; ours): numbers, words, names, pictures, cost and free dice are always those of now. So are the targets (owner, 2026-12-23): marking another one, or taking the mark off, changes the window at once, with the styles that go with them. What was chosen for a target stays with it, and is forgotten with it, so its dice are free again; what is wrong with the targets stands above the buttons without a press. Only a card that waits in the chat keeps those it was used on. What the player has put in stays, with focus and caret. More dice chosen than are free by now stay too, focus dice also when there are none any more: "0 of …" are free, and the gold button says why not. A chosen style that is refused for a while stays chosen, with the focus, and the reason beside it. Who is hidden meanwhile keeps the last name it was seen by, without a picture and without a word about it, and nothing that happens to it from then on changes the window.

---

## 4. Gaps: what the proofs do not show

**Everything in this section is proposed by us, not in the proofs; the owner adjusts later.** It is approved in advance (2026-12-22) and is the specification to build. Proposals use only what is already in the proofs: cut corners, gold line, paper on navy, diamonds, and the existing colours; none adds a new one. Signs in this table: ▲ strike, ◆ focus, ⬢ charge, ▼ threat. The most important for play come first. The owner answered the four open questions (G3, G11, G18, G38) on 2026-12-22.

| # | What is missing | Why it matters | What we build | Origin |
| --- | --- | --- | --- | --- |
| G1 | The pools change colour. Before: charge blue, focus yellow, threat purple. In the proofs: **focus purple, strike red, charge gold, threat blue**. Since 2026-12-23, by the owner: **charge light blue, threat orange** | Players who know the old colours will confuse purple and blue for a while | Everywhere the same: pools, dice, costs, dialogs. Each pool also gets its sign (▲ ◆ ⬢ ▼) next to its name, so nobody depends on colour | ours |
| G2 | Dice in chat are coloured by **result**. Which **kind** of die it is (ability, strike, focus, threat, progress, bonus, edge, condition), and dice that were lost, are not shown | A strike rolls up to seven kinds together, and players want to see what each brought. Green and blue also look the same to some people | The face keeps the colour of the result. **Success:** the outline is 3 px, in the darker tone of its own face; failure: 1 px. **Kind:** a 9 px sign in the upper left corner, the number moving 3 px right and down: ability none, strike ▲, focus ◆, threat ▼ and progress ■ in the token of the same name (`--ap-die-strike` and so on), and bonus ✚, edge (a chevron pointing up, for ❯ reads as "greater than"), condition ● in `--ap-die-other`, a brown, so that ✚ beside a number does not read as "+5". Extra dice of a maneuver: reckless ✚, quickened and supported ●. Below the dice, when there is more than one kind, a line in words: "▲ 3 strike ◆ 1 focus". **Success lost** (weakened, dazed...): `--ap-die-face`, number `--ap-text-on-paper-muted`, a 2 px stroke `--ap-wound` across, behind the number. **Not rolled** (resisted, guarded): only a dashed outline and "×3" in `--ap-text-on-paper-muted`, no stroke. The reason is written below the dice | ours |
| G3 | Why is a 6 blue? | The rule has to be the same on every card | In a trait check three or more sixes are a critical success, so blue marks the dice that count toward it (**confirmed by the owner**, 2026-12-22). Blue therefore appears **only in trait checks**; elsewhere a 6 is a success like any other | ours |
| G4 | The fourth result, **critical success**, and the names of the others | The rules have failure, partial success, success and critical success. The proofs have "Total Failure", "Partial Success" and "Total Success" | Critical: bar in the blue of charge (`--ap-pool-charge-top`, cream text, 6.25:1), to go with the blue sixes, with a gold diamond at both sides of the words. Keep the names of the rules | ours |
| G5 | Title colours for three of the seven types of card | A player finds a card by its colour | **The colours of the legacy cards are the base, adapted to the tones of the proofs** (owner, 2026-12-22): strike crimson, maneuver blue and power purple are as drawn; achievement green, boost orange, reaction cyan, extra grey. The drawn _Movement_ is green, not grey: the grey is confirmed by the owner, and keeps extras apart from achievements. Cream text on all seven, 4.7:1 or more at the light end. As colour alone is not enough, the name of the type stands in small capitals at the right end of the title band, in the colour of the title; if the title needs the room, it goes below the title, inside the band. Note: _Focus Mind_ is purple because it is a power, not because it is about focus | owner; tones ours |
| G6 | Cards: the cost, a trigger, the gear of a card with a script, and room for five cells | Cost decides whether a card can be used. A strike has five values and Portuguese words are longer | **Cost** is the first cell, with ⬢, and only when it is above 0 (the four cards drawn all cost 0). Damage type stays a line of text, as drawn; trigger ("**Trigger** ...") and what a boost serves ("**For** strikes") too, the trigger first. **Up to four cells** as drawn. **Five:** the foot is 41 high with the label above the value, five columns of 68 px. Range in words. Labels: COST ROLL SDL TGTS RNG; in Portuguese CUSTO DADOS LIM. ALVOS ALC., full words in the tooltip. Gear: 14 px, cream, in the title band left of the icon, for whoever may open the card | ours |
| G7 | Chat cards other than trait checks | Most cards in a fight are strikes and maneuvers | Same frame, label = type, icon = the card's. The bar says the result. **A hit with more than one wound on an enemy** reads "several wounds" for players, never the number, which would give the defense away; the GM and friendly targets get the number. **Green:** hit, goal completed, maneuver that gained dice. **Brown:** no hit but threat caused, progress added or taken. **Red:** miss, held, nothing gained. **Maneuver** dice take the light colour of what they gave, with its sign in the lower right corner: face `--ap-pool-strike` with ▲ `--ap-die-strike`, face `--ap-pool-charge` with ⬢ `--ap-die-charge`. **Power, reaction, extra:** no dice and no bar, the card's text on paper, targets listed below. **Conditions:** one row each: chip (on an enemy without strength), die, result in words. **Trait check with help:** "+ help" after the difficulty | ours |
| G8 | A strike at several targets | One card may hold five results | One section for each target: name in bold on paper, its dice, its own bar 28 high. From the fourth target on, a section shows only name and result and opens with a click. An enemy's defense is never shown to a player, nor how many wounds a hit caused: "several wounds", as in G7 | ours |
| G9 | A roll that waits for a reroll; a cancelled one | Until it is accepted, nothing has happened yet | The frame turns `--ap-accent`, `--ap-line-width-frame`; below the result, on navy, "Waiting: nothing has been applied yet" and two buttons: _Roll again_ (teal, with the rerolls left) and _Accept_ (gold). Only who may press them sees them. Cancelled: bar in grey-blue (`--ap-wound-empty`) with the word in `--ap-text-on-dark`, dice in `--ap-die-face` without ring | ours |
| G10 | A card that cannot be used now, and a value the GM changed for one use | A player should see it before clicking | **Cannot be used:** title band keeps the colour of its type at half saturation (owner, 2026-12-24; grey-blue before), paper `--ap-surface-cells`, icon at half strength, no light under the mouse, text stays fully legible; tooltip says why. If it is the cost, its cell takes the colours of a failure. **Changed for one use:** that cell in `--ap-accent`, all in `--ap-text-on-paper` (8.73:1), with the old value struck out ("~~3~~ 5") and the line "GM: this use only" above the cells | ours |
| G11 | In the picture the padlock is closed and − and + are there. Who may press them on a locked sheet? | In the old system they could not: only the GM could | **With the padlock closed, only the GM uses − and +** (confirmed by the owner, 2026-12-22). Players then see the numbers without them, and the GM always has them (the picture is the GM's view). The guide's "os controles laterais permitem gastar ou somar um dado por vez" (page 3: the side buttons let one spend or add a die at a time) holds for the GM, and for players while the padlock is open | ours |
| G12 | How to change wounds and defense | They change in every fight | Whoever may change them clicks an empty circle to take a wound and a red one to heal it. The place to click is 20 x 27 px, larger than the circle. Highest wounds and defense: with the padlock open, a click on box or diamond opens a small paper panel with − and + for each | ours |
| G13 | More than 6 wounds; a defeated unit | The guide promises room for six; a vehicle may have more | 7 to 9: circles of 11 px every 13 px in the same box. From 10: one red circle and "3 / 12". Defeated: all circles red, the portrait greyed and the word "Knocked out" ("A nocaute") across it, from 58% of its height so that the face stays free, on a bar `--ap-outcome-failure`, text and lines `--ap-outcome-failure-text` | ours |
| G14 | A focus maximum too high for diamonds, and focus above the maximum | A card may give more focus than the maximum (rules, Q30); + may not | Diamonds up to 7; with more, only the numbers. Above the maximum: "3 / 2", all diamonds filled, the extra ones in `--ap-text-on-dark` after a gap of 6 px. + stays disabled, as the guide says | ours |
| G15 | Conditions, edge dice, guard dice, the GM's counter, an armed boost | They change the next roll | One strip of chips between pools and tabs, **shown only when there is something in it**; the cards below then lose 34 px of 401. Edge, guard and counter ("Fury 3") have − and + where the pools have them. The counter is a free number of the GM's for one unit: the GM names it and cards can count with it. It is shown only while it has a name or is above 0. On an enemy players see names without numbers. The GM adds a condition with a + chip at the end, at any time: neither the padlock nor the pencil is needed, as it is wanted in the middle of a fight, and nothing else is unlocked. For the GM the strip therefore stands with the + alone when there is nothing in it | ours |
| G16 | The three personality traits | They are on the old sheet | A label PERSONALITY in the paper column below the background, the three words in one line with small diamonds between; it wraps. The trait list loses about 40 px, one or two rows. The other choice is to leave them out | ours |
| G17 | The rating of a resistance | "Fire" alone does not say how many dice it removes | The number in bold after the name: "Fire **2**" | ours |
| G18 | _**Roll Luck**_ | The rules had no such roll; the old sheet had only _Generic Roll_ (2 dice) | **It has a rule now** (owner, 2026-12-22; rules-spec §2): one die, 1 to 3 negative, 4 to 6 positive, for events that come purely from chance. So **the button is in**, beside _Generic Roll_ as drawn, "Sorte" in Portuguese; it opens no dialog. Its card says "Negative" or "Positive" and is type `luck`: the die in the colour of a failure or a success, never blue (G3) | ours |
| G19 | The sheet with the padlock open | The GM, or a player allowed to, edits there | Padlock open, `--ap-text-on-paper` on `--ap-accent`. Texts turn into fields in the same place and size. Each trait, resistance and card gets a pencil and a bin; each list a last row "+ Add". Bin asks before deleting. _Refresh Basic Actions_ is a teal button below the basic actions, no longer a secret key combination | ours |
| G20 | Empty lists | A new character has nothing | One line in muted text where the list would be: "No traits yet." With the padlock open, "+ Add" below it. No resistances: a dash | ours |
| G21 | Very small texts: labels 10.5 and 11, time and "1–4 of 6" 11.5 | Hard to read on a laptop at normal distance. Brown labels are also slightly too pale at the edges of the paper column (3.99, the usual minimum is 4.5) | Nothing below 12 px, but for the power scale on a portrait (`--ap-size-plate`, owner, 2026-12-23): labels to 12 with less space between letters (1 px), time to 12. Measured with the real fonts, everything drawn still fits. Brown labels keep their colour and stay away from the edges | ours |
| G22 | What a control looks like under the mouse, reached by keyboard, pressed | Without it one does not know what can be clicked | **Mouse:** line `--ap-accent` (on paper `--ap-label-on-paper`), and the fill: `--ap-hover-on-dark` for − and +, closed tabs, chips and rows on navy; `--ap-hover-on-paper` for rows on paper; `--ap-fill-button-hover` and `--ap-fill-button-gold-hover` for the two buttons, which keep their lines. Cards and HUD buttons change only the line, 2 px. **Keyboard:** a 2 px ring 2 px outside the control, `--ap-focus-on-dark` (8.44:1) or `--ap-focus-on-paper` (8.26:1). **Pressed:** moves 1 px down | ours |
| G23 | Combat tracker | The one list everybody watches; no initiative, two sides | On top the queue of the turns of this round (owner, 2026-12-23), then two sections, each with a heading like that of the goals, in the light tone of its side. **Names asked by the owner (2026-12-22): "Main" and "Allies", and "Adversaries"**, no longer the blue and the red team. **Main:** blue, a shield, shown first; the allies last under a lower heading "Allies", green, without a sign, whose tooltip says that they act after the players' characters. **Adversaries:** red, a sword. On `--ap-selection` below a line `--ap-line`, at the bottom, for the GM above the buttons of the fight (owner, 2026-12-23), _End Turn_ (gold) and _Cancel_ (teal) while a unit acts; no longer who acts or who chooses (owner, 2026-12-23), see "Tracker lists". The heading of the side that chooses lights up, on the title band of the maneuver, achievement or strike cards, with the words "choosing who acts" (owner, 2026-12-23). Goals in a list of their own at the bottom, always in sight; each side scrolls by itself, see "Tracker lists" in section 3. **As dense as it can be read** (owner, 2026-12-22): a unit is two lines, a goal one, a heading 27; with a line between them and more space since the owner asked for both (2026-12-23), now 61 px, and a heading 32 (WP-036n, 036q). **Read by its type, not by lines and signs** (owner, 2026-12-23, who found the row crowded); see "Tracker row" in section 3 | owner, ours |
| G24 | What players see of enemies instead of numbers | Exact values are secret | **Asked by the owner (2026-12-22): how much threat an enemy has for its defense must be read at a glance, in the six bands of the old system.** Asked on 2026-12-23 (Q69): the lower line of every unit in the tracker has the colour of its stage, without marks; and wherever a player read the health of an enemy as a word stand the wounds suffered, as a number, in the tracker and the reduced window as circles, never how many it can take. **Tracker:** see "Tracker row" in section 3. **Reduced window:** the wounds as the red circles of the sheet with only their number beside them, and for the threat ▼ `--ap-pool-threat` and the word in the colour of the stage, without the five marks it had (both owner, 2026-12-23); the worst, "Fatal Opening", is a box of `--ap-level-5` with dark text. No empty circle; with none only "0", from 10 on the number alone; from 7 the small circles of G13; knocked out only the word. Spoken it is "5 wounds". Sign and word are the component `reading`. **Dialogs:** both as plain words. The word says it, the colour comes on top | owner; the look ours |
| G25 | Full sheets of NPC and vehicle | The GM uses them all the time | The character sheet without what they do not have: no focus, passion and background; the three pools share the row. **NPC** (one sheet for adversities and allies since WP-045): **the GM sees its traits and skills**, in the paper column as on the character sheet, and rolls them there, as the GM is the one who plays it (owner, 2026-12-22); its resistances stand above the pools. Players never see them (G26). **Vehicle:** resistances in the paper column, charge with its maximum as "4 / 10", no diamonds, and rerolls. The GM's category of an NPC (common, boss...) as a label after its side | ours |
| G26 | The same for players who do not own them | They should see little, and no secret | A window of 420 px: portrait, name, conditions. Friendly: the wounds as circles, the empty ones too, with their number beside them (from 10 on "3 / 12" alone), without a box; below them the threat dice, ▼ and number, in the box the sheet has for the wounds, which ends under the diamond of the defense (owner, 2026-12-23), as **threat is measured by defense, not by wounds** (owner, 2026-12-23). Hostile: its power scale, the wounds suffered as circles and number, the word of G24 for the threat, conditions by name and time | ours |
| G27 | Goal sheet | Goals are half of the game | 420 px: name header; a bar 16 high, cut 5, track `--ap-surface-base` with the line `--ap-line-soft`, fill `--ap-outcome-success-text`; beside it, not on it, "7 / 12" (enemy goals, for players: only "58%"); progress with − and + for the GM; "2 rounds left" in the colours of a failure for a looming goal; "Completed" on a bar `--ap-outcome-success` with its text colour, with _Reopen_ for the GM; "Repeatable, completed 2 times" in words | ours |
| G28 | Roll dialogs, and which button is the main one | Used for every strike | **Gold = the step forward, one in each window; teal = the rest.** (_Generic Roll_ stays teal, as drawn.) **Strike:** on top "▲ 3 left ◆ 1 left"; below, one block for each target, its layout under "Dialog" in section 3: − number + for strike, focus and bonus dice and for extra successes, the damage type to write in, and a box to tick when the target is weak to it. Threat, edge and condition dice are named as "added by themselves", an enemy's threat only in the words of G24. The total needed only where the player may know it; what power scale makes of each success, where it differs, for every target. **Maneuver:** styles as a list with their effect in words. Between two of them stands the divider of the theme, a line with a small diamond, with 8 px inside each row (owner, 2026-12-23). **Trait check:** four difficulties as buttons, _with help_ as a box to tick. **Deleting:** the button in `--ap-outcome-failure`, text and lines `--ap-outcome-failure-text` | ours |
| G29 | Action HUD on the map | The acting player's quick list | **Foundry's hotbar** (owner, 2026-12-22): cards are dragged onto its slots; the basic actions of the acting unit stand in a second row above it and its own actions in a third above those (owner, 2026-12-24, as in the old system; more than a row holds wrap), only during its turn, with the same slots, so that both read as one bar. It keeps Foundry's colours and sizes. Name and text of the card on hover. A card that cannot be used now is grey and half gone, with the reason above its text (ours). No colour of the card's type: it would break the one bar (ours). Where the bar has five slots in a line, so has the row. WP-039 | owner |
| G30 | GM panel for a quick roll, and the GM's one-use changes | Asked for in the old system | A small window, 320 px, on navy: name, ability, dice with − and +, difficulty, a gold _Roll_. One-use changes: right-click on a cell opens − and + for that cell; it looks as in G10 | ours |
| G31 | Item sheets | Where the GM makes cards | 560 px: title band in the colour of the type with the icon, as on the card; fields on paper, labels above; the result of each face of a maneuver as six dice, a click changes nothing, strike, charge; recommended cost beside the cost, for the GM. Skill and resistance: the same, 360 px, name and rating **Numbers have − and +** (owner, 2026-12-24) in one box with the field: square ends, 32, in the script 26, and one line between two parts. 112 wide, as no number has more than two digits (owner), and so is the field of the dice; arrow up and down do the same. The two dialogs of the GM with numbers have them too, there in the frame of a counter (G15), the number in bold accent (owner, the same day). **The window of a card has one size in all its tabs** (owner, the same day): 1120 x 800 for the GM, whose script needs it, 860 x 720 for a player | ours |
| G32 | Script editor | GM only, the tab "Automação" of a card's window | As in the mockup, on the flat paper of G31, not on navy. Three columns: blocks and examples at the left (250 px), the script in the middle on `--ap-surface-cells`, in words at the right (270 px) with what the chosen block is for and what can be done with it. Below 900 px the right column goes under the script. A block is a sentence with its fields in it, on paper, with a 4 px line at the left that says what it is for: doing something `--ap-label-on-paper`, deciding and repeating `--ap-pool-threat-top`, asking `--ap-pool-focus-top`; what is inside is moved in. Fields stand only in the block, not a second time at the right. Beside each number a small box with a calculator and an arrow, both drawn by us in `--ap-selection`, opens the list of where the number comes from; its name is the tooltip. It is left out where the card can only be read. A box to write in has no quotes around it and is as high as its text. What can be done with the block: two equal columns, in pairs. A faulty block: that line in `--ap-wound`, and the reason in words, bold with a "!". A warning, which stands in the way of nothing: the word "Aviso:", plain letters and a broken line at the left in `--ap-outcome-partial`, and the same broken line around its control; the block keeps its own line. Opening the tab makes the window 1120 × 800, as far as the page has room. For powers, reactions and extras a list above the editor asks what sets the card off (`fires`), a field like those of the tab "Carta". Built, not seen yet | ours |
| G33 | Connection warning; settings; the old choice of an accent colour | The warning must be noticed; the rest is Foundry's window | Warning at the top centre, cut 8, line `--ap-accent`, in the colours of the result bar: partial success while waiting, failure when lost, with icon and words. Settings stay as Foundry draws them. **No accent colour choice any more:** the colours of this identity have meanings | ours |
| G34 | Smaller and larger windows than 1024 x 736 | Many laptops have less than 736 px of height for the window | The window can be resized. Smallest 720 x 560. **Lower:** only traits and cards get shorter; everything else stays. **Narrower than 980:** cards in one column; narrower than 860: pools two by two. **Larger:** more height for the lists; from 1400 wide three cards in a row; the paper column stays 296 | ours |
| G35 | Foundry's own sidebar, chat log and windows. The proof draws the whole chat log | Restyling them breaks with other modules and with each Foundry update | Style only what is ours: our windows (with the title bar as drawn, its buttons being Foundry's), our dialogs and our chat cards. Sidebar, message box and other windows stay Foundry's | ours |
| G36 | Movement | Too much tires, none feels dead | Only short changes of colour, 120 ms, and a wound circle that fills in 200 ms. Nothing moves that must be read or waited for. With "reduce motion" on in the computer: none at all | ours |
| G37 | More than two tabs | Notes, or a third group of cards, may come | They share the width; from the fourth on, or when a word does not fit, the diamonds go and the text is 18 px | ours |
| G38 | Power scale | It doubles or halves strikes, and no proof shows it | "SCALE +1" as a label in the name header before the padlock, only when it is not 0. In the tracker a plate "+1" on the portrait (owner, 2026-12-23), see "Tracker row". The strike card goes on saying, to everyone, that scale changed a result (WP-015). **Players may see an enemy's power scale** (owner, 2026-12-23, who had said no the day before; Q46), but not how strong _shielded_ or _unguarded_ is on it. So it is on every surface: the plate in the tracker, the label in the reduced window, and in the dialog of a strike "Power scale: each success counts ×2" (or ÷2) at the right of the target, behind the total needed or, where that is secret, alone. The chat cards go on telling the threat an enemy gains and the dice its guard or resistance removed (owner, 2026-12-22). | ours |

**Added with the character sheet (WP-032), ours too:**

| # | What | Proposal |
| --- | --- | --- |
| G39 | Highest focus and wounds, defense and power scale (replaces the paper panel of G12) | While the sheet is edited, the strip of chips (G15) carries them with − and +, beside edge, guard and counter. One place for all numbers without a counter of their own, and it works by keyboard |
| G40 | The GM edits a sheet whose padlock is closed | A pencil beside the padlock, of the same shape, turns the fields on. So the GM's sheet looks as drawn during play, and need not be released to be edited |
| G41 | Which trait is "selected" in the proof | The one whose roll is being asked for: marked from the click until the roll is made or the dialog closed |
| G42 | Cards outside a fight | They keep their colours, though no card can be used then (rules-spec Q48): with all of them grey one could not tell them apart. A click says why. In a fight, G10 holds |
| G43 | Grip, pencil and bin of an item | In a row at the right, below a card or at the end of a line. The grip is what one drags to sort |
| G44 | The GM gives and takes conditions | The + of G15 opens the strip into all conditions, those that hold in full colour and the others pale; a click changes one |
| G45 | One of a few, all in view (the side; later the difficulties of a trait check) | Component `choice`: buttons side by side, cut 5, line `--ap-line-on-dark` on base. The pressed one is filled with `--ap-selection`, lined in accent, bold, with the diamond of a tab before its text |
| G46 | The side of an NPC, vehicle or goal | In the header, where a character has its race: the kind of the actor, then "Friendly", "Neutral" or "Hostile" in the same label, and for the GM the category of an NPC, with a diamond between two (owner, 2026-12-24); while the GM edits the sheet the choice of G45, which for an NPC has "Neutral" between the two (owner, 2026-12-24). On a goal it stands among the GM's controls, and its label says "Goal of the party" or "Goal of the enemies". While its tokens are on different sides neither is pressed, and a line says so |
| G47 | Rerolls of a vehicle | A fourth counter beside the three pools, without their colours. The info band, where a character has them, is not there |
| G48 | The GM's controls of a goal | Always in view, as it has no padlock. Name and picture are edited after the pencil of G40, and so is the number of completions |
| G49 | The state of a goal | "Completed" with a diamond at both sides on `--ap-outcome-success`; the rounds left on `--ap-outcome-failure`; what it says of repeating as plain text below. A completed goal keeps a full bar, though its progress is 0 again |

**Added with the turns and times (WP-036c), ours too:**

| # | What | Proposal |
| --- | --- | --- |
| G50 | Turns lost, and more actions than one | In the tracker row, muted, and only when there is something to say, in a short form ("−1 turn", "+1 action"); in full in the tooltip and the spoken name. At the end of the second line; where that has no room, in the first as a number with a sign: a round arrow for turns, a bolt for actions |
| G52 | How long a condition still lasts | At the end of its chip an hourglass and the number in `--ap-text-on-dark-muted`; rounds or turns, and whether the present one counts, in the tooltip. In the tracker only in the tooltip of the icon. **Of enemies too, for players** (owner, 2026-12-22; Q67); how strong it is stays secret |

---

## 5. Fonts

Families are the owner's choice, stated in the guide. They ship in `assets/fonts/` and are declared in `styles/tokens.css`; nothing is fetched at runtime.

| File | Size | Covers | Used for |
| --- | --- | --- | --- |
| `cormorant-garamond.woff2` | 37.6 kB | weights 300 to 700 in one file | 700: name, section and card titles, open tab, chat names, window title. 400: closed tab |
| `cormorant-garamond-italic.woff2` | 23.7 kB | 400 italic | passion, background |
| `inter.woff2` | 48.4 kB | weights 100 to 900 in one file | 400: running text. 700: labels, numbers, buttons |

- **Use only 400 and 700**, and italic only in Cormorant Garamond. The proofs use Inter italic once, in Foundry's message box, which stays Foundry's (G35).
- **Characters:** the Latin set of the source: English, Portuguese and western European languages, and – — … · × − “ ”. Not in it: ≥ and the letters of Polish, Czech or Turkish, which appear in the fallback font. A translation that needs them adds the source's _latin-ext_ files (WP-043). The signs of G1 and G2 are drawn shapes, not letters.
- **Checked:** text set in these files has the widths drawn in the proofs, in both families (Portuguese widths in section 3 were measured the same way).

**Licence:** both under the SIL Open Font License 1.1, which allows shipping them inside any software as long as the copyright notice and the licence go with them and the fonts are not sold by themselves. The fonts stay under that licence whatever the system's own is. Texts: `assets/fonts/OFL-CormorantGaramond.txt` and `OFL-Inter.txt`. **Source:** Google Fonts; addresses in `assets/fonts/README.md`.

---

## Recorded decisions

The choice of the two typefaces, the six named colours, the sizes the guide states and the layout of the drawn screens are the owner's, given with the proofs. Readings in section 1 (C1 to C12) and all of section 4 are ours.

| Date | Decision |
| --- | --- |
| 2026-12-22 | **All proposals of section 4 approved in advance**: "pode pré-autorizar. Se precisar de ajustes, eu peço depois". The owner had not read them yet: each stays marked as ours, and any may change when he sees it |
| 2026-12-22 | The two fonts of the guide may be downloaded and shipped with the system |

_Append: date, what the owner changed, number of the gap._
