# Smoke checklist

Manual checks run in a real Foundry v14 by `qa-tester` (or by the owner). Unit tests cover the rules; this covers what only a running Foundry can show. Owned by `lead-quality`; every package that adds a user-visible behaviour adds or updates steps here, and WP-050 completes it for release.

**For every step** record: done / failed / blocked, what was seen, and any console message from `systems/animaprime-reboot` (errors **and** deprecation warnings count as failures). Never record a step you did not execute.

**Environment to note in every report:** Foundry build, browser, world name, `game.system.version`, modules enabled (none, unless the step says otherwise), user role.

Section status: **A** is testable now. **B–H** describe what must be covered; their steps get written by the package named next to each, when the feature exists. **✔** behind a number: passed on 2026-12-22 in Foundry 14.371, details in the package.

---

## A. Boot and data (testable now · WP-001)

Setup: `npm run check` → `npm run build` → `npm run link` → start Foundry → create a world on _Anima Prime: REBOOT_ with no modules → log in as GM, console open.

| # | Step | Expect |
| --- | --- | --- |
| A1 | Load the world | No error or warning mentioning `animaprime`. `game.system.id === "animaprime-reboot"`, `game.system.version` equals `package.json` version |
| A2 | `Object.keys(CONFIG.Actor.dataModels)` and `Object.keys(CONFIG.Item.dataModels)` in the console | 5 actor types, 9 item types, as in `system.json` |
| A3 | Create an actor of each type from the sidebar | Type names localized; each opens the placeholder sheet without error |
| A4 | For each: `actor.system.toObject()` | Defaults as in `src/data/actor-models.mjs` (units: defense 5, health 0 of 2 …) |
| A5 | Create an item of each type | Default icon per type; opens; `item.system.toObject()` matches `src/data/item-models.mjs` |
| A6 | Open both compendia; open every entry (7 + 6) | All open; names, icons, `system` fields present; no validation warnings |
| A7 | Drag _Basic Maneuver_ from the compendium onto a character | Item appears on the actor; `system.gain.r1…r6` are numbers |
| A8 | Place a character token; open the Token HUD status palette | 14 system conditions + core's _Dead_ and _Unconscious_, with icons and English names |
| A9 | Toggle _Poisoned_ on, then off | `actor.statuses.has("poisoned")` true then false; icon on the token |
| A10 | Token configuration → resource bar | `health` is offered as a bar attribute |
| A11 | Switch the client language to Português (Brasil), reload | Actor/item type names and conditions in Portuguese; no raw `ANIMAPRIME.*` keys visible |
| A12 | Switch core theme light ↔ dark with a placeholder sheet open | Sheet readable in both |
| A13 | Edit `styles/placeholder.css` while `npm run dev` runs | Change appears without a full reload. Needs the server option **hotReload** on (Foundry's application configuration, off by default); without it the step is blocked |
| A14 | Log in as a player (second browser profile) owning one character | Loads clean; can open the owned sheet; cannot open an unowned adversity |

## B. Actions, as GM and as a player (WP-014, 018, 019)

One step group per action type — skill check, maneuver (each style), strike (single target, multi-target, vs resistance/weakness, vs a different power scale), achievement (friendly and hostile goal), power, boost, reaction, extra — each asserting: gate messages when not allowed; the pool offered; the chat card; the documents changed and by how much; exactly one update per document (count with a temporary `Hooks.on("updateActor")` counter). Plus: reroll then commit; commit without reroll; a player attempting to commit a tampered message. Plus: one strike by a unit at power scale 1 on two targets, at scale 0 and scale 1: each target is resolved with its own scale (doubled for the first, unchanged for the second).

## C. Combat round (WP-016, 036)

Start with 2 characters, 1 ally, 2 adversities, 1 goal. Take / end / cancel turn from each side; alternation; side continuing alone; ally last; defeated unit skipped; unit joining mid-round; token disposition flipped mid-combat; round rollover; looming goal countdown; combat end resets pools. Verify on the GM **and** a player client that the tracker agrees after every step.

The script and exact steps are in `work/packages/WP-016-combat-documents.md`.

| # | Step | Expect | Run by |
| --- | --- | --- | --- |
| C1 | `wp016.rounds()` as GM, with `wp016.watch()` on every page | The rows of the package's table; `wp016.watched` ends the same on every page | WP-016 |
| C2 | The same with a second GM connected, and once more after the active GM left | One card, one start of turn, one countdown for each; the numbers as in C1 | WP-016 |
| C3 | Tracker as a player: "Take", end and cancel one's own turn; another's; the first of a round | The button stands only at units that may go and are one's own; refusals with a text, nothing written | WP-016, 036 |
| C4 | A card outside a fight and out of turn, a reaction in and out of a turn, a limited card once too often, in both languages | Refused before the dialog, with the reason; charge and uses as before | WP-016, 039 |
| C5 | A hidden adversity takes its turn with _doomed_; look at tracker and chat as a player | Neither its name nor a card; the GM has both. A refusal does not name it | WP-016, 036 |
| C6 | Reload a player's and the GM's page in a running turn; ask for the last step again under its old id | The turn, the order and the uses are as before; the repeat changes nothing | WP-016 |
| C7 | As a player in the console, `combat.update({ round: 1e9, turn: 3 })`, and `{ "system.round": 9 }` | The first is put right within a moment, no turn starts, no page hangs, no effect with a duration ends; the second is refused by the server | WP-016 |
| C8 | Two GMs press _End turn_ at the same moment | One turn ends; the other GM reads that the fight has moved on | WP-016 |
| C9 | End the fight with Foundry's button | It asks; then pools 0, conditions gone, an effect without a duration stays, the fight is gone, in one request | WP-016 |
| C10 | A unit with all wounds: its own cards, cards aimed at it, one with `raisesFallen`, a roll that waits while it falls, in both languages | Refused before the dialog, with the reason; the one card goes through; the roll says that the unit took nothing more | WP-016, 022 |
| C11 | A player takes the own unit out of the fight (`wp016.leave()`) and uses cards; then a GM does | For the player nothing changes: out of turn is refused, limits count. After the GM the unit is out: no card at all | WP-016 |
| C12 | A player unlinks the own token in a running fight (`actorLink: false`), takes its combatant out and adds it again, links it again; the same with another actor of theirs. Then the GM takes it out and adds it | No second turn, no card, no "Take", with the reason; the GM reads who takes no part. Linked again it is who it was. Whom the GM adds acts from the next round on | WP-016 |
| C13 | A player adds the own unit to a second running fight and takes it out | Nothing changes in the first fight, where it can go on using cards. The GM reads that it takes no part in the second | WP-016 |
| C14 | A player adds an own unit to a running fight, in the middle of a round; in both languages | Without a GM's doing it takes part: it can be aimed at, but takes no turn and uses no card, reactions included, with the reason. From the next round on it is like the others. A unit new to the fight has the dice of a beginning at once; taken out and added again, by a player or a GM, it gets none. Of two tokens of one actor, one of them unlinked, only the first joins, in either order, and the GM reads so; a GM can add the second | WP-016 |
| C15 | GM: an adversity and a character at 2 turns each round; play a round, with the page of a player open | The character: "2 left", in its first turn "then: 1" ("acting" is only spoken since 036g), and below in its list a line with "acts again"; after the first turn its row is there again; after the second it is only in the queue, with two places. The GM sees the same of the adversity. For the player that one leaves its list with the first turn like one that has no other, and comes back when it may act | WP-036c, 036d, 036j |
| C16 | A card that gives a turn, one that takes the next, one that gives one more action; at a friend and at a visible enemy, then at a hidden one | "+1 turno", "−1 turno", "+1 ação" on both pages, or in the first line the number with an arrow or a bolt, in full in the tooltip, gone when used up; nothing of the hidden one on the player's | WP-036c, 036d |
| C17 | Fight with units of one turn each | No word of turns in the rows; who may act is told by the lit heading, "may act" is only spoken; who acts is told by the ground of the row, who has acted by the place in the queue | WP-036c, 036h, 036j, 036s |
| C18 | Add a unit to a running fight, as GM and as a player; again one that is not let in (C12) | Never "takes no part" before "acts from the next round on"; the one that is not let in reads "takes no part" after 3 seconds | WP-036c |
| C19 | Take `windows/combat-tracker.mjs` away, reload with the combat tab open, put it back, click the tab. Again with another tab open | One message each time it fails; the tracker appears at the click | WP-036c |
| C20 | C15 and C16 in Portuguese, with long names, four conditions, scale, 7 wounds and threat of two digits; as GM and as a player; popped out too | Every unit is two lines high and no button is cut; only names end in an ellipsis; what is shortened is whole in the tooltip | WP-036c, 036d, 036f |
| C21 | A fight with characters, allies and adversities; one with allies alone against adversities; both languages | "Principal", "Aliados", "Adversários", no empty heading and nowhere a blue or red team; the tooltip of the small heading "Aliados" says when they act. When the characters have all acted, "Aliados" is the only heading of that side | WP-036d, 036j, 036o |
| C22 | An enemy with defense 10 and 0, 2, 6, 8, 11 and 12 threat dice, looked at by the GM and by a player, in the tracker and in the reduced window | Six stages. Tracker: the lower line in the colour of each, for the GM also threat / defense. Reduced window: ▼ and the word in its colour, no little squares beside it, the last in a red box. For the player neither threat nor defense, in the page's source either | WP-036d, 036f |
| C23 | GM and player, sidebar at 300 px, in Portuguese: "Toren das Cinzas" with a turn more, a turn less, an action more and two turns each round; acting, waiting and beside "Assumir" | The name is whole in every row; the words about turns stand in the second line, or as a number with a sign in the first; no word but a name is cut; all of it is in the tooltip | WP-036f |
| C24 | Point at a name that fits, then at a very long one; the same on the first and the last row, and popped out | No tooltip at the first. At the second the whole name, at its left, with the threat of the row in sight | WP-036f |
| C25 | Let a side choose with characters alone, with allies alone, with both, and then the adversaries; as GM and as a player, also with a screen reader | No text on top, for a player nothing at all there. The heading of who may be chosen lights up, "Principal" blue, "Aliados" green, "Adversários" red, with "escolhendo quem age"; the others stay quiet, no golden frame, nothing moves. The place of the turn's buttons at the bottom is plain dark ground. Spoken, once each: the side of the lit heading and no other: "Principal escolhe quem age", also while allies wait below; "Aliados escolhem", once no character can act; "Adversários escolhem" | WP-036f, 036i, 036j, 036o, 036p, 036s |
| C26 | Six units at the six stages, friends and enemies, one of them acting, one that has acted, one knocked out; as GM and as a player; point at each row | Every name white, the whole lower line but the wounds in the colour of its stage, found at a glance and easy to read on each ground, orange and red clearly apart; it stays when the unit has acted, and its picture is as bright as before; the one knocked out is struck out and grey | WP-036f, 036j |
| C27 | The same rows, wounds and threat, as GM | Circles for the wounds taken and not taken, and "3/10" with the word of the stage, for each unit; the tooltips say what they are | WP-036f, 036j |
| C28 | The same as a player | Friends: a red circle for each wound suffered and the threat as a number, the maximum of wounds in the tooltip. Enemies: the circles and the word. Nowhere an empty circle; without wounds a small 0. Knocked out: of enemies neither | WP-036f, 036j |
| C29 | The buttons of a row: with the mouse, by keyboard from name to name, by touch, also in the row that acts; press "hidden", "knocked out" and ping, then the next row without moving away. The first row below a band and a row with _Take_ too | They appear at the end of the first line in place of "acts again" and turns, the row does not change its height, the focus is not lost; pressed ones are marked; none is hit instead of _Take_ | WP-036f, 036g, 036j |
| C30 | GM, sidebar at 300 px, both languages: the side that chooses has units at all six stages, with scale, turns, conditions and wounds of two digits; point at each row; again so low that the list scrolls | The word of the stage is always there and whole, also under the pointer; between circles and threat there is space; the button is a square with a sign, says "Assumir turno: …" in its tooltip and works. A player reads "Assumir" | WP-036g |
| C31 | "Arauto da Maré Escura e Profunda" acts, with three conditions; GM and player; reach its name, and one cut in a row that does not act, by pointer and by Tab | The tooltip has the whole name, for the keyboard too, and goes away with the focus | WP-036g, 036h |
| C32 | Main side with allies and adversaries, sidebar at 300 px and 900 high, GM and player | A fine line below every unit, in the colour of its side; name, numbers and small words each easy to find; about 13 units for the GM. Every button of a row answers over its whole height, also in the first row and above "Assumir" | WP-036h |
| C33 | A unit with three conditions, scale and a turn more: after its first turn, and once it has had all | After the first turn "age de novo" stands whole beside the conditions, its name ends in an ellipsis; nothing ends in "age …" | WP-036h, 036j, 036q |
| C34 | A fight with characters, allies and adversities, GM and player: let one of each act in turn, then knock one out; point at rows that act and that do not; an ally with a hostile token; a fight with allies alone | Rows lightly blue, green and red; the one that acts with a lit border all around in a light tone of its side; under the pointer brighter, but not like a turn. The hostile ally is red. With allies alone their band is green. Goals have no tint | WP-036h |
| C35 | Pass the pointer over tokens on the scene, then over their rows; also of a unit with several turns | Every row of the token gets brighter, in the queue too, and goes back | WP-036h, 036j |
| C36 | Let a unit of a player act, then an enemy; look as GM, as its player and as another player; end and cancel the turn; then let a side choose, close the round, end the fight | Nowhere a visible "… está agindo". Whoever may end the turn has "Encerrar turno" and "Cancelar turno" at the bottom, for the GM above those of the fight; the others no strip. The list of a player without a turn does not move between a turn and the next choice. "Não há nenhum combate", "ainda não começou" and "Ninguém mais pode agir" are there as before | WP-036h, 036i |
| C37 | 8 units on the main side with allies, 10 adversaries, 3 goals; sidebar at 300 px in a window about 900 high, then about 500, half of the units have acted; then a small fight; GM and player | The queue and each side scroll by themselves under their headings; goals and the buttons of the GM are always in sight and work; at 500 at least one whole unit of each list. The small fight does not scroll and nothing is stretched. With the scroll bar "À mercê", numbers of two digits and "Assumir" are whole | WP-036h, 036j |
| C38 | The same fight: scroll both sides, then change wounds, threat and a condition, on the scene and by a card; then let a unit take its turn that is out of sight; scroll away and change something again | The lists stay where they were scrolled. At the beginning of the turn the row that acts comes into sight at the end of the queue, the page does not move; after that nothing scrolls by itself | WP-036h, 036j |
| C39 | With another tab open, let a unit far down take its turn, then open the tab of the fight; the same popped out, also minimized meanwhile | The row that acts is in sight when the tab opens; the popped-out tracker follows each turn. After "minimized" it may stand elsewhere until the next turn | WP-036h, 036j |
| C40 | Twelve goals; none; only one side in the fight | The goals take a third at most and scroll; without goals or units a list takes no room | WP-036h |
| C41 | Tab through all names and buttons of a long fight, forward and back; end a turn with the keyboard, as a player; a screen reader while turns change | No focus hidden behind a heading or an edge; after the end of the turn it is on the strip with the buttons at the bottom, or the heading of the side that chooses, and Tab goes on from there; a click on that heading takes no focus, and the keys still move a token. "… está agindo" is said once for each turn, and not again when a number changes | WP-036h, 036i |
| C42 | As a player, with an enemy they do not see in the fight and all others done: the enemy may act, acts, has acted. Compare strip, headings and what a screen reader says | Each time "Aguardando o Mestre" at the bottom, no heading lit, nothing spoken | WP-036i, 036p |
| C43 | GM and player: play a round with units of all three kinds; cancel a turn, bring it back with "Redo turn", cancel it and take it again; begin the next round | "Turnos" on top: who took a turn, in that order, the acting one last and lit, each gone from its list. Cancelled it is back in its list, resumed lit again. The new round has no "Turnos" until somebody acts | WP-036j |
| C44 | A unit the player does not see acts between two others; then the GM shows it, and hides it again | For the GM it has its place. For the player nothing is there, neither a gap nor a number, until it is shown; then it is in its place | WP-036j |
| C45 | A unit is knocked out after its turn, another before it; one joins in the middle of the round; one that has acted is taken out of the fight | The first stays in the queue, struck out; the others are in the lists of their sides; the last is gone from both | WP-036j |
| C46 | Let one of each side act, sidebar at 300 px, on a bright and a dim screen | The lit border is found at a glance, as strong on each side, whole also beside a scroll bar and above a heading; no text moves when a turn begins or ends; the focus on its name, the lit heading of a side that chooses and the line of a portrait look different; the ground of the row is as grey as the others of the queue; all text is easy to read, "À mercê" too | WP-036j |
| C47 | With the keyboard: focus the name of a unit and let it take its turn, cancel it, end it, begin a new round; the same with a screen reader | The focus goes with the row into the queue and back. A row in the queue is spoken with "já agiu", the lit one with "está agindo" | WP-036j |
| C48 | Units with 0 of 2, 2 of 3, 5 of 6, 5 of 7, 7 of 9 and 10 of 12 wounds, friends and enemies, as GM and as a player; let them take and heal a wound; compare with the sheet | The circles of the sheet, smaller, after a red drop. GM: up to 6 with the empty ones, beyond that "5/7" without a circle. Player: only red ones up to 9, then "10"; the same for an enemy that can take 7 or 70, in the page's source too | WP-036j, 036k |
| C49 | The sheet of a character with 7 to 9 wounds | The stroke in the small circles stays inside them | WP-036j |
| C50 | A fight with units of all three kinds, GM and player, sidebar at 300 px, with real portraits (a face, a whole figure, a token that is not square) | Portraits of 40 px with a line in the colour of the side, blue, green or red, the knocked out too, never red for the worst stage of a friend; the face to be seen; the threat at the same place from row to row, for up to three circles; the border of who acts whole around the portrait; no word cut but names | WP-036k |
| C51 | Let two of each side act, one of them twice; point at rows; let a unit of the queue change its side | Rows on top all dark grey with a grey heading, who acts too, who has only the lit border. The line of each portrait has the colour of the present side, on the short rows too. The queue touches the block below it, with one line between them. Before the first turn a player has no queue, the GM only the heading with its two arrows | WP-036k, 036q |
| C52 | C51 with one unit in the queue; with nobody left in the lists; so many that the queue scrolls; in a window 500 high | The lit border is whole at the bottom, right on the line of the next block; each list shows a whole unit at 500 | WP-036k, 036q |
| C53 | The open sidebar over a dark, a light and a colourful scene: tabs of the fight, chat, actors, compendiums and settings; close it, open it; pop the tracker out; interface scale 80% and 150%; both colour schemes of Foundry | A thin gold line at the left edge from top to bottom in every tab but the chat, which looks as Foundry made it. Closed: no line. Popped out: only the frame of the window | WP-036k |
| C54 | GM, Portuguese, 300 px, the side that chooses with a scroll bar: threat 12 of defense 5, 13 of 10 and 28 of 13; wounds 10 of 12, 20 of 24, 4 of 6, 3 of 4; scale +1; then 5 of 6 circles, "Vulnerável" and scale without the button | Every number whole and right, nothing over it: "10/12", "20/24", "4/6", four circles that can be counted; the button ends where the words above it end, apart from the scroll bar. The scale is "+1" on the portrait and in neither line | WP-036k, 036q |
| C55 | GM: three units take turns, with cards that wound and give conditions. Then "Retroceder um turno" at the right end of the heading "Turnos", again and again to the start of the round, and "Refazer um turno" as often | Each press undoes or redoes one turn at once, without a question or a notification: wounds, threat, conditions and the queue go with it. At the start only forward can be pressed, at the end only back; the other is pale. Tooltips in the language of the game | WP-036o |
| C56 | As C55, quick clicks without moving the mouse, there and back; also from a turn to a side that chooses and to the end of the round, and with so many units that the queue gets a scroll bar | The arrows never move under the pointer, with the scroll bar neither. No other button is ever pressed. "Retomar último turno" is nowhere | WP-036o, 036p |
| C57 | As C55 with the keyboard: Tab to an arrow, Enter several times | The focus stays on the arrow; when it is disabled, it is on the other one, and its frame is whole | WP-036o |
| C58 | A player beside it, before the first turn, during it and after the GM has gone back; look for `goBack` in the HTML of the tracker | No arrows, no empty heading "Turnos", no empty strip on top; the search finds nothing | WP-036o |
| C59 | A player takes a turn, uses a card and cancels: "Cancelar turno", then "Refazer turno". Then cancel again and let somebody else take a turn; and cancel while another player looks on | The buttons are at the bottom of the panel, below the goals. "Refazer turno" stands where the two stood and brings the turn back with what it did. It is gone when it can no longer be done; the other player does not have it, nor the GM, who has the arrow | WP-036o, 036p |
| C60 | A fight with a main unit and an ally in the lists, a queue, adversaries and goals; then let the main units all act; 100% and 80% interface scale; a window 500 high | All headings alike, each in its colour: grey, blue, green, red, golden. No gap between the blocks, and a little more room above the headings than below, but for "Aliados" and the one that is lit. "Aliados" with a short line at its left, no sign, no diamond, its name under "Principal", as far from the line at its left as from that at its right. At 500 each list shows a whole unit and three goals are whole | WP-036o, 036p, 036q |
| C61 | Foundry's light colour scheme for the interface, a running fight: the GM's page and a player's, the tracker in the sidebar and popped out; then the dark scheme | "Rodada 8" is dark on the parchment and as easy to read as the signs beside it; in the dark scheme as before | WP-036m |
| C62 | GM, keyboard only: "Encerrar combate" and "Cancelar"; on a unit's sheet "Restaurar ações básicas" and "Cancelar" | The frame of the focus is back on the button, in the tracker or on the sheet, as soon as the question has closed; the next Tab goes on from there | WP-036m |
| C63 | Give a token in the fight another picture, then a video, then another video, also all three within a second or two; then a new portrait and a new name to who fights without a token, also when its actor has a token outside the fight; then a token whose video file does not exist | The row changes at once on every page, without a step of the fight. For the missing file the usual picture of a token, and the tracker is drawn as ever | WP-036m, 036s |
| C64 | In Portuguese: "Encerrar combate" with a card that waits | No "Yes" or "No"; the text names what ends | WP-036m |
| C65 | A usual fight in a sidebar 900 px high, GM and player: units with 1, 2, 3, 4 and 6 wounds to take, one with 5 of 7, one knocked out, conditions, scale, one long name | GM: "▼ 4/10 Exposto" in one piece, the word right after the numbers. Player: "▼ 4" of a friend, "▼ Exposto" of an enemy. All begin at one place up to three circles; more of them push it to the right. Nothing touches, no number or word is cut | WP-036n |
| C66 | The same: look at the whole bar, at 100% and 80% interface scale, on a usual screen | One line where two blocks touch, in the colour of the lower one: blue, red and for the goals grey-blue; a grey one above the queue, and one below the last block. The lines between its rows are darker and still seen. The small words are easy to read | WP-036n, 036p, 036q |
| C67 | An enemy with 1 of 3 and one with 1 of 5 wounds, on a player's page; then one wound more to each | Both rows alike before and after: nothing tells how much an enemy can take | WP-036n, 036s |
| C68 | GM, Portuguese, the choosing side with a scroll bar: threat 12 of defense 10 with wounds 20 of 24, then 4 of 4; point at the rows; the window 500 high; the tracker popped out | "À mercê" whole and apart from the button, circles that can be counted; each list shows its heading and one whole unit, the goals are whole | WP-036n |
| C69 | A player with a unit of theirs, sidebar 900 and 500 px high, few and many units: the side chooses, "Assumir", the turn, "Cancelar turno", "Refazer turno", "Encerrar turno"; the same by keyboard; another player and one without a unit look on | "Turnos" begins right below the round. The buttons are at the bottom, always in sight; without them there is only the dark ground, and no list grows or shrinks when they come or go. By keyboard the focus goes from "Assumir" to the strip at the bottom, and Tab reaches it after the goals. Who has no unit has no room kept there | WP-036p |
| C70 | GM and player: a side with a scroll bar beside one without; add units until each list has one, then take them out; the tracker popped out; in Firefox too | Conditions, "a nocaute", the buttons, the ends of the heading lines, the arrows and the numbers of the goals stand under each other at the right, and nothing moves to the side when a bar comes or goes. Rows, lines and the lit border reach the edge or the bar | WP-036p |
| C71 | The buttons, looked at closely, at 100%, 125% and 150% of the screen and with the interface scale at 80% and 150%: "Encerrar turno" and "Cancelar turno" of the GM and of a player, "Assumir", the sign ▶, "Próxima rodada", a dialog with a golden, a teal and a disabled button, the sheet, the window of a card; point, press, Tab to them; in Firefox too | The inner line has the same distance from the edge on all sides and at the corners; left and right, top and bottom alike. Pressed, the button goes down as a whole. The ring of the focus is whole. In a browser that cannot cut corners they are round, nothing else is different | WP-036q |
| C72 | GM and player, 100% and 80% interface scale: the buttons of the turn, "Encerrar combate" and "Próxima rodada"; "Assumir" on a row with conditions above it, pointed at and with the keyboard; then an adversary that belongs to a player, with the word "À mercê" and a scroll bar; a window 500 high | The buttons of GM and player are of one height, with room above and below their words. "Assumir" has room on all sides, touches neither the signs above it nor the line below, and its row is as high as the others. In the longest line its word is whole. At 500 the buttons are lower and each list shows a whole unit | WP-036q |
| C73 | GM, few units and so many that all lists scroll: take a turn, end it, let the other side choose, play the round to its end; quick double clicks on "Encerrar turno", "Cancelar turno", "Próxima rodada" and "Começar combate"; the same with the keyboard | "Turnos" right below the round from the start on. The buttons of the turn come and go above those of the fight, and nothing else moves, neither arrows nor lists nor the buttons of the fight. Between two turns there is plain dark ground above the lower row, and the line of the zone comes down to it. A double click does one step, never "Encerrar combate" or a second round. With nobody left "Próxima rodada" is golden, and the focus is right before "Encerrar combate" | WP-036q |
| C74 | In Portuguese, a unit with more threat than its defense: the row of GM and player, its tooltip, the dialog of a strike, the test "Como a ameaça aparece" in the script editor and its help | "À mercê" everywhere, with both accents whole; "o alvo parece no mínimo à mercê" | WP-036q |
| C75 | GM and player, both languages: units of all kinds with power scale 0, +1, +2, +10 and −1, among them an enemy, one knocked out, one with a light and one with a dark picture, and one that takes two turns; change a scale during the fight; point at a portrait; a hidden enemy with a scale; look for the defense of an enemy in the HTML of the player's page; 80% interface scale; in Firefox too | A small plate in the lower right corner of the portrait, in the colour of its frame, easy to read on every picture, on the short rows too; none at 0; the same for GM and player. Its tooltip says "Escala de poder +2", a screen reader says it after the name. It changes at once. Nothing at all of the hidden enemy, no defense | WP-036q |
| C76 | GM: the bottom of the panel while a unit acts, while a side chooses and when nobody is left; with few units and so many that all lists scroll; 900 and 500 px; by keyboard to the buttons and, after the end of a turn, to the empty place; then a player's page | Acting: one lit zone behind all four buttons, one line above it, no line and no other ground between the rows, the same distance above, between and below. Else the zone is only behind the lower row. No button and no list moves between the two. The ring of the focus is seen. A player has the same zone with one row | WP-036q |
| C77 | A player's page in Portuguese, sidebar 300 px, while the adversaries choose, with enemies called "Carrasco dos Sete Espelhos" and "Arauto da Maré Escura", more of them than fit; then as the GM; then with a screen reader | Both names whole, no "pode agir" in any row, "escolhendo quem age" in the lit heading, which stays while the list scrolls. A name is read with "pode agir" after it | WP-036s |

## D. Conditions (WP-016, 019)

For each of the 14: apply, observe the mechanical effect of rules-spec §6 in play, observe removal/expiry. DoT conditions roll at start of turn and can cleanse.

## E. Sheets and HUDs (WP-031 … 040)

Every surface of legacy-analysis §8: opens, edits persist, edit lock respected, drag/drop and sorting, popped-out window, both themes, both languages, narrow width. Screenshots attached.

The character sheet (WP-032). Later sheets repeat these steps. Details in `work/packages/WP-032-character-sheet.md`.

| # | Step | Expect | Run by |
| --- | --- | --- | --- |
| E1 ✔ | Open the sheet as owner with the padlock closed and open, as observer, with "limited", without any right | Cards and rolls; also −/+ and fields; tabs only; refused with a text, twice | WP-032 |
| E2 ✔ | As a player: drop an item, sort, and send a form with an added field, on a locked and on an observed sheet | Nothing changes | WP-032 |
| E3 | As a player, padlock closed: open an item by a shortcut of the hotbar or by script and change it | Read-only. Failed on 2026-12-22 | WP-035, 039 |
| E4 ✔ | As a player, from the console: `enableEdit` of an actor | Refused. An unlinked token accepts it (known) | WP-032 |
| E5 ✔ | Connection slowed down: many quick clicks on − and +; the GM closes the padlock meanwhile | Every click counts, none past a limit; the rest is dropped | WP-032 |
| E6 ✔ | Take the sheet's code or styles away, reload, open two sheets; put it back, open again; styles more than 10 s late | A message; then it opens, one window for each actor | WP-032 |
| E7 ✔ | Pop out and dock again while a number changes; use −/+, a field and the tabs in both places | Right everywhere, one window | WP-032 |
| E8 ✔ | By keyboard: a button at its limit and Tab; through the whole sheet; a trait, then Escape | The focus stays in the sheet and returns to the trait; no token selected, no pause | WP-032 |
| E9 ✔ | Watch the page while one pool, a wound, a condition, experience and the prototype token change | One part each; nothing for the last two | WP-032 |
| E10 ✔ | 720 × 560, 1024 × 736 and 1560 wide, both languages, locked and editing | No text leaves its box, nothing scrolls sideways | WP-032 |
| E11 | The production build: open the sheet, use a card, pop out | As the development build | WP-051 |
| E12 | GM: edit each of the four kinds of unit, change "Turns each round" with − and +, also by keyboard; stop editing | Not below 1. Outside editing only there when it is not 1. On a player's open sheet it is without buttons | WP-036c |
| E13 | Give conditions for rounds and for turns of the bearer, in its own turn and outside it; end turns and rounds; look at the sheet, the reduced window, the GM's list and the tracker | An hourglass with the number, in words in the tooltip; the number goes down as the time does; in the turn in which it was given it says "after this one" | WP-036c |
| E14 | The cost of a card of an adversity, with 1 and with 2 turns each round | With 2 it counts as the category below | WP-036c |
| E15 | GM: sheet with the padlock closed and the pencil off, press the + beside the chips, give two conditions, take one, close with the tick; also on a unit without any chip, by keyboard, and popped out | The list opens at once, a click changes one condition, nothing else can be edited; the tick closes it. A player has no + | WP-036f |
| E16 | By keyboard, pencil on: delete a card in the middle, the last one, the only one; a trait and a resistance likewise; once with Cancel | The ring is on the bin of the next, else of the one before, else on the tab (cards) or on + (traits, resistances). With Cancel on the same bin | WP-036f |

## F. Information asymmetry (WP-033, 034, 036, 038)

As a player, for hostile units and goals: only the wounds suffered and coarse readouts are visible; search the page DOM for the exact threat, the maximum of wounds and the progress numbers and confirm they are absent (`document.body.innerHTML.includes(...)`), on sheets, tracker, chat cards and tooltips.

| # | Step | Expect | Run by |
| --- | --- | --- | --- |
| F1 | As a player, before and after its first turn, search the page for the turns of an enemy that has 2 each round, in the tracker and in the reduced window | Neither the number nor the words "Turns each round" | WP-036c |
| F2 | As a player, an enemy with _shielded_ at strength 4 for 2 rounds, in the tracker and in the reduced window | How long it lasts is there (an hourglass and 2 on the chip, in words in the tooltips); its strength is nowhere (Q46, Q67) | WP-036d |
| F3 | As a player, an enemy with 0, 1, 2 and then all of its 7 wounds: tracker, reduced window and the dialog of a strike; search the page for 7 and for "ferimento" | Dialog: "Nenhum ferimento", "1 ferimento", "2 ferimentos"; reduced window: "0", one and two red circles with the number beside them, those words only for who listens, no empty circle; with all of them only that it is knocked out, or no number before it is marked so. The 7 and words such as "Ferido" or "Crítico" nowhere | WP-036f |
| F4 | As a player with a character of scale 0, enemies of scale +1, −1 and 0, one of them _shielded_ and _unguarded_: open the reduced window of each, then strike at all three; also the window of an enemy with 7, 9 and 10 wounds and of a friend with some | Window: "Escala +1", "Escala −1", nothing; the wounds as red circles with the number alone beside them, ▼ and the word of the threat without little squares. Dialog: "Escala de poder: cada sucesso conta ÷2", "×2", nothing; the two conditions change none of it. No defense, total needed, maximum of wounds, threat, edge or guard as a number, nor the strength of a condition, in the page. 7 and 9: small circles in one line; 10: the number alone. Friend: circles, empty ones too, and number, no box; ▼ and the number of the threat dice in a box that ends under the diamond with the defense. A friend knocked out: the word before its circles | WP-036r |

## G. Multi-client and authority (WP-013, 014, 016)

Two GMs connected: lifecycle effects (basic actions granted, start-of-turn rolls) happen once. No GM connected: a player's action fails with a clear message and changes nothing. Player without ownership cannot act for a unit.

## H. Legacy world and release (WP-053, 052)

A **copy** of a legacy world opened by Foundry v14, then by this system: actors and items load without validation errors, scripts are converted or reported, old chat messages render. Clean install from the manifest URL into an empty user-data folder.

## I. Tokens, actors and sides (WP-025 now; then WP-014, 016, 017, 033, 034, 036, 039)

The legacy system's most recurrent bugs. Setup: two scenes; the GM views and activates the second, the fight is on the first unless a step says otherwise. Tokens on the first scene: one linked character twice (H1, H2), three unlinked copies of one adversity (A1, A2, A3), a linked and an unlinked vehicle, a linked goal twice, an unlinked goal. One more copy of the adversity on the second scene (A4). _Defect_ is the row in `work/packages/WP-025-tokens-actors-and-sides.md`.

| # | Defect | Step | Expect | Run by |
| --- | --- | --- | --- | --- |
| I1 ✔ | T1, T2 | `findUnit(uuid)` for every token above | H1 and H2 have one `id`; each copy has its own; `side` and `role` follow the token | WP-025 |
| I2 ✔ | T3 | The same while neither scene is viewed | Same answers | WP-025 |
| I3 ✔ | G1, G2 | Through the query that changes a side: the sidebar actor of the linked goal, vehicle, ally and adversity, then a copy. Again with a hook that vetoes one token, as a player who owns the actor, and from a compendium sheet | Prototype and all linked tokens change in one request; copies stay as they were. A copy changes alone; its base actor and the other copies stay. Veto: reported as failed. Player and compendium: refused, nothing changes, neither does a world actor with the same id | WP-025, once the query exists |
| I4 | T1 | A1 has the turn; act from the sheet and HUD of A2 | Refused as not its turn. From A1 it works | WP-014, 039 |
| I5 | T2, T3 | The character acts from its sidebar sheet, then from each of its tokens, on the unviewed scene | Card and result name the right token; costs are paid once, by the one actor | WP-014 |
| I6 | T4 | A1 uses a boost, A2 strikes, A1 strikes; repeat with the linked character | The boost serves its owner's next action only, and another unit's action does not clear it | WP-014, 016 |
| I7 | T5 | Strike A1 and A2 together; strike H1 and H2 together with a limit of 2 | A1 and A2 each take their own hit; the character is one target and is hit once | WP-014 |
| I8 | T6 | Change a target's threat by hand between roll and commit, and between commit and reroll | The hand-made change survives; only the action's fields change | WP-014, 019 |
| I9 | T5 | Add every token to the combat, take turns through a round. Again with one of the character's two combatants hidden, then one marked defeated | The character has one turn, also with one combatant hidden, none with one marked defeated; each copy its own; the tracker lists each being once, by token name | WP-016, 036 |
| I10 | G5 | Looming goal with two tokens, and one token whose actor was deleted, through two rounds | Each goal counts down once per round, on the scene of the fight | WP-016 |
| I11 | G6 | A goal without "goal" in its name and an adversity with it | Goals are never units and never block a round; the adversity is listed | WP-016, 036 |
| I12 | G3, G4 | Friendly and hostile units × goals of all four dispositions, by achievement and by methodical maneuver | Same direction in both, as in the package's table; a neutral or secret goal is hostile | WP-014 |
| I13 | Q34 | Turn an adversity and an ally before, during and after their own turn: by sheet, by token configuration, and by an active effect on `token.disposition` that starts and expires. Two GMs connected | They act with the new side, the friendly adversity after the human players, the hostile ally without waiting; the round neither locks nor repeats a turn | WP-016, 033, 036 |
| I14 | Q34 | Cunning and supportive on both; strike them together with units of each side | Friendly adversity as an ally, hostile ally as an adversity | WP-014 |
| I15 | Q34 | As a player, look for the defense, the maximum of wounds and the exact threat of an adversity, an ally and a vehicle, each on both sides; also of a hostile ally the player owns | While hostile, not in the DOM of sheet, tracker, card or tooltip, ownership or not; while friendly, shown | WP-014, 033, 036 |
| I16 | G1, G2 | Set one of the two tokens of a linked goal hostile in token configuration; open the sidebar sheet; choose a side | The sheet shows that the tokens disagree instead of picking one; afterwards both agree | WP-017, 034 |
| I17 | G2 | As a player, open a hostile goal from the sidebar and from the token | A percentage in both | WP-034 |
| I18 | T7 | Rename the linked character, the adversity and one copy, with two clients connected | Only their own tokens follow; no doubled or "undefined" names | WP-017 |
| I19 | — | Delete the token of A2 mid-fight | Its combatant leaves; nothing is written to the adversity in the sidebar or to A1 and A3 | WP-016 |
| I20 | — | Duplicate the first scene and fight on the copy | Nothing changes on the original's tokens, except on linked actors | WP-014, 016 |
| I21 | — | Edit the adversity in the sidebar while its copies are in play | Copies keep the fields they changed and follow the rest (Foundry's behaviour); GM actions never write there | WP-014, 016 |
| I22 | F9 of the Result | End a fight in which one being has two combatants with temporary effects | Effects and pools are cleaned once, without an error | WP-016 |
| I23 | — | Delete the adversity in the sidebar while A1 is in the fight and has the turn; reload a second client | A1 leaves the fight at once and on both clients; the round goes on | WP-016 |
| I24 | F2 of the Result | A script that adds and checks a condition on `self`, then on two tokens of one actor | `self` gets it and the check finds it; the shared actor gets it once | WP-022 |

## J. Chat cards (WP-015 now; then WP-014, 038)

The script and exact steps are in `work/packages/WP-015-chat-message-types.md`.

| # | Step | Expect | Run by |
| --- | --- | --- | --- |
| J1 ✔ | Create one card of each kind; read the log as GM and as a player; reload both | All six are drawn, the same after the reload, with empty `content` | WP-015 |
| J2 ✔ | A hit of several wounds on a secret target, read in the player's page | "Several wounds", the number nowhere in the DOM; the GM reads it | WP-015 |
| J3 ✔ | As a player: update and delete a card of the GM, post one in the GM's name, then one in their own | Update and delete refused. The two posts are stored under the player's own name, and show only the line that they were not made by a GM | WP-015 |
| J4 ✔ | Delete the item of a card; a renderer that throws; a whisper | Name and picture stay; the log goes on; the whisper does not reach the player's log | WP-015 |
| J5 ✔ | Cards in both languages, in a chat pop-out, and with a module that changes messages on `renderChatMessageHTML` | Translated; the module finds the card in place | WP-015, 038 |
| J6 | A strike with 3D dice | The dice shown are those of the card | WP-014, 044 |

## K. Using actions (WP-014 now; then WP-016, 019, 022, 037)

The script and exact steps are in `work/packages/WP-014-action-pipeline.md`.

| # | Step | Expect | Run by |
| --- | --- | --- | --- |
| K1 ✔ | Every action type and a skill check, as a player and as GM, with fixed dice | The numbers of the package's table; one update for each being and one message each; refusals write nothing | WP-014 |
| K2 ✔ | The same through the dialog, with targets marked on the canvas; then close a dialog | Choices arrive as made, targets are released; a closed dialog spends nothing. No defense, difficulty or total needed in the dialog | WP-014, 037 |
| K3 ✔ | A maneuver with the basic card and with another; the basic card dragged from the compendium by a GM and by a player | Styles only with the marked card; note whether the player's copy keeps the mark | WP-014, 017 |
| K4 ✔ | A roll that waits: buttons for its owner and the GM only; reroll, commit; each asked twice, also after the GM's page reloaded | One reroll spent for each roll, one commit applied; the wound takes all momentum | WP-014 |
| K5 ✔ | As a player, through the console: act, reroll and commit for a unit not theirs, and commit a message of their own | Refused, nothing written | WP-014 |
| K6 ✔ | Let a roll wait and complete its goal, delete its unlinked target, delete the linked token that rolled | Told in a notice, and the rest is applied. The linked character still gets its gain, and its player still has the buttons | WP-014 |
| K7 | 3D dice module on: who is shown as the roller, are the dice those of the card | Open: cards have no `rolls`, so nothing is animated until WP-044 | WP-044 |
| K8 ✔ | As a player, aim from the console at a unit on a scene that is not active: without permission; while viewing it; with a token of their own there; with permission | Refused with nothing written; refused; allowed while viewed; allowed | WP-014 |
| K9 ✔ | Each visibility of the chat, as a player and as GM; a blind and a private strike that wait | Shown to whom it should be; reroll and commit keep it; only the GM decides a blind one | WP-014 |
| K10 ✔ | Which page loads `gm.mjs`; take the file away, reload the GM, act; put it back, act | Only the GM's page; refused with a text and nothing spent; then it works without a reload | WP-014 |
| K11 ✔ | A luck roll as a player and as GM, with rerolls left and out of turn, with faces 3 and 4; for a unit not theirs | 3 is "Negative", 4 "Positive"; one message and nothing else written, no buttons; refused | WP-014 |
| K12 ✔ | A strike at two targets, the damage type changed for one of them; again in the dialog | The card names the chosen type at that target only | WP-014, 037 |
| K13 ✔ | The supportive style of a character at itself, by either of its tokens; at a friendly unit | Refused with a text, nothing spent; allowed | WP-014 |
| K14 ✔ | A hidden adversity strikes the hero, and as GM is struck; reveal it | Player: "Unknown" as header and target; GM: the name. The name is nowhere in the message | WP-014 |
| K15 ✔ | The options dialog with 1, 2 and 5 targets, on a page 934 px high and a low one; make the page lower while it is open | Opens at the top; only the fields scroll, by wheel too; _Use_ always in sight | WP-014, 037 |
| K16 ✔ | Too many dice in the dialog, corrected, then used; Escape after a refusal | It stays open with the reason and every choice kept; then the card as chosen; Escape spends nothing | WP-014, 037 |
| K17 ✔ | K6 again, and a maneuver whose character is deleted while it waits | The card says for everybody who took nothing and why, also after a reload; the other targets as before | WP-014 |

## L. New actors, copies and names (WP-017 now)

The script, the exact steps and the expected output are in `work/packages/WP-017-actor-token-lifecycle.md`.

| # | Step | Expect | From |
| --- | --- | --- | --- |
| L1 | GM creates an actor of every type | Token settings and basic cards by the package's table | WP-017 |
| L2 | Duplicate a character, export it to a compendium, import it; create an ally in the compendium | 7 cards each; none inside the compendium, 7 after the import | WP-017 |
| L3 | The same with a second GM, and a GM with two windows | 7 cards, not 14 | WP-017 |
| L4 | A player creates an actor while no GM is connected, then a GM joins; the player drags the basic maneuver in | The cards come with the GM; the maneuver gets its mark | WP-017 |
| L5 | Delete all cards of an actor, reload | It stays without | WP-017 |
| L6 | Rename actors and unlinked copies, on several scenes and in a fight | What is linked takes the new name whole, on every page: tokens, their combatants, the prototype. Unlinked ones follow too, except those with a name of their own | WP-017 |
| L7 | `restoreBasics` as GM and as a player, on a locked and an open sheet, and twice with the same ids | Done; refused while locked; the repeat reads that the actions have changed | WP-017, 032 |
| L8 | A player changes numbers on a sheet released to them, several clicks at once; uses a card; a GM changes a number | Every GM sees one notice with the player, the unit, and the last value of each number; nothing for the card and the GM; nothing in the chat or for players | WP-017, 032 |

## M. Hotbar (WP-039 now)

As GM and as a player, in both languages. What to measure is in `work/packages/WP-039-hotbar-actions.md`.

| # | Step | Expect | From |
| --- | --- | --- | --- |
| M1 | Drag a card and a trait from a locked and from an open sheet onto slots; click them, press the number keys, the same on page 2 of the bar | Picture and name of the card; the same dialog, checks and refusals as on the sheet; no message with the command in the chat | WP-039 |
| M2 | Drop the same card twice; on a locked bar; a resistance; an item of the sidebar, of a compendium | One macro in two slots; Foundry's own refusal; "nothing to use"; Foundry's macro that opens the sheet | WP-039 |
| M3 | Rename the card and use the shortcut; drop it again; delete the card and click; take the actor away from the player and click | Works, with the old name; the new name; two different texts that say why | WP-039 |
| M4 | Take the permission for script macros away from players, then M1 as a player | The same as before | WP-039 |
| M5 | A character, an adversity and a vehicle take, end and cancel turns, with the pages of its owner, another player and the GM open; the owner logs out during the turn | The row on the owner's page only, or the GM's when no owner is connected; gone at once | WP-039 |
| M6 | Reload during and after a turn; cut the connection, let the turn end, reconnect | The row as the turn is now | WP-039 |
| M7 | The row at each width class of the bar, with the sidebar open and closed, at interface scale 0.8 and 1.5, in both themes | Slots exactly above slots; fades and moves with the bar | WP-039 |
| M8 | Spend charge below the cost of a basic card; hover and click it | Grey, the reason on hover and on the click | WP-039 |
| M9 | Tab into the row, use a card, close its dialog | Ring, name and text; focus comes back; after a click with the mouse the number keys still work | WP-039 |
| M10 | Change pages of the bar and drop a macro while the row is there; change other actors | The row stays; it is not drawn again | WP-039 |

## N. Scripts and boosts (WP-022, WP-019; then WP-027)

The script, the exact steps and the expected output are in `work/packages/WP-022-scripts-in-the-pipeline.md`.

| # | Step | Expect | From |
| --- | --- | --- | --- |
| N1 | `wp022.run()` and `wp022.raise()` as GM, with fixed dice | The package's table, line by line; every page shows the same cards | WP-022 |
| N2 | As a player, through the interface: use "before", close the dialog, press the button of the card, choose, use | A card that waits and says so; the charge taken once; one roll with two more dice | WP-022 |
| N3 | As N2, but reload the player's page before choosing; then reload the GM's page before choosing | The card still waits, its button works, nothing is taken twice | WP-022 |
| N4 | As N2 with two pages of the GM and two of the player; press the button on both of the player's | One roll. The second page is told nothing wrong and shows the same dice | WP-022 |
| N5 | Cut the player's connection while the first request is on its way (offline in the browser), reconnect | Either nothing happened, or the card waits in the chat; never a charge without a card | WP-022 |
| N6 | `wp022.rights()` as a player, on their own unit | No script by any way, and none of the GM's erased, also after a reload; the player reads why where Foundry refuses. Do it last: a hole leaves cards without a script | WP-022 |
| N7 | As a player: use "broken", "all", and "before" with the chat set to blind | The GM reads the reason and the player only that it has a mistake; no page of a player names the hidden unit; the player may choose for the blind card but not see it | WP-022 |
| N8 | Which page loads `scripted-action.mjs`, `waiting-cards.mjs`, `gm-fights.mjs`, `gm-actors.mjs`, `windows/playing.mjs`; take the first away, reload the GM, use a card with a script and one without | The first four on the GM's page only, the first one with the first script, the second with the first choice, reroll or commit; refused with nothing spent; the other card works | WP-022 |
| N9 | The cards in both languages, at the width of the sidebar: one that waits for a choice, one with ten notes, one with 40 dice of a script | Readable, nothing cut; the notes show `<b>` as text | WP-022, 038 |
| N10 | `wp019.run()` as GM, with fixed dice. The script and the output are in `work/packages/WP-019-boosts.md` | Lines 1 to 6 as in the package; line 7, a second strike in the turn, is refused (Q65), and what follows is no longer comparable: N19 and N24 instead; every page shows the same cards | WP-019, 029 |
| N11 | As a player, through the interface: arm Power Strike, try a maneuver, reload, strike two targets | The refusal names the boost; after the reload it is still armed; one roll with two more dice against each target; the boost's card no longer waits | WP-019 |
| N12 | As a player: arm Power Strike and press "Take the boost back" on its card, on two pages at once. Look for the button as another player | The charge is back once; the other player has no button | WP-019 |
| N13 | Arm Power Strike, then cancel the turn as GM. Arm it again, strike, then cancel | Both times everything is back: the charge, the dice of the strike, the wounds (changed by Q55) | WP-019 |
| N14 | `wp019.rights()` as a player with a boost armed | A refusal, or nothing changed, in every line | WP-019 |
| N15 | The attack of WP-022b: `wp022b.attack()` as the player who owns an unlinked token, then use the card, arm a forged boost, let a forged card fire, ask for the basic actions. The script is in `work/packages/WP-022b-gm-only-fields-on-tokens.md` | Each is refused or does not fire, no number changes; the GM gets one question, naming token, card and what differs | WP-022b |
| N16 | In that question: "Depois", use again, "Está certo, manter", use; forge again, use, "Como no ator", use | Asked again; works; refused; works as on the actor. The link opens the card. Nothing in the console | WP-022b |
| N17 | As GM: change the script on one token, use it; F5, use it; copy and paste that token, use the copy; change the card of the actor, use an older copy | No question at any point | WP-022b |
| N18 | As GM: drag a forged card from its token to another actor | Nothing is created, a warning and the question | WP-022b |
| N18b | As GM, three tokens of one adversity: one placed linked and then unlinked, one on a duplicated scene, one on a scene imported from a compendium. For each: `token.actor.update({"system.strikeDice": 0})`, then `({"system.guardDice": 0})`, F5. Then a fight: start it, strike an unlinked enemy, F5 | Both numbers are 0 after the reload; the fight's numbers are those from before it. `token._source.delta` is an object before the first change. A second F5 sends no update of tokens. Nothing in the console | WP-022c |
| N22 | As a player, with cards only: strike, look at the dice, cancel, take the turn, strike another target with more dice | The wounds are gone and the card says "Cancelled"; the same faces first | WP-029 |
| N23 | With a boost armed: a reaction it is not for, then the strike | The reaction works, the boost stays armed and goes with the strike | WP-029 |
| N24 | Arm a boost, then end the turn as its player; again with "next round" as GM, and by hiding the unit | Each time its card says "Cancelled", and charge and use are back, once | WP-029 |
| N25 | As a player and as GM: a strike, then a power, a boost for strikes, an extra and a reaction, from the sheet and the row of basic cards | The power and the boost are refused with the reason, and shown so before the click; extra and reaction work. After cancelling all can be used again | WP-029 |
| N26 | `wp027.run()` as GM. The script and the output are in `work/packages/WP-027-triggers-durations-choices-turns.md` | The package's table, line by line; every page shows the same dice, conditions and order | WP-027 |
| N27 | After step 3 of N26 by hand (`setup`, then Flash on A1): reload the GM's page, then let another GM take over; go on to the end of A1's turn and of two rounds | _Dazed_ is gone after A1's turn, _hexed_ after the second round, each once; no error | WP-027 |
| N28 | As a player, by the interface: use a card that asks for a branch and for a number; close the dialog at the second question; use it again and answer | Nothing is spent by closing; then one card in the chat that names the branch | WP-027 |
| N29 | As a player with a reroll left, use a strike whose script asks after the roll; reroll, then commit and answer. Again without rerolls; reload before answering | The question comes with the commit only; the dice that fell stay; the reload loses nothing | WP-027 |
| N30 | Two units with a reaction "is wounded" that wounds who did it, one wound each, many wounds left; strike one | At most 20 cards of the chain in the chat, in order; the GM reads that it was cut | WP-027 |
| N31 | A hidden adversity with a card that fires at the end of the round; look on a player's page | No card and no name there; the GM has it | WP-027 |
| N32 | GM: `system.turns` of an adversity at 2; play two rounds in the tracker. Then a card that takes the next turn of everybody | Two turns in each round, the second offered while it is left; the round ends by itself, nothing is stuck | WP-027 |
| N33 | As a player: `actor.update({ "system.turns": 5 })` in the console on their own unit | Refused by Foundry, nothing changed | WP-027 |
| N34 | As the player who owns an unlinked token in a fight: `wp027b.delta()`. Then play a round, look at both trackers, and F5 on both pages. The script is in `work/packages/WP-027b-forged-turns.md` | It answers 5: the server stores it. The token has one turn in each round, in the same order on both pages, and nothing is refused. The GM gets one question, which names the turns; after "Depois" none again until the player writes another number | WP-027b |
| N35 | In that question "Está certo, manter"; play a round. Forge 4, then "Como no ator" | Five turns; then one, asked once, and `token.actor._source.system.turns` is that of the actor | WP-027b |
| N36 | As GM: `system.turns` of one unlinked token to 2, F5 on both pages, copy and paste the token into the fight; then drag a forged token's actor out to the sidebar, if Foundry offers it | Two turns each, no question; nothing is created from a forged one, a warning and the question | WP-027b |
| N37 | As a player with a linked actor: `wp027b.effects()`, start a fight, play a round. Then ask for the basic actions with the sheet locked | It answers 1 and 1 for each key, on the GM's page too, and what the server said of each effect. One turn. The basic actions are refused. A normal effect on `system.defense` still works | WP-027b |
| N38 | A strike with a reroll left; as GM take the striker out of the fight, then end the fight | The dialog counts one card that waits; the card says "Cancelled", accepting it is refused, the target has no wound | WP-027b |
| N39 | As GM: select six linked tokens of one adversity and unlink them at once, network tab open. F5, then N18b for two of them | One update of six tokens after that of the link, not six; both numbers stay | WP-027b |
| N40 | As a player, strike a target that has a card firing on "struck"; then write something in the chat. Look at both pages, then F5 on both and look again. If it can be had: the GM's computer with its clock some minutes off, once ahead and once behind | Strike, then the card that fired, then the text, at the end of the chat, dated now, before and after F5 | WP-027b |
| N41 | GM and a player with a unit of theirs. Three turns by hand: strikes, one of them left waiting, a condition given, a goal advanced; change the wounds of a unit by hand. Back three times, forward three times; look at the chat and the tracker on both pages at each step | Each step is as it was then, on both pages: pools, wounds, conditions, goal, whose side chooses. Cards of an undone turn say "Cancelled" and are as before with forward. The change by hand goes and comes with its turn. No question, no message, no error in the console | WP-029e |
| N42 | Back over one turn, then use a card in a new turn; and once more, taking a turn only. Then the next round | Forward is gone at once on every page. In the new round neither back nor forward until a turn is taken | WP-029e |
| N43 | As the player: strike, "Cancelar turno", redo it; cancel again and use the same strike in the turn. Then the GM goes back over the turn and the player strikes again. Another player looks on | Redone, the card and its dice are there as before. After cancelling the same strike has the same dice, after the GM went back new ones. The other player may do none of it: `await game.combat.goForward()` is refused, `goBack()` too, for the first player as well | WP-029e |
| N44 | Two GM pages: back on the first, and at once on the second. F5 on both, then forward | One turn, not two: the second is told that the fight has moved on. After F5 forward still works | WP-029e |
| N45 | Hide a unit that has acted, take another out of the fight, delete the token of a third; back to the start of the round | Every step works, with what is still there | WP-029e |
| N46 | Start a fight and play two turns before the update, update, load the world; take another turn | The fight loads and goes on. Nothing to go back to at first, then the new turn | WP-029e |
| N47 | One fight with a linked and two unlinked tokens of the same enemy, a player's page beside it. A card gives the linked one a condition; "Cancelar turno", redo, back, forward. Then a card that ends the condition for all three; once more with a condition for one round, and the next round; then end the fight with a condition on them | Every step works at once on both pages, all three have the condition or none; no error in the GM's console | WP-029e |

## O. Sheets of the other actors (WP-033 and WP-034 now)

One adversity, ally, vehicle and goal on each side, one with two linked tokens on different sides, one unlinked copy of each. As GM, as an owner, an observer and with "limited", in Portuguese. E1 to E10 hold for these sheets too.

| # | Step | Expect | From |
| --- | --- | --- | --- |
| O1 | Open every actor from the sidebar and from its token, with each right and on each side | The full window: GM; for characters observers; for the others their owner while friendly. Everybody else the reduced one. Nothing without "limited" | WP-033 |
| O2 | As a player, search the page of a hostile and of an undecided unit and goal for its numbers, tooltips and `aria-label` included | None; of a goal the percentage. The title is the name of the token | WP-033, 034 |
| O3 | With a player's full window open, the GM changes the side, then back, then takes the ownership away, then every right | The window turns into the reduced one and back in the same place; the last time it closes. No old number stays | WP-033 |
| O4 | The GM changes the side by the header: a linked actor with tokens on two scenes, a copy, one held by an active effect | All its tokens; the copy alone; a text says that not all have changed | WP-033 |
| O5 | Popped out: O3 and O4 again | The same, without errors. Where the new window opens is to be noted | WP-033 |
| O6 | Drop a trait and a resistance on a vehicle | A text; the resistance is there | WP-033 |
| O7 | "Restore basic actions" on an adversity and on a vehicle | The cards of its kind | WP-033 |
| O8 | A goal: every −/+, both ticks of "more than once", side, completed, reopen, name and picture | Each at once on the player's page; one part drawn again; Space on the tick works (`Enter` does nothing on a tick, as in every browser) | WP-034 |
| O9 | A round ends with a goal at 2 rounds, and at 1; an achievement completes one, and a repeatable one | "1 round left", then none; "Completed", and no more a target; the count rises | WP-034 |
| O10 | 720 × 560, 1024 × 736 and 1560 wide; the small windows at 320 and 420; words of 48 letters in name, race, background, personality, counter | No text leaves its box, nothing scrolls sideways | WP-033, 034 |
| O11 | Take `templates/sheets/brief-line.hbs` away and open a reduced window for the first time; put it back and click again | The text that it could not be loaded; then it opens | WP-033 |

## P. Dialogs and chat cards (WP-037 and WP-038 now)

A fight with two characters of a player, an ally, five hostile adversities with different defenses and one of higher power scale, a goal on each side. As GM and as the player, in Portuguese, console open.

| # | Step | Expect | From |
| --- | --- | --- | --- |
| P1 | As the player use a strike at one, three and five enemies | One dialog. + of strike and focus dice stops for all targets at once when they are used up. With five only the middle scrolls, the buttons stay | WP-037 |
| P2 | In that dialog search the page for the enemies' defense, threat, wounds and scale, then the same as GM | Player: the number of wounds suffered and a word for the threat, no total, no maximum; of the scale only "Escala de poder: cada sucesso conta …" where it differs. GM: numbers and "Acerta com …", with the scale where it differs | WP-037 |
| P3 | The same at a friendly target, at the goal of the group and at the enemies' goal | Friendly: numbers and total; the group's goal "7 / 12" and "Conclui com …"; the enemies': whose it is and that it is hampered, no number | WP-037 |
| P4 | Open a strike, choose all dice, let the GM take one from the sheet, press the gold button; correct it and press again | The reason above the buttons, all choices kept, the focus stays; then it rolls | WP-037 |
| P5 | Use the basic maneuver without a target, with an enemy, an ally, a goal; then a maneuver of a card and one of a vehicle | Styles that need another target are off and say whom to mark; the others roll without a dialog | WP-037 |
| P6 | A trait with and without help, "Rolagem genérica", all four difficulties | "Rolar 3 dados" turns into "Rolar 4 dados" | WP-037 |
| P7 | P1, P5 and P6 without the mouse: Tab, arrows, Space, Enter, Escape | Always a visible ring; Space does not pause the game; Escape closes only the dialog, and the focus is back on the card of the sheet | WP-037 |
| P8 | Delete a card, a trait and a resistance; once with Cancel, once with Escape | The question names it and whose it is, _Cancelar_ has the focus; it goes only with the red button | WP-037 |
| P9 | P1 and P8 from a sheet that is popped out; "Escolher dados e rolar" from a popped-out chat | The dialog opens in that browser window, with its look | WP-037 |
| P10 | Browser window 1024 × 600, and one 420 wide | Dialog within the page, at most 80% high, one column in the narrow one | WP-037 |
| P11 | One of each card: trait with each of four results, luck, maneuver, strike with resistance, guard, weakened and a higher scale, achievement on both goals, power with two fields of text, conditions at the start of a turn | As the mockup: head and card one frame, dice with signs, reasons in words, the result in words. No parchment, no jump when the page loads | WP-038 |
| P12 | The strike at five targets | Three sections open, two show name and result; a click, Enter or Space opens them, and they stay open when the card is rolled again | WP-038 |
| P13 | As the player search the page of a hit with several wounds, `aria-label` and tooltips included | "vários ferimentos", no number of wounds, no defense | WP-038 |
| P14 | A strike with rerolls left: "Rolar de novo", then "Aceitar"; look at it as somebody else | Gold frame while it waits; the number of rerolls falls; others see the text without buttons | WP-038 |
| P15 | Collapse the sidebar; use a card with a reroll left, and a card that opens before the roll; wait 30 seconds; then accept. Hover and leave, change the card on another page | The card stays until it is accepted, then goes after 5 seconds; the X closes it at any time; cards without a button go after 5 seconds. Look whether it fades to half before (`--ui-fade-opacity`). As GM: every waiting card of the players stays too; say whether that is in the way | WP-038 (D4) |
| P16 | A card with a script before the roll, on the pages of GM and player, sound on | No dice sound when it opens, one on every page that sees it when it is rolled | WP-038 |
| P17 | Reload with 100 messages in the log; look which files load, and how often a card is drawn when one message changes | `windows/chat-card.mjs` and `.css` once; one card is drawn | WP-038 |
| P18 | Old messages of WP-014 to 022; one whose card and unit are deleted; a whisper, a blind roll, a message of a player with text only | All draw. "Para: …" stands in the head. The message with text is Foundry's own look | WP-038 |
| P19 | Names of 48 letters for card, unit and targets, at 300 px of the sidebar and in a popped-out message | Nothing leaves its box, nothing scrolls sideways | WP-038 |
| P20 | `game["animaprime-reboot"].gallery()` | The chat samples as before, with a closed section, reasons in words and a red button | WP-031, 037 |
| P21 | A strike with a script that adds dice for one of two targets, then one after arming a boost that adds dice; a maneuver with a boost | The last line of the dialog names them ("2 dados de efeitos", with "contra …" where the targets differ). As many dice are rolled as it tells, with the threat of the target | WP-037, 019 |
| P22 | A reaction whose `system.fires` is "allyWounded"; look at it on the sheet and as a basic action in the row of the hotbar; then have an ally wounded | It looks like a card that cannot be used, with "dispara sozinha…" as the reason and what sets it off among its lines. Its card in the chat says "Disparou sozinha: um aliado foi ferido" | WP-038, 027 |
| P23 | GM: a card with a script before the roll is opened; delete its item; "Encerrar sem rolar" on the card. Again, deleting the token and its actor | The button is there for the GM only, and only then; the card reads as cancelled, nothing comes back | WP-022 |
| P24 | GM: the sheet of an adversity, pencil, choose "Chefe", close the pencil; open one of its cards, tab "Custo". Then the owner of a friendly adversity with the padlock open | "Chefe" stands beside the name, and the cost has its discount; the owner sees neither word nor choice, and can still change the name | WP-035 |
| P25 | As the player with the chat at the bottom: a strike with a boost armed, choose and roll. The same after scrolling up by more than a line, and with the chat popped out | "Rolar de novo" and "Aceitar" are in sight without scrolling. Who has scrolled up is not moved | WP-038 |
| P26 | "Defensive Maneuvers" of a vehicle, from the sheet, the row of the hotbar and a shortcut; once with Cancel | With strike dice: one dialog, "Escolha um número de 0 a 2" (0 a 1 with a single die) with a tile for each. Cancel costs nothing and there is no card; else one card, and the dice go. Without strike dice there is nothing to choose: only "Sem custo / Usar" | WP-027, 038b |
| P27 | A strike with `choose` after the roll, for a unit without rerolls, then for one with a reroll left; close the dialog once | Without rerolls it asks by itself after the roll; closed, the card waits with the same dice and "Aceitar" asks again. With one left it asks at "Aceitar", or by itself after the last reroll | WP-027 |
| P28 | P26 with a boost armed that goes with powers; as a hexed unit a power that costs charge and asks at once; a power whose script does something before it asks | The confirmation comes first in all three, then the question | WP-038b |
| P29 | A power with `choose` of one option, then of up to two; mouse, then only arrows, Space and Enter | A hollow diamond before each option, filled once chosen; the focus is on the first one when the dialog opens. "Usar ação" of the maneuver looks as before | WP-038b |
| P30 | GM and player side by side, a card that waits for its choice in both logs: delete its item. Again deleting the token and its actor, and the scene; once with the choice dialog of that card open. Then delete an item of somebody else | At once, without a reload: "Encerrar sem rolar" for the GM, for the player no button, for both "Não dá mais para escolher os dados…". The other card is not drawn again. In the open dialog, "Rolar" and closing each give one notice, for the player too, that the card or the unit no longer exists: never that it waits in the chat, that one may not act for it, or anything about rolling again | WP-038b, 038c, 038d, 022 |
| P31 | The GM's page held up (a build beside it, or `performance.now()` in a loop of 6 s) while a player uses, rolls again and accepts | No "not loaded" for parts that were loaded before | WP-038b |
| P32 | A strike at five targets with names of 12 to 40 letters, at 300 px | The arrow stands at the right, half way up, never on a line of its own | WP-038b |
| P33 | The strike at five targets with all sections open: popped out, and beside the closed sidebar; page 700 px high | Head and buttons stay in sight, the middle scrolls with the wheel. Then one to three lines of text from somebody else, with the sidebar closed: head and × stay at the top of the page, the buttons above the new lines; the × closes the card, and scrolling on brings its title back | WP-038b, 038c |
| P34 | Closed sidebar: one card that waits for you, one of somebody else, text; wait; point at them and leave; write in the chat field | The one that waits stays fully legible, the others fade as before and come back with the mouse. Without one that waits all is Foundry's | WP-038b (D4) |
| P35 | A sheet popped out; close that browser window and within a second open a window never opened since the reload (item sheet, script editor). Again, closing it while the styles load (network "Slow 3G") | It opens at once, without "could not be loaded" | WP-038c |
| P36 | P26 and P29, the card used with the mouse, then with a number key of the hotbar or Enter. Press "Escolher" with nothing chosen | By mouse no option has a frame; by a key the first has the golden one of the focus. Numbers have a hollow diamond like the options, filled only on what is chosen. "Para continuar, escolha como está pedido acima." | WP-038d |

## Q. Script editor (WP-042 now)

In the tab "Automação" of a card's window. GM and player in two browsers, Portuguese. The words to look for are in `work/packages/WP-042-script-editor.md`.

| # | Step | Expect | From |
| --- | --- | --- | --- |
| Q1 | Open a boost without a script, then the tab | The window grows to 1120 × 800 or to the page; three columns; the file `script-editor` is loaded only now | WP-042 |
| Q2 | Build _Power Strike_ by the package's walk, "Salvar carta", reload, open again; play the card | The same script; two bonus dice for each target | WP-042 |
| Q3 | Q2 with the keyboard only | The focus is always visible and never lost; Enter in a field of the script does not save the card | WP-042 |
| Q4 | Drag blocks from the left, by their handle, into a loop and out, with Ctrl, and to where they do not fit; also in Firefox | A line shows the place; Ctrl copies; elsewhere no line | WP-042 |
| Q5 | Change script and cost, change tabs, let somebody rename the card meanwhile, then save | Nothing is lost by the tab or the drawing; one Save stores both | WP-042 |
| Q6 | Change the script here and on another GM's page; change the cost here; save | The question stands above the script and at the foot; the cost is stored, the script is not, and the window stays open at the question. Either answer can be undone | WP-042 |
| Q7 | Take away a needed value, "Ir ao próximo problema", save, play the card | Marked at its control; stored with a warning; the card refuses, nothing is spent | WP-042, 022 |
| Q8 | Close with changes; then "Cancelar" | The first asks, the second does not | WP-042 |
| Q9 | "Exemplos": patterns and shipped cards; add one | Told in words; it goes behind what is there | WP-042 |
| Q10 | A card in a locked compendium | Tabs, search and the handles of blocks work; nothing can be changed | WP-042 |
| Q11 | A script of 65 blocks: type numbers, add blocks | A number does not lag; note how long adding takes | WP-042 |
| Q12 | Window at 860 and 1120 px, popped out, both themes | Nothing cut off, no text over another; dragging works popped out | WP-042 |
| Q13 | A player opens a card of their own | No tab, no file `script-editor` | WP-042 |
| Q14 | A reaction of a unit in a fight: "O que dispara esta carta" to "A unidade é atacada", add the example "Espinhos", save; strike the unit | The blocks offer "causador" at once; one update; the card fires, the attacker has 1 threat more; by hand it is refused | WP-042, 027 |
| Q15 | Then set it to "A rodada termina" without touching the blocks; and give a condition "Termina sozinha depois de", 1 turn of its own | "causador" is marked with the reason, saving warns; the condition is gone after the next turn of its bearer | WP-042, 027 |
| Q16 | A power with the example "Escolher entre dois efeitos": name a third option, put a block in it, save, use the card | Each option stands with its name and its blocks; the question shows the three names, and only the chosen one is done | WP-042, 027, 037 |
| Q17 | Put "Rolar dados" before the choice; then move the choice up. Then set the card off by "A unidade é atacada" | Marked with the reason, and fine again; with the event, the choice is marked and not offered at the left | WP-042, 027 |
| Q18 | In both themes of Foundry: ticks in a card's window, the foot in the window of a trait, "Pode ser concluído mais de uma vez" on a goal's sheet | An empty tick is a white box; "Cancelar" and "Salvar" stand on one line at the right; the diamond is hollow, and filled when ticked | WP-042 |
| Q19 | A power with "Dar ou tirar turnos e ações": you, 1 "a mais nesta rodada"; watch the tab "Custo"; then "a perder" for the target, then "ação a mais no turno em andamento". Save and use each in a fight | The cost follows each change before saving (3 for the first and the last on a power); the sentence at the right says the same; the turns change as told | WP-042d, 027 |
| Q20 | "Escolher um número", "no máximo" the defense of the target; then "Ir ao próximo aviso"; save; the same with a screen reader | "Aviso:" with the reason, a broken line, no red; the button goes to that control, whose reason is spoken; it is saved without a question and the card can be used | WP-042d |
| Q21 | Two options without a name, then "Ir ao próximo problema" several times, by mouse and by keyboard | From one name to the other and round again, with the reason spoken | WP-042d |
| Q22 | Type in the name of a card, click an empty spot of the window, Esc, "Continuar editando". Again with the tab "Automação" open | Only the question, no main menu; the window stays with what was typed. With the cursor in a field Esc does nothing: that is Foundry's | WP-042d |
| Q23 | Tab "Custo": type a number and click a tick at once; type and click a link, a list and "Somar algo à mão" at once. Tab "Automação": type a wrong number and click "Desfazer" at once; name an option and click "+ Outra opção" at once | Every first click counts | WP-042d |
| Q24 | "Usar custo" with the keyboard, then Tab. Then pop the window out, type something and close it with its ×, "Continuar editando" | The focus is on the tab "Custo"; the question stands in the popped-out window | WP-042d |
| Q25 | A power with "Alterar uma condição", "Marcado", "Termina sozinha depois de" 1 turn; change the condition to "Em Chamas", then back; save it with "Em Chamas" | With "Em Chamas" no time is offered and "(sem prazo: termina na rolagem do começo do turno)" stands there; the sentence at the right has no time, nothing is marked as wrong; back at "Marcado" the 1 turn is there again | WP-027c |
| Q26 | Use that card in a fight; end the target's turn and the round. Then a wound, and a card that takes "Em Chamas" away | No time beside the condition on any screen; it stays through turns and rounds until its roll, the wound or the card ends it | WP-027c |
| Q27 | Tab "Automação" with a few numbers: point at the calculator beside one, click it, choose "Cálculo"; the same with the keyboard; then the card in a locked compendium | A tooltip says "de onde vem o número"; the list opens with readable words; "2" becomes "2 + 1"; the focus ring is seen; in the compendium there is no calculator | WP-042e |
| Q28 | Save a card with a wrong number inside "Para cada alvo" in "Antes da rolagem" and use it, also as a player | The GM's notice ends in "(Em: Antes da rolagem, bloco 1: Para cada alvo, bloco 1: Alterar esta rolagem)"; the player learns no more than that the script has a mistake | WP-042e |
| Q29 | A message in "Exigir" of one line, then of three; the buttons under the description of a block, in a wide and in a narrow window | The box grows with the text, without quotes around it; "+ Força" has air before it; the buttons stand two by two | WP-042e |
| Q30 | Two options without a name in "Escolher", then in a choice within the second option; "Ir ao próximo problema" | Each line begins with "Opção 1:" or "Opção 2:" and leads to that option. The way goes down the page as it is read: both outer names, then the two within the second option | WP-036f, 038c |
| Q31 | Close a card with changes | "Descartar" has a bin, "Continuar editando" a pencil | WP-036f |
