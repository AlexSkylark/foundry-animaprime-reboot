---
name: big-foundry-round
description: Method and traps of the long round over C, N, L, O, WP-035 and WP-036 in Foundry 14.371 (build 83294b0); read before planning the next one
metadata:
  type: reference
---

What found defects on 2026-12-22, and what faked results. Basics are in [[driving-foundry-v14]].

**Before every build and before opening any Foundry page: is a world running, and is somebody in it?**

- On 2026-12-23 the owner's session was most likely running when `npm run build` replaced `dist/`, and opening `/join` in the same Chrome logged the Gamemaster out: the session cookie is shared by all tabs, and `/join` ends the session.
- Look without a page: the last lines of `%LOCALAPPDATA%/FoundryVTT/Logs/debug.<date>.log`. "Launching World" without a later "World shutdown request" means it runs; "authentication successful" without a later "Logged user ... out" means somebody is in it. "The compendium databases are locked" in the build's output says the same, but too late.
- Somebody in it who is not one of my own pages: no build, no page, tell the coordinator and wait for the answer. "You hold Foundry" in a task may be out of date.

**What found them**

- **Reload and ask the server.** Pages show right numbers that were never stored (first write to a token whose `delta` is null). Ask with `SocketInterface.dispatch('modifyDocument', {type: 'Scene', action: 'get', operation: {query: {_id}}})` or reload.
- **Write past the UI as the player**, embedded documents included: `tokenDoc.actor.update({items: [...]})` is an ActorDelta update and skips `gmOnlyFields`.
- **Real mouse and keyboard on forms:** type in a field, then click the next control at once. A redraw on `change` between mouse down and up swallows the click; `element.click()` never shows it. Log mousedown, change, mouseup, click.
- **Escape has two traps:** Foundry ignores it while a field or a form's button has the focus, and when a window refuses to close it opens its main menu (with "Return to Setup") over the page.
- **Focus after a button that disappears** falls to `body`; then Space pauses the game.
- A sampler on the player's page (text and redrawn parts every 250 ms, with time) while the GM works shows flicker, leaks and needless redraws, and saves tab switches.
- A matrix scene, five types × rights × sides, covers who sees which sheet in one call.

**What fakes a result**

- The first call after switching tabs is refused; prime the tab with a trivial call, send the real one in the next message.
- Hidden tabs slow `setTimeout`: wait with a Worker's timer. A popped-out window made by automation is `hidden`, so `requestAnimationFrame` never runs and nothing is redrawn: not a defect.
- Popping out needs a real click; from a script the browser blocks it.
- Measure a focus ring inside the `focusin` handler, not later.
- After a second window of one GM closes, the first request waits 10 s and asks "no answer". By design.
- Importing an actor from a compendium replaces the world's actor with the same id. Foundry's behaviour.
- Tokens outside the fight keep their threat, so strikes at them roll more dice.
- The round ends by itself after the last turn; "nobody can act" shows only when the last unit falls or is hidden while its side chooses (Q27).

**Second round (build d55db73, the same day)**

- A new field that only a GM may write is safe only if every place that _reads_ it asks for trust: forge it on an unlinked token and play, do not stop at the refusal of the actor write.
- `game.time.serverTime` counts from the launch of the world. Look at the age shown on messages the GM's client writes, not only at their content.
- `commitCard` takes the message's **uuid** and `rerolls` as a number; `restoreBasics` first answers what would change and is asked again with `replace`.
- "Repeat the identical call" after a tab switch: repeat it alone, in the next message.
- Builds of other agents load the processor: the GM page then stalls 1 to 5 s and fakes "no answer" and "not loaded". Repeat before reporting.
- A form control takes a scripted value only with `input` _and_ `change`. The browser tool's drag usually never drops: run a control with two plain boxes, then use synthetic `DragEvent`s and say so.
- `window.resizeTo` does nothing on a popped-out window here; rules under `@media (width < 440px)` stay unverified.
- To see one page of dialogs in a popped-out window, read `element.ownerDocument`; it cannot be photographed.

**Third round (build 61d4d7f)**

- Press every control in every state it is drawn in, the locked sheet included: "+" for conditions was shown there and did nothing, although the list itself worked.
- `await window.close()` on a card with unsaved text waits for the question and freezes the tab for 45 s: do not await it.
- To see a file fail to load, rename it in `dist/`, reload, rename it back; compare `dist/` with checksums taken before.
- `main` moves on while `dist/` stays: read line numbers with `git show <build>:<file>`, and look at what was merged since before reporting.

**Fourth round (builds 7bec743 and 01003bd)**

- Foundry's `button > * { pointer-events: none }`: whatever hangs on a pointer event of something inside a button never runs. A test that calls the handler, or a headless page without `foundry2.css`, passes. Point with the real mouse.
- Styles of a window are loaded into all open browser windows. Open one that was never opened within a second of closing a popped-out one: this race showed only by accident, so test the first opening after each such change.
- In a popped-out chat every update of a message scrolls Foundry's own log to the top, plain text too. Not ours; compare with a text message before reporting scrolling.
- When a check fails for the GM or for a player only, read the function for the branch of the other: P30 passed for the GM alone.
- A unit in two running fights is refused with a notice, which a helper that does not await the call hides.
- `npm run build` empties `dist/`, test helpers included: keep a copy in the scratchpad.

**Pictures:** `computer zoom` with `save_to_disk`; a 1024 × 736 window at left 60, top 10 is region [34, 5, 618, 426] on a 2752 px wide page.

**Round five (2026-12-23, build d752908)**

- **Somebody else's fight in the world:** creating a Combat with `active: true` makes the server set the other one to inactive. Create mine with `active: false` and look at it with `ui.combat.render({combat})`, again after each reload. Keep hashes of the owner's documents from before the first change and compare them at the end.
- **Somebody at the real mouse of my page** shows as clicks and pointer moves that I did not send: log `pointerdown` with coordinates from the start. Then stop and tell the coordinator.
- After deleting active test scenes, my page can say that no scene is active while the server has the right one. Ask the server or reload before "repairing" it.
- "A turn taken up again, then cancelled, takes nothing back" was the documented rule of WP-029, no defect. Read rules-spec section 8 and the package first.
- **Tracker rows:** a flex line can hide a loss that no `scrollWidth` check of the text finds. Measure the width of each circle (`.ap-wound`), with a scroll bar, in Portuguese, in the side that chooses (its button takes room), with wounds and threat of two digits. In round 6 the GM read "0/12" for 10 of 12.
- Deleting a scene also deletes its fight, so a waiting card of a linked character is cancelled as "the fight is over"; "the unit no longer exists" needs an unlinked token.
- A film of the player's tracker (a MutationObserver that stores the rows, bands and the status line at each change) finds leaks of a hidden unit between two states, which pictures miss.

**Round seven (2026-12-23, build 7cc958e)**

- The browser with the extension is the owner's Brave, and it must be running. "Extension not connected" means it is closed: start it, not Chrome.
- **Focus after a modal dialog:** the page is inert until the dialog is closed, about 250 ms after the answer. A `focus()` right after the answer is refused in silence. Look at `document.activeElement` a second later, with real keys.
- **Turn on Foundry's light colour scheme** (client setting `core.uiConfig`, keep the raw value to restore it) and look at each text that is ours but stands on Foundry's own ground: without a colour of its own it takes the light one of `body`.
- What a row draws from Foundry's derived data (`combatant.img`) stays old after a change of the token until the fight itself changes.
- A comparison of everything (`toObject()` of actors, effects, cards and turn order) before a turn and after going back to it showed in one line that nothing was lost. Filter messages by `system.toObject`: plain chat messages have none.
- With my fight inactive, a reload of the player's page shows the owner's fight with working buttons. Switch the view before clicking there.
- To play a long round, let a loop on each page press the buttons of its own side, and wait with the Worker's timer.

**Round eight (2026-12-23, build 7507326)**

- **Undo and redo:** compare what is stored, on the page and on the server, after every step, and leave out only what must differ (states, dice, step). Random walks of 60 operations in the running world with linked and unlinked copies of one actor took minutes and found nothing; two of three alarms were my model's.
- Leave room for the inherited: an unlinked token has the actor's effects too, and its wounds follow the actor until it has its own.
- To look for a secret in the HTML give the enemy odd numbers (283 of 639, 4177 wounds) and search the whole page for them. Choose numbers that are not in it already: 371 is the build of Foundry.
- Once a player's page kept the old picture of a token for three changes; four repetitions, two after a reload, were right. If it is seen again, look at `combatant.img` and at whether `combatant.token` is the updated token before touching anything.
- A new tab of the pair must be shown first and used only in the next message, or the call is refused.

**Round nine (2026-12-23, build 2132511)**

- **A window that must follow changes:** on the player's page poll its text every 40 ms and store each new state with the time since `updateActor`; then the GM's page runs a list of changes. One minute for 20 states. Try the open dialogs too: the options dialog of an action keeps what it read when it opened, while the roll is computed from the present values.
- A picture in a row: draw it into a small canvas and read the colour. The film of a red and a blue clip tells which one won; file names do not, for the still is a data URL.
- `useC` waits for the dialog: never `await` it in a page call, or the call hangs for 45 seconds.

**Round ten (2026-12-23, build 7f983b1)**

- **A form with a field named `style`** hides `form.style`: Foundry then neither places the window nor animates its closing. Read `Object.prototype.toString.call(element.style)` of each dialog; the same goes for fields named `action`, `children` or `id`.
- To test "nothing changes after the hiding", store the whole `outerHTML` every 30 ms and list the times at which it differs. Start the GM's changes by a signal from the player's page: its `targetToken` reaches the GM, as long as both look at the same scene.
- Foundry holds the old `texture.src` of a token for about a second while it fades to the new picture. What is read at once after `updateToken` is old; the source is right.
- On another scene the player's tracker turns to the owner's fight and stays there afterwards. Helpers that use `game.combat` then ask about that fight: set the view back first and check the id.
- Changing the tab: end one message with a wait and a screenshot of the other tab, then send one call in the next.

**Round eleven (2026-12-23, release build of 434aa94)**

- **"First thing after F5", thirty times:** a popup window driven from a plain page of the same origin (`system.json`) reloads itself for each step. The entries of `performance.getEntriesByType("resource")` show what was loaded and what failed.
- A release build renames the classes: find windows by the classes of their elements.
- Never name a helper `open`: it replaces `window.open`, and detaching a window then fails in Foundry. A hidden popup runs no transitions, so closing takes one to two seconds there; measure it in the visible tab.
- A strike of a unit without rerolls is applied at once and has nothing to accept. With a reaction that fires, the last message is not the strike: take the card by its type.
- After setting up a fight compare the owner's one again. A new `modifiedTime` with equal content probably comes from `active` going back and forth (not traced).
