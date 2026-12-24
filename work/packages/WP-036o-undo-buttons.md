# WP-036o · Back and forward by a turn, and calmer headings

|                 |                                                    |
| --------------- | -------------------------------------------------- |
| **Lead**        | lead-interface                                     |
| **State**       | built, checked without Foundry                     |
| **Base commit** | 98675a2                                            |
| **Branch**      | `wp/036o-undo-buttons`, in `.local/wt/036b`        |
| **Depends on**  | WP-036n; WP-029e for the engine behind the buttons |

## Goal

The owner, 2026-12-23: the way back to a turn became too complex; "just a control to go back and redo turns, without blocking things", for the player too. Then, on the groups of the sidebar: further apart, "Aliados" as a lower heading, and all headings in the visual theme of the goals, in the colour of the group.

## Result

| Wish | Now |
| --- | --- |
| Back and forward | Two arrows at the right end of the heading "Turnos", for the GM: "Retroceder um turno", "Refazer um turno". No question, no reason, no notification; pale and disabled when there is nothing in that direction. The clocks in the rows are gone with all that belonged to them |
| For the player | "Cancelar turno" while a unit of theirs acts, as before; afterwards "Refazer turno" in its place, for as long as it can be done |
| "Retomar último turno" | Gone, for the GM too |
| Headings | Like that of the goals: sign, capitals, line, diamond; grey, blue, green, red, golden, on the ground of the rows. 27 px instead of 24 |
| "Aliados" | A lower heading: line, word, line; no sign, no diamond, no gap above it |
| Groups apart | 18 px of dark ground everywhere, no golden line. It was 8 and 10 |
| Who chooses | No golden frame: the heading lights up with the ground of the old band, and says "escolhendo quem age" |

**Whole units in a sidebar 900 px high**, with two goals: the usual fight of nine units is seen whole, as before. Of a crowd of 20, seven of whom have acted, 9, as before. At 500 px each list shows one whole unit, and three goals are whole.

## What it needs of the engine

`canGoBack`, `canGoForward`, `canRedo` (true or false) and `goBack()`, `goForward()` of the fight. The names are settled with WP-029e; built here against a stand-in. Not used any more: `canResume`, `cancelTurn` of `src/rules/turn-order.mjs`, `rewindBlocker`, `rewindTo` and the texts `ANIMAPRIME.Turn.Rewind.*`; they are the engine's to delete.

## Decisions

- **The strip on top keeps its height for the GM when it has no button,** as an empty gap in the colour of those between the groups. Without "Retomar último turno" it would come and go, and the arrows with it: a second quick click could meet "Cancelar turno". Measured in every state of a round, the arrows stand still. Only when the queue gets a scroll bar do they move, 10 px to the left; they stand 10 px apart, so none comes to lie where the other was.
- **"Ninguém mais pode agir nesta rodada" is only spoken now.** Above the golden button "Próxima rodada" it made the strip higher, and moved the arrows.
- **"Principal" and "Aliados" light up each for itself,** by the units below them that may act. By the rules allies may act only when no character can, so today it is one or the other.
- **A lit heading has the words in the place of its line,** so it is as high as the others and nothing moves; the longest one fits beside a scroll bar.
- **In a window less than 760 px high the gap shrinks,** to 5 px at 500, or the lists would lose their one whole unit.
- **The keyboard focus** stays on the arrow that was pressed and goes to the other one when it has become disabled.

## Sizes

| `npm run build:prod`        | WP-036n | WP-036o | Limit  | Left  |
| --------------------------- | ------- | ------- | ------ | ----- |
| Windows of a player, code   | 86,604  | 86,540  | 87,000 | 460   |
| Windows of a player, styles | 32,291  | 32,692  | 33,000 | 308   |
| Entry, code                 | 58,534  | 58,534  | 60,000 | 1,466 |
| Entry, styles               | 39,789  | 39,789  | 40,000 | 211   |

## Checked

- `npm run check` in its six parts and `npm run build:prod`.
- **On the real `CombatTracker` of Foundry in headless Edge,** with a stand-in for fight and server: going back to the start of the round and forward again with the keyboard; the place of the arrows in every state at 560 and 900 px; no arrows, no empty heading and no empty strip for a player.
- **The lines of the rows** at 300 px with a scroll bar, in both languages, 48,720 lower and 9,600 first lines each: nothing cut, covered or too wide. Only two words told together end in an ellipsis, less often than before, as the clock is gone.
- **Contrast,** computed in `tests/apps/level-colours.test.mjs`: names of the headings 8.67:1 or more when quiet, 5.29:1 or more when lit.
- **By eye,** at 1x and 2x: GM and player, the main side, the allies alone and the adversaries choosing, start of the round, 500 px high, both colour schemes of Foundry, English, the frame of the focus on heading, arrow and button.

## Not checked

Nothing of this was run in Foundry, nor against the engine of WP-029e: C51, C52 and C55 to C60. Not tried: popped out, another browser than Edge, a touch screen, an interface scale other than 100%, a screen reader. A player who clicks "Cancelar turno" twice quickly may meet "Refazer turno" with the second click; the turn is then as it was before.

## WP-036p · The player's buttons at the bottom, one right edge, borders

Branch `wp/036p-player-strip-below`, on top of e1b348a, with the engine of WP-029e. Five wishes of the owner on the pictures, 2026-12-23.

| Wish | Now |
| --- | --- |
| The player's turn buttons at the bottom, with more padding | Below the goals, where the GM has the buttons of the fight. 8 px above and below instead of 4, the buttons 30 px high instead of 26. Nothing on top any more. The GM as before |
| One right edge, with a scroll bar or without | All that stands at the right ends 14 px before the edge of the panel, in rows, headings and goals; nothing moves when a bar comes. It was 8 px, the buttons 4, and 10 more beside a bar |
| The same space at both sides of "Aliados" | 10 px from the letters to both lines, in both languages. The word has not moved |
| Darker lines between the rows, their colour as a border of the block | The lines at 60%; the full colour above and below each block |
| A proof without gaps | Only pictures, see below; nothing of it is built |

**Decisions**

- **The player's strip keeps its 48 px free when it has no button,** as plain dark ground, for whoever has a unit in the fight. Else the lists of a full panel would shrink and grow with it, and "Assumir" would move under the pointer. In a fight that fits nothing of this is seen.
- **"Aguardando o Mestre" went to the bottom too,** or it would push the lists down as it comes.
- **The right edge follows the real scroll bar:** the inset of a row is worked out from its own width against that of the panel, so the edge is the same whatever width a browser gives the bar, up to 14 px.
- **The friendly block begins in blue and ends in green** when allies stand last, without a border between "Principal" and "Aliados".
- **The goals have borders in the colour of their own lines,** a grey-blue. Beside the golden heading it looks right: gold there would compete with the frame of the focus and the strip.
- **The lit border of who acts covers the lower border** when it is the last row: one edge.
- The heights are the same as before, as the borders take no room of their own.

**The proof without gaps:** `prova-sem-espaco-mestre.png` and `prova-sem-espaco-escolhendo.png`. The four headings have 5 px more above. Where two blocks touch, only the upper border of the lower one is drawn: two colours on each other look like a mistake. A lit heading has its padding even, 7 px above and below, so its word stands 2 px higher than when quiet. It wins 34 px in a fight that fits, but no whole unit more: of 20 units 9 are whole at 900 px with gaps and without; each full list shows about a quarter of a row more.

| `npm run build:prod`        | WP-036o joined | WP-036p | Limit  | Left  |
| --------------------------- | -------------- | ------- | ------ | ----- |
| Windows of a player, code   | 86,670         | 86,795  | 87,000 | 205   |
| Windows of a player, styles | 32,692         | 32,967  | 33,000 | 33    |
| Entry, code                 | 56,625         | 56,625  | 60,000 | 3,375 |
| Entry, styles               | 39,789         | 39,789  | 40,000 | 211   |

**Checked** in headless Edge on Foundry's own `CombatTracker`, with a stand-in for fight and server: the right edge at 900, 760 and 560 px, GM and player, with and without bars, to a tenth of a pixel; the places of the lists with the strip empty, with one and two buttons and with its words, the same in all four at 900 and 500 px; one whole unit in each list and three goals at 500 px; the arrows at one place in every state; all lines of the rows again, in both languages, with nothing cut or covered; the letters of "Aliados" and "Allies" to the lines beside them, in the picture.

**Not checked:** nothing of this in Foundry, C25, C42, C52, C54, C56, C59, C60, C66, C69 and C70. Not tried: popped out, Firefox, touch, another interface scale, a screen reader.

## WP-036q · No gaps, and buttons that are symmetrical

Branch `wp/036q-no-gaps-buttons`, on top of ed6ae8c. The owner chose the proof without gaps, and wrote about the buttons (2026-12-23): "the border is bevelled but does not follow the alignment of the vertical and horizontal sections of the button, this makes them asymmetrical. If that cannot be solved, use round borders."

**No gaps.** The four blocks touch, with one border between two, that of the lower block; only the last has one below. The headings are 32 high instead of 27, with the 5 px more above the word; "Aliados" within its block is as before. A lit heading has 7 px on both sides. The gap, its shrinking in low windows and the rule for the colour of the friendly block's end are out. In a window below 583 px the room above the headings shrinks, and the goals may take 31% instead of 30%: else the third goal would be cut at 500 px. There is no whole unit more: of 20 units 9 are whole at 900 px, as with gaps.

**The buttons.** There were two causes:

1. In the tracker the button had a cut of 5 px, but its inner line worked out its own from the 7 px of the large button: 5.8 instead of 3.8. The band between the lines was wide at the corners and thin along the sides. Now the inner cut follows from the cut of its own button.
2. The lines were layers cut with `clip-path`, which a browser does not put on whole pixels. The blocks of the tracker stand at fractions of one, and "Assumir" is 60.8 wide, so a line was soft on one side and sharp on the other. Now the lines are borders with `corner-shape: bevel`, which a browser puts on whole pixels and makes equally wide on every side.

The cut corners stay. Mirrored left to right and top to bottom, the new buttons are the same to the pixel at 1x and 2x, in every size and kind; at 1.25x and 1.5x top and bottom are the same, and left and right differ only in the smoothing of the corners. The ring of the focus now has cut corners too.

**Round in a browser that does not know `corner-shape`.** It is in Chromium since 139, so in the app of Foundry 14.371, Chrome and Edge. Elsewhere the buttons have round corners in the same sizes, which the owner allowed for them.

**Other cut frames, looked at and not changed**

- The first cause is in none: portrait, wound box, card, icon, chat card and field each have the right inner cut. Two are off by less than half a pixel: the bar of a goal in the small sheet (0.4) and the portrait in the tracker (0.2).
- The second is in all of them, wherever they stand at a fraction of a pixel. It is little seen, as few have two lines close together. The same mend would make them round in a browser without `corner-shape`, which changes the drawn identity; to keep the cut there it takes about 190 B of styles in the entry, where 39 are left. That is for the owner.

**More room in the tight buttons** (owner, on the pictures, the same day: "just more vertical padding", then "not in all, only in those without padding"). Only these have changed:

- **"Assumir"**: 28 high instead of 24, and 8 px beside its word instead of 4. Type and inner line stay as they are: the button uses the 2 px between the two lines and 2 of the 5 below, so the row keeps its 61 px. With the shorter word for the last stage it has them in every line.
- **The GM's four buttons**: 30 high with 8 px around them, as those of a player, by one rule for all.
- The sign ▶ of the GM stays 24 x 24: it has room, and in a full line none is left for more.
- No other button of the picture is as tight as "Assumir" was.
- In a window below 527 px both strips shrink, to 26 and 4 px at 500, that of a player too, where it had 30 and 8. For the GM it is needed for one whole unit in each list and three goals.
- Whole units seen at 900 px: 9 of 9, and 9 of 20, for GM and player, as before.

**All buttons at the bottom** (owner, the same day, who took our proposal). The GM's buttons of the turn stand above "Encerrar combate" and "Próxima rodada"; the kept empty strip on top is gone.

- The place stays free when it has no button, plain ground, so that nothing moves: the arrows, the lists and the row of the fight stand at the same height in every state, at 900 and 560 px.
- The two rows were told apart by their ground; the owner then asked for one zone, see below.
- **"Próxima rodada" has one place.** With nobody left it came to the strip, in the place of "Encerrar turno"; now it becomes golden where it is.
- **A double click does one step** (ours): its second click does nothing on the buttons of the turn and of the fight. It could begin a second round, which cannot be taken back. The arrows are as before.
- "Não há nenhum combate" and "O combate ainda não começou" with its button stay on top: at the bottom the second click on "Começar combate" would meet the buttons of the fight.

**"À mercê"** instead of "Totalmente aberto" (owner, the same day), in both places and in the help of the script editor; English is the same. The word was the reason why a unit at that stage had only 4 circles beside its button; now it has 6 like the others, and so has an enemy whose turn a player may take. What stays is that the turns stand in the first line at that stage: "Fatal Opening" with one of them has no room. The accents are whole; nothing between the word and its list cuts.

**The power scale on the portrait** (owner, the same day: "take the power scale out of the cell, put only a +X in the corner of the picture, in a way that goes well with the layout").

- A plate in the lower right corner, built from the frame of the portrait: its line, its cut, the ground of the row. It reads on any picture, also a grey one. "+10" has room.
- **A little smaller** (owner, on the pictures, the same day: "just make the label of the power scale a tiny bit smaller, and it can go into the project"): 15 high instead of 17, "+1" 21 wide instead of 23, type of 11 px instead of 12 (`--ap-size-plate`, for this plate alone). Line and cut are as before. With 12 px in 15 the number all but touched the line on a usual screen. On the 20 px rows of the queue the plate is the same now, no longer as high as the picture: more of the face is seen.
- Tooltip of the portrait and spoken after the name: "Escala de poder +2". Nothing at 0; "−1" with a real minus sign.
- The lines are free of it: the name has its room, "age de novo" is told in words again beside a scale, and three conditions stand there where there were two.

**Players see an enemy's scale** (owner, the same day, who changed Q46). In the tracker the plate is the same for all. Defense, total needed, maximum of wounds, threat as a number and the strength of conditions stay secret, and a hidden unit is not in the page at all. Where the scale was still withheld from players, for the owner to decide (opened in WP-036r):

- the reduced window (`brief-parts.mjs`, `headerPart`): the condition `isSecret` goes, and its test; the label is there already;
- the strike dialog (`action-options.mjs`): an enemy's factor is not given, and `options-view.mjs` tells it only behind the total needed, which stays secret; it needs a line of its own and probably a string;
- chat cards: nothing to do, they tell everyone that scale changed a strike.

**One zone at the bottom** (owner, the same day): the lit ground is behind both rows, one line above, 8 px above, between and below the buttons, 4 in a low window. Without a turn we let the zone be only behind the lower row, its line coming down to it: a lit empty field would look as if something were missing there. No button moves: they stand at the same height in every state, at 900 and 560 px. The lists have 10 px more.

| `npm run build:prod`        | WP-036p | WP-036q | Limit  | Left  |
| --------------------------- | ------- | ------- | ------ | ----- |
| Windows of a player, code   | 86,795  | 86,595  | 87,000 | 405   |
| Windows of a player, styles | 32,967  | 32,976  | 33,000 | 24    |
| Entry, code                 | 56,680  | 56,680  | 60,000 | 3,320 |
| Entry, styles               | 39,789  | 39,983  | 40,000 | 17    |

The code of the entry is that of the branch with the engine's fixes. Step 1 gave some styles back, but the heights in low windows and the borders of the buttons took them. The plate and the zone were paid for in the styles of the tracker itself; seen of that is only that the triangle stands 2 px before its number instead of 3 and the icons of conditions are no longer 10% transparent.

**Checked** in headless Edge on Foundry's own `CombatTracker`, with a stand-in for fight and server: the blocks at 900 and 500 px, GM and player, at rest, choosing and acting; one whole unit in each list and three goals at 500; the arrows at one place in every state; the right edge at 900, 760 and 560; the lower lines of 48,720 rows in each language; the keyboard on the arrows. The buttons on a page of their own, before and after, in all kinds and sizes, at 1x, 1.25x, 1.5x and 2x in browsers started at that scale; pressed with the mouse at 1x and 1.5x; and once with round corners, as a browser without `corner-shape` would draw them.

**Not checked:** nothing of this in Foundry, C51, C52, C60, C66 and C71 to C76. The buttons of dialogs, sheets and card windows were seen only on that page, not in their windows. Not tried: popped out, a real Firefox, touch, another interface scale, a screen reader.

## WP-036r · The power scale is open everywhere

Branch `wp/036r-scale-open`. The owner, asked about the reduced window and the dialog of a strike (2026-12-23): "yes, the power scale is not hidden or secret information".

- **Reduced window** (`brief-parts.mjs`): the label "Escala +2" stands for an enemy too, where it stood for the others.
- **Dialog of a strike** (`action-options.mjs`, `options-view.mjs`): at the right of an enemy a player reads "Escala de poder: cada sucesso conta ×2", or ÷2. Who may know the total needed reads "Acerta com 6 sucessos · " before it. One string instead of the two before, which did not stand alone. Nothing where the scales are equal; no new element, no change in template or styles.
- **The factor holds only the two scales.** It is `powerScaleFactor` of attacker and target, without a condition, a boost or what a script multiplies. An enemy has it only for a strike, and a unit hidden from players has none.
- **Still secret, and pinned by tests** beside the new behaviour: defense, difficulty, total needed, threat as a number, maximum of wounds, edge, guard and the strength of conditions, _shielded_ and _unguarded_ among them. A test changes these and the boost, and what a player gets of the scale stays the same.

**Looked at for other places that withhold it**

| Place | Found |
| --- | --- |
| Tracker | Open since WP-036q |
| Reduced window, dialog of a strike | Opened here |
| Dialogs of maneuver, achievement and the other cards, choices of a script, goals | Use no power scale |
| Chat cards | Tell everyone already that scale changed a strike |
| Full sheets | Tell it to whoever may open them |
| Notice to the GM about changed numbers (`number-notice.mjs`) | For the GM alone, about changes, not about who may know them |
| Values for the bars of tokens (`trackableAttributes`) | The scale is not offered to anyone, GM included; left so |
| Comments in both files | Said that it is secret; corrected |

| `npm run build:prod`        | WP-036q | WP-036r | Limit  | Left  |
| --------------------------- | ------- | ------- | ------ | ----- |
| Windows of a player, code   | 86,595  | 86,645  | 87,000 | 355   |
| Windows of a player, styles | 32,976  | 32,986  | 33,000 | 14    |
| Entry, code                 | 56,680  | 56,680  | 60,000 | 3,320 |
| Entry, styles               | 39,983  | 39,891  | 40,000 | 109   |

The scale alone gave 20 B of code back, the circles below took 170, and the squares taken out gave 64 B of code and 201 B of styles; the diamond by itself and the number beside the circles took 109 B of styles in the entry, where the shared components are.

**Circles and no squares in the reduced window** (owner, on the pictures, the same day: "instead of '5 wounds' put the red wound circles with just the number beside them. And the little squares beside the name of the threat stage are not needed"; the dialog he approved).

- **Wounds of an enemy:** one red circle of the sheet for each suffered, and the number. None: only "0". From 7 the small circles, from 10 the number alone, as in the tracker. No empty circle: a test compares the line for units that can take 11 and 99. Knocked out: only the word, as before. Spoken: "5 ferimentos".
- **Wounds of a friend:** the same, with the circles it can still take; from 10 on "3 / 12" without the one circle, which would read as one wound (on the full sheet that stays, G13). Spoken: "Ferimentos: 2 de 6". Knocked out: the word before them.
- **The defense of a friend** stands in the line of its threat dice, no longer with its wounds (owner, on the next pictures, the same day: "threat relates to defense, not to wounds. On the sheet it makes sense to join the two, in the reduced window it does not"). **▼ and the number are framed** by the box the sheet has for the wounds, which ends under the diamond (owner, on the pictures, the same day: "put the frame on the threat as it was before with the wounds, in the windows where the defense appears"). It is the same box with the same styles. An enemy shows no defense, so no frame. Spoken: "Dados de ameaça 4, Defesa: 7". The diamond is a partial of its own now, `ap-defense`, which the wounds of the sheet use too; its portrait with wounds and defense is the same to the pixel. All four kinds of unit have a defense.
- **The GM** never gets this window but always the full sheet, which has not changed.
- **Threat of an enemy:** ▼ and the word in its colour. A friend's is ▼, a number and the defense, framed.
- **The squares are out for good**, in the gallery too, which alone had them left: `marks` of `readouts`, its styles and its template. The `level` of `threatReadout` stays: a condition of the script editor compares with it. No script, chat card or stored value read the marks.

**Checked** on a static page in headless Edge with the real templates, styles and strings: the reduced window with 0, 1, 5, 6, 9 and 14 wounds, knocked out, of friends of all four kinds with 0, 2 of 6, 6 of 6 and 3 of 12, knocked out with 3, 9 and 12, threat 0, 4, 14 and 104, defense 0, 5, 12 and 15, in both languages, at 420 px and at its least width of 320; both windows as a player in Portuguese, the dialog also as GM, in English with a long name, and 360 px wide. In the dialog the sentence takes two lines, as the total with the scale did before.

**Not checked:** nothing of this in Foundry, F4 and the changed C22, F3 and P2. Not tried: popped out, Firefox, a screen reader.

## WP-036s · Three findings of the eighth round

Branch `wp/036s-round-eight`. Small faults seen in Foundry on 2026-12-23, all in the tracker.

- **The spoken line names only who may be chosen.** It looked at who was waiting, not at who may go, so it said "Main and allies choose" while an ally would have been refused (Q24). It now names the heading under which a free unit stands, the one that is lit. Characters and allies are never free together, so the text for both is gone.
- **"May act" is no longer visible in a row**, only spoken: on a player's page it cut "Carrasco dos Sete Espelhos". Nothing is lost: a unit that may act always stands under a lit heading, which stays in sight while its list scrolls, and a unit there that may not go has its own words ("next round", "takes no part"). For the player who may take the turn the button said it already.
- **Who fights without a token is followed by its combatant.** The tracker asked whether the actor has any token, so one on another scene hid the change. The name and the conditions had the same fault and are mended with it. The hidden state had not: that change comes from the combatant or the token, not from the actor.
- **The picture that stayed old** (seen once, after picture, video, video in quick succession): Foundry makes a still of a video and writes it into the combatant when it is ready. The still of the first video could be ready after the second change and take its place, and Foundry then keeps it for good. `_getCombatantThumbnail` now asks again when the picture has changed meanwhile. The cause was found by reading and is repeated in a test; whether it is what was seen in Foundry cannot be proved.

**Seen, not mended:** when no still can be made of a video, as its file is missing, the drawing of the whole tracker fails. By reading only; Foundry's own tracker does the same.

| `npm run build:prod`        | WP-036r | WP-036s | Limit  | Left  |
| --------------------------- | ------- | ------- | ------ | ----- |
| Windows of a player, code   | 86,645  | 86,766  | 87,000 | 234   |
| Windows of a player, styles | 32,986  | 32,986  | 33,000 | 14    |
| Entry, code                 | 56,680  | 56,680  | 60,000 | 3,320 |
| Entry, styles               | 39,891  | 39,891  | 40,000 | 109   |

**Checked** in headless Edge on Foundry's own `CombatTracker`, with a stand-in for fight and server: a player's page in Portuguese, 300 px wide, while the adversaries, the characters and the allies choose; the lit heading and the spoken line agree each time. Each fix has a test that fails without it.

A token whose video cannot be read (a file that is gone) kept the whole tracker from being drawn. It gets the usual picture of a token now.

**Not checked:** nothing of this in Foundry, C17, C25, C63, C67 and C77. Not tried: popped out, Firefox, a screen reader.

## WP-036t · The open dialog follows what changes

Branch `wp/036t-open-dialog`. Finding of the ninth round, older than this package: with the dialog of a strike open, the GM changed wounds and power scale of the enemy, and the dialog went on telling the old ones.

**Cause:** `chooseOptions` was given the options once, as values, and the dialog drew from them until it closed. Nothing told it of a change. Only the roll and the check at the gold button looked again.

- **It is given a function now**, and asks it for the options at every drawing: the same `optionsOf` with the same reader (`readerOf`) that made the first ones. So what a player may not know stays out in the same place, and a unit that has changed sides is read as what it is now. A test changes defense, threat, maximum and side of a target and searches what a player gets.
- **Which changes:** of actors, tokens, items, effects, fights, combatants and scenes. The listening is in `DrawsChanges` (`static EVENTS`), where the windows of actors had their own; changes within 20 ms are drawn once, and only parts that say something else. A token that only moves is nobody's business, as before. The hooks go in `_onClose`, by whatever way it closes; Foundry calls it when its closing animation is done, and draws nothing in between.
- **What the player has touched is kept apart** from what the card proposes. So modifier, damage and style follow the card until the player touches them. The caret of a text and the one of several radio buttons that had the focus are put back, which Foundry does not do.
- **What is typed, ticked or chosen draws no field again**, neither at once nor at the next event: these values are functions, which the templates call and the comparison of what is drawn leaves out.
- **More dice chosen than are free by now** stay as they are and are refused in words at the button, as before. That was the simpler way, and no choice disappears by itself. "0 of 1" are free then, and − brings the number down to what is possible at once. The reason goes by itself when the dice are free again.
- **Hidden meanwhile:** for a player no numbers, no picture, and the last name it was seen by, not a new one. Nor does anything else tell what happens to it from then on (found at the reading gate: a style turned grey when a hidden enemy was knocked out or changed sides). `optionsOf` takes everything but the name from such a target: it counts as a friend, and no style is refused as long as one is hidden. A card that waits in the chat does the same, also when it is opened again, and leaves the refusal of a style to the GM's client. So styles that were grey can be chosen at the moment of hiding; the roll is refused all the same. A skill check has no targets. For the GM nothing changes. **Deleted**, alone, with its scene or its actor: it keeps its place, but its numbers are secret for everybody, as nobody can tell its side any more; an actor whose token is gone would be judged by its prototype, and that may be a friend. The GM reads the short words of an enemy then. The roll is refused as before.

**The other questions**

| Question | Found |
| --- | --- |
| Styles of a maneuver, skill check, goals, a card that waits in the chat | The same dialog, mended with it |
| Choice of a script (`ChoiceDialog`) | Its numbers can be old too. They come from the GM's client, which has run the script up to there; to renew them it would have to run again at every change. Not cheap, so left. The GM's client checks the answer and asks again, with "changed" above it |
| Before deleting (`DeleteDialog`) | Holds two names from when it was opened. Left: a rename in those seconds changes nothing about the question |

**Room for it.** The dialog cost about 700 B at first. Given back without a change in behaviour: one place that listens instead of two, one list of what matters of a token, one function that tells the user something (`tell` in `request.mjs`) instead of four, and the reading of the fields without defaults they always have. For the finding of the reading gate: the parts that all four large sheets begin and end with are named once, in `partsOf`. The windows of actors now draw up to 20 ms later after a change of a token or a fight, and several at once only once.

| `npm run build:prod`        | Before | WP-036t | Limit  | Left  |
| --------------------------- | ------ | ------- | ------ | ----- |
| Windows of a player, code   | 86,809 | 86,988  | 87,000 | 12    |
| Windows of a player, styles | 32,986 | 32,986  | 33,000 | 14    |
| Entry, code                 | 56,680 | 56,709  | 60,000 | 3,291 |
| Entry, styles               | 39,891 | 39,891  | 40,000 | 109   |

**Checked** in headless Edge on Foundry's own `ApplicationV2`, with a stand-in for units and server: a strike at two enemies, scrolled, with dice, a tick and a selection in the text; wounds, stage, scale, name, cost and free dice change and all of the rest stays; one target hidden; a style chosen by the keyboard; closed by the gold button, _Cancel_, Escape and from outside, each time without a listener left. After the finding of the reading gate again, and with it: a maneuver and an achievement whose hidden target is renamed, wounded, marked as knocked out, changes sides, defense, scale and conditions, and the window stays the same to the letter; and typing or ticking, then an event, which leaves the fields alone. Twenty faults put in by hand each make a test fail.

**Known limit:** a − or + that is held down in the very moment the middle is drawn again does not count, as its button is a new one. The gold button is not replaced, but it moves when the middle changes its height: by 23 px for each target that is hidden, 46 px with two. If that happens while it is held down, the press is lost and nothing is spent.

**Not checked:** nothing of this in Foundry, P37. Not tried: popped out, Firefox, a screen reader.

## WP-036u · Findings of the tenth Foundry round

Branch `wp/036u-round-ten`.

| Found | Cause | Now |
| --- | --- | --- |
| Focus counter and its chip go while a focus die is chosen, and every roll is refused | Both were shown only while the unit has focus dice | They stay for who had some when the counter was touched: "0 de 0", − works, + is off. Also at 0, so that the button under the finger keeps the focus of the keyboard. Untouched they go, as before |
| A new token picture comes about 1 s late, or not at all without another event | While Foundry fades, it writes the old picture into `token.texture` at every frame | `src/apps/token-picture.mjs` asks for the picture of an active effect (`token.overrides`), then for the stored one. Both are new at once |
| The dialog of the maneuver opens at 0,0, too wide, and closes after 1 s | The window is a form, and its field `style` hid `form.style` | The field is `styleId`. The gold button of all questions was named `submit` and hid `form.submit`: it is `answer` now. A test goes through all templates and all names that the code fills in |
| The focus goes to "Normal" when the chosen style is refused for a moment | Its radio button was switched off, and what is off cannot have the focus | The chosen one is never switched off. The reason stands beside it and the gold button refuses. Once another is chosen it is off like the others |

**The other counters:** strike dice and extra successes are always there. Bonus dice go when they do not count, at a goal that is hampered; they are never refused then and add nothing, so nothing is stuck, and they are as chosen when the goal changes sides again. Left so.

**The other pictures.** The tracker read the picture right in the usual case, as its hook runs before the first frame. But a combatant that was made ready anew in that second, as by the next turn, took the old picture and kept it. It asks the same function now, after a picture that was given to the combatant itself. The reduced window and the sheets show the portrait of the actor, which nothing fades.

**The only name left** that a form has too is `name`, the path of a document's name in the head of the sheets and of a card. Foundry's own sheets have it as well, and nobody asks a form for its name.

**Room, in the build.** esbuild writes `import"../chunk-….mjs"` into every entry point for each file below it, also where nothing is taken from it: 170 statements, 5 kB in all. `tools/bundle.mjs`, new, drops those where both is true: the entry has loaded the file long before, and the order in which the files run is the same without the statement, which it works out from the graph alone. 1,410 B in the windows of a player. Another 600 B would be as safe for the order, but they let the browser fetch files at the same time that it otherwise finds one after the other, so they stay.

| `npm run build:prod`        | Before | WP-036u | Limit  | Left  |
| --------------------------- | ------ | ------- | ------ | ----- |
| Windows of a player, code   | 86,988 | 85,771  | 87,000 | 1,229 |
| Windows of a player, styles | 32,986 | 32,986  | 33,000 | 14    |
| Entry, code                 | 56,709 | 56,709  | 60,000 | 3,291 |
| Entry, styles               | 39,891 | 39,891  | 40,000 | 109   |

**What the build could break.** A file that does something by itself as it loads, and that a window needs without taking anything from it, if the entry did not load it: such a statement is kept. A window loaded without the entry: there is none. If esbuild ever writes its imports in another way, the build stops with "Imports of … not understood". A source map stays right, as the line of a dropped statement stays.

**Checked** in headless Edge on Foundry's own `ApplicationV2`, with a stand-in for units and server: the maneuver opens in the middle, 480 px wide, and is gone 0.26 s after closing (with the old name again at 0,0 and 577 px wide); a chosen style is refused, keeps the focus, is left with the arrow key and is off then; a focus die is taken back after the focus is gone. The files of both builds are loaded in Node with something in place of Foundry that answers everything: the entry and then each file, and all of them in two orders. Sixteen faults put in by hand each make a test fail.

**Not checked:** nothing of this in Foundry, P37 to P41. The fading of a picture was read in Foundry's code and tried with stand-ins only. Not tried: popped out, Firefox, a screen reader.
