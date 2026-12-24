# WP-017 · Actor and token lifecycle

|                 |                                                              |
| --------------- | ------------------------------------------------------------ |
| **Lead**        | lead-engine                                                  |
| **State**       | in progress                                                  |
| **Base commit** | `4c3d3e4`                                                    |
| **Branch**      | shared working tree on `main`; the orchestrator commits      |
| **Depends on**  | WP-012, 014, 025 · **Blocks** WP-032 (partly), 033, 034, 053 |

## Goal

A new actor is ready to play: it has its basic actions and its token settings from the start, once each, whoever creates it.

## Read first

- `work/ROADMAP.md`, WP-017 · `docs/legacy-analysis.md` F13, F14 and §9 · rules-spec §3 (basic maneuver) and §4 (sides) · ADR-0004, ADR-0008 · architecture §3 and §6 · `src/net/README.md`
- "WP-017" in the results of WP-014 and WP-025 · `docs/visual-identity.md` G19 (_Refresh Basic Actions_ becomes a button)

## Scope

**In:** the roadmap entry, plus:

- Basic actions come from the basic pack of the actor's type, with `basicManeuver` kept, which a player's client cannot write: actors get them from the GM's client, or in another way that survives a player creating the actor. Actors that have an unmarked copy of the basic maneuver get the mark.
- "Restore basic actions" as an operation the sheets (WP-032, 033) can call; it says what it would replace and never touches a card that is not basic. No button here.
- Token defaults for each actor type, with `dispositionOf`; a new vehicle is friendly by default (WP-025: in the legacy it had no value and so was hostile).
- Renaming: check first what v14 does by itself; I18.
- Documents created together come back in arbitrary order: use `sort`.

**Out:** sheets and buttons (WP-032 to 034), migration of old worlds (WP-053).

**Files:** `src/documents/actor.mjs`, new files in `src/documents` and `src/net`, `packs-src/` (only `sort`), own tests, own keys in `lang/`, and its lines in `src/animaprime.mjs` and `src/gm.mjs`. Not `src/apps/components.mjs`, `src/apps/gallery.mjs`, `styles/`, `templates/` (WP-031), nor the files of WP-016 beyond a line in `gm.mjs`: that package is at the gate.

## Acceptance

- [ ] `npm run check` passes on the package's files; mutations of the new code against a passing control
- [x] Creating each actor type gives the legacy defaults, with the deviations above listed
- [ ] No duplicate grants with two GMs connected, on import, on duplication, or from a compendium
- [ ] Nothing is granted to an actor that is created with cards already in it, nor inside a compendium
- [x] What every client loads grows by next to nothing: about 400 bytes are left of 60 kB, so the work belongs in `gm.mjs` (19.2 of 25 kB)

## Decisions and context

- Only the GM edits sheets unless they allow a player to (owner). Card names and texts are not translated.
- The owner's world is not to be used; the test world is `animaprime-reboot-test`.
- Foundry, the browser and `dist/` belong to WP-031 now, then to the gate of WP-016. Write the steps for Foundry into the Result.

---

## Plan

Written before building, 2026-12-22. All of it done by the lead: the pieces are small and hang on the same few Foundry facts.

**What v14 does by itself** (read in the installed 14.371 client): on a rename, nothing. Neither the tokens nor the prototype follow, so the propagation stays. New prototypes are hostile, unlinked and without a name on the map, whatever the type.

| Piece | Where | Runs on |
| --- | --- | --- |
| Token defaults, and the mark `isNew` (a flag) on an actor that has no cards | `_preCreate` in `src/documents/actor.mjs`, the work in `src/documents/new-actor.mjs`, loaded when an actor is created | the client that creates, in the same write |
| Query `settleActor`: grants the basic cards to an actor marked `isNew` and takes the mark away, in one write; marks unmarked copies of the basic maneuver | `src/net/basic-actions.mjs` | GM |
| Query `restoreBasics`: says what it would replace, then replaces it if that is still so | the same | GM |
| Query `renameTokens` | `src/net/actor-names.mjs` | GM |
| The watch that asks for `settleActor` and `renameTokens` after a change, and once at the start | `src/net/actor-watch.mjs`, started when `gm.mjs` is loaded | active GM |
| Order of the cards | `sort` in `packs-src/` | — |

**Why a mark:** a player may create an actor while no GM is there, and a GM may take all cards from an actor on purpose. Only a stored mark tells the two apart. It also makes the grant happen once: the second request finds no mark.

**Why loaded on demand:** inline, the entry would be above 60 kB together with WP-031's line in it.

Tests: the queries through the real channel with fake documents (as `tests/net/sides.test.mjs`); then the installed client classes in Node with an imitated server, for what fakes cannot settle; then mutations against a passing control.

## Result

The ticks above mean: shown by tests and by the installed client classes in Node. The open boxes need the full `check`, two real GMs and a real compendium.

2026-12-22. Built and tested; run with the installed 14.371 client classes in Node against an imitated server. **Nothing here has run in Foundry.**

### What exists

- **A new actor has its token settings from the first moment**, whoever creates it, in a compendium too: name on hover; linked, except adversities; hostile for adversities and friendly for all others. What the creator, a copy or an import brings stays.
- **It gets its basic cards from the GM's client**, in the order of `sort`, in one write that also takes away the mark `flags.animaprime-reboot.isNew`. The mark is set at creation when the actor is in the world, is no goal and has no action card. Without a GM it waits; the next GM who loads the page finds it. Traits and resistances do not count as cards.
- **Unmarked copies of the basic maneuver get their mark**: at the GM's start, when one is dragged in, when a player duplicates an actor. A copy is a maneuver marked as basic that has the source or the name of the card in the actor type's compendium.
- **`restoreBasics`**, for the sheets: ask once to hear what would be replaced and added, ask again with those ids to do it. How: `src/net/README.md`, "Restoring the basic actions". For a GM, and an owner while the sheet is unlocked.
- **Names follow a rename**, since v14 does nothing by itself: tokens on all scenes, unlinked copies and the name on their sheets, the prototype, and combatants that have a name of their own.
- Order of the cards: the maneuver, the strike, then as the legacy sheet had them. For vehicles the legacy order was arbitrary; built is that of legacy-analysis §3.3.

### Differences from the legacy system

| Legacy | Now | Why |
| --- | --- | --- |
| A new vehicle has no side, so it is hostile | Friendly | WP-025 |
| Every created actor gets cards and defaults, imports, duplicates and compendium entries too, so a duplicate had its basic cards twice; with two GMs everyone did | Only a new actor without cards, once; defaults only where nothing is given | acceptance |
| Every token created shows its name on hover, whatever was set | The prototype says so, and a GM may set it otherwise | plain bug |
| A token whose name lacks the actor's gets "undefined"; renaming one copy renames all | Linked, it takes the actor's name whole; unlinked, it keeps its own. A copy renames its own token | T7, Q52 |
| The prototype always takes the new name | Not when it is unlinked and called something else or less: "Stranger" and "Count" for "Count Orlok" stay | it would show the players the real name (Q52) |
| When a player changes a number: a chat message for everybody, deleted after 5 seconds | A notice on the screen of every GM | Q53 |
| "Refresh" deletes and creates in two steps | One write, after a look at what goes | — |

### Checks

- `npm run lint`, `format:check`, `check:boundaries`, `check:i18n`, `test` (2177 passed): all pass on the shared tree. (`check:i18n` and `format:check` failed for a few minutes in between, on files of WP-032 in the middle of its work.) `npm run build` and the full `check` were not run, as ordered.
- 105 mutations of the four new files and the lines in `gm.mjs`, in a scratch copy with a control that passes before and after: 104 caught. The last one, a missing guard for a copy whose base actor is gone, is caught by a test added after that run and repeated alone.
- With the installed client classes, on the final version: creation of all types, duplicate, import with and without cards, a player without a GM, two watches at once, restoring on a world actor and on copies, renames of all kinds, hostile requests. This run found what the fakes could not: Foundry gives an unlinked copy a name of its own as it is created (`delta.name`), so "has a name of its own" says nothing about who renamed it.
- Sizes, production build in memory, the shared tree as it was at the end: what every client loads 58817 bytes of 60,000, `gm.mjs` 24835 of 25,000. Of that this package's: about 140 bytes and 4 kB. The figures move with the other packages in the tree.

### After the gate

2026-12-22, the follow-ups F1 to F4 of the gate below, only in `actor-names.mjs`, `actor-watch.mjs` and tests:

- **F1:** a prototype with another name than its actor is followed only if the old name of the actor is exactly what Foundry calls a duplicate of the prototype's name (`DOCUMENT.CopyOf`). "Count" for "Count Orlok" and "Ser Brandt" for "Ser Brandt the traitor" stay, also when the actor is a duplicate. Six tests failed before the change. Both cases repeated with the installed client classes: the tokens keep "Count" and "Ser Brandt", with two watches.
- **F2:** accepted, written down below.
- **F3:** the comment says now that only the cards are asked for again; the warning in the console no longer says "yet".
- **F4:** `tests/net/gm-start.test.mjs` runs the entry's own `ready` on a GM's page and on a player's: both watches start once, and not for a player. `basic-actions.test.mjs` has a compendium that never answers: refused within the time limit, the next request is not held up, and the cards come later.
- Checks: 17 mutations of these changes and of the start in `src/animaprime.mjs`, none survives, the control passes before and after. The runs with the installed client classes give the same as before. Commit `b922d31` with only these files: 2180 tests pass; two test files that need npm packages the copy lacks pass in the shared tree. `gm.mjs` grows by 109 bytes. In the shared tree lint, boundaries, i18n and format pass, and so did all 2320 tests; a test of WP-022 that was being written then failed.

### After the owner's answers

2026-12-22, rules-spec Q52 and Q53.

- **Names:** each token, combatant and prototype is asked whether it is linked to the actor. Linked, it takes the new name whole, a name of its own included ("Ana (hurt)" too). Unlinked, everything is as before.
- **Notice:** `src/net/number-notice.mjs`, started by `watchActors`, so in the file that only a GM's page loads. "Ana changed Goblin (2): Charge Dice 5, Counter 2". One notice for a player and a unit, a second after the last click, with the last value of every number changed meanwhile. The counter has the name the GM gave it. Foundry escapes what goes into the text. The numbers are those of the package, and the maximum charge of a vehicle.
- It does not ask whether the padlock is open. An owner can change numbers on a locked sheet past the sheet, on the token's bars or in the console, and the GM hears of that too.
- Checks: 30 mutations of this code, none survives, the control passes before and after. With the installed client classes: a player's changes of a world actor and of an unlinked copy arrive as expected, with two watches one notice; renaming an actor with linked, unlinked and masked tokens in a fight; the earlier runs differ only where a linked token had a name of its own. Commit `fa9e402` with only these files: 2216 tests pass (two test files need npm packages the copy lacks; they pass in the shared tree). In the shared tree all 2476 tests, lint, boundaries, i18n and format pass. This adds 1.3 kB to what a GM's page loads on demand and nothing to what every client loads.
- That a GM's file loaded twice gives one notice depends on `src/gm-actors.mjs` of WP-022. In a commit without that file there would be two.

### Not verified

- Everything in a running Foundry: the steps below. In particular the real server, several clients, `gmOnlyFields`, and loading `new-actor` from `dist/`.
- A rename made while no GM is connected, or whose request fails, is not followed later: nothing stores the old name.
- The unlinked tokens of a duplicate ("Goblin (Copy)", its tokens "Goblin") follow its new name only if the copy was made in the language of the active GM's client or in English. That client cannot know others, so then the tokens keep their name. The same for the copy of a copy. Accepted by the orchestrator.
- A token that a macro renames right after its actor, `await actor.update({ name }); await token.update({ name })`, ends with the actor's name (F2, accepted): our write was worked out before.
- A module that creates an actor first and gives it cards afterwards ends up with both: the basic cards come in between.
- If `new-actor.mjs` cannot be loaded, because the connection fails, no actor is created. A part of a grant that a module vetoes is not tried again.
- `Actor.create(new Actor(…))`, as a module may do it, brings core's own token values as if they were chosen. Such an actor stays hostile and unlinked.
- Restoring on an adversity whose unlinked copy had changed a basic card leaves that copy with its changed card and the fresh one. Foundry's doing; restoring on the copy puts it right.
- A core tracker shows the old name of a renamed token until the fight changes. WP-036 should take names from the unit (`nameOf`).

### Answered by the owner

An actor with traits only gets the basic cards. A token follows its actor's name if it is linked, and keeps a name of its own if not (Q52).

### For other packages

- **WP-032, 033:** `restoreBasics` as above. Show cards by `sort`. An actor may be seen for a moment without cards, or as long as no GM is there.
- **WP-053:** converted copies of the basic maneuver need nothing: the GM's client marks them by name and source at the start. Old actors bring their token settings along; an old vehicle without a side stays hostile.
- **WP-036, 039, 022:** the getters `isUnit` and `hasCondition` of the Actor document are gone, nothing used them. `actor.statuses.has(id)` does it.
- **WP-034, I16:** that tokens disagree is `sideOnSheet` answering null (WP-025); nothing new here.
- **Orchestrator:** `gm.mjs` is full (see the sizes). WP-019 and 022 need either a higher limit or a second file; the actor queries and their watch, about 4 kB, could be one, for nobody waits for them.

### Steps for Foundry (L1 to L8)

World `animaprime-reboot-test`, a GM and a player who may create actors (Foundry's permission "Create New Actors"), in separate browser profiles; for L3 a second GM. `npm run build` with the world closed, so that the compendia are rebuilt. Paste the script on every page.

1. **L1:** GM: `await wp017.types()`, a moment later `wp017.state()`. Expect the table. Create one actor through the sidebar as well: same line. The compendium lists the cards; no console error.
2. **L2:** duplicate the character in the sidebar, export it to a world compendium and import it: 7 cards each time. In that compendium create a new ally: 0 cards and friendly there; imported: 7.
3. **L3:** second GM connected, and the first GM with a second window: `await wp017.make("ally", "twice")` on any page: 7 cards, not 14.
4. **L4:** both GMs log out. Player: `await wp017.make("character", "mine")` and look: `NEW 0`, linked, friendly. A GM joins: 7 cards, the maneuver with `*`, on both pages. Player: drag _Basic Maneuver_ from the compendium onto their actor, and duplicate the actor: the maneuver gets its `*` each time.
5. **L5:** GM: delete all cards of one actor, reload: it stays without.
6. **L6 (I18):** GM: `await wp017.map()`, `wp017.tokens()`; then rename, by the sheet or the console, each followed by `wp017.tokens()` on both pages: `wp017.find("adversity").update({ name: "WP017 orc" })`, `wp017.copy("WP017 orc").update({ name: "Zed" })`, `wp017.find("character").update({ name: "WP017 heroine" })`. Expect the lines below: "Hero" is linked and takes the name of the character, "Boss" is unlinked and stays. As the player, rename their own actor: its tokens follow.
7. **L7:** `v = wp017.find("vehicle")`, `a = await wp017.ask("restoreBasics", { actor: v.uuid })`, `ids = a.value.replaced.map(({ id }) => id)`, then twice `await wp017.ask("restoreBasics", { actor: v.uuid, replace: ids })`: done, then "have changed in the meantime". The same on `wp017.copy("Zed")`: its base actor keeps its cards. Player on their own actor: refused, and allowed after the GM sets `system.enableEdit`.
8. **L8 (Q53):** a player's character, open with the padlock. Player: press + on a pool four times quickly, then − on the wounds. Every GM's page shows one notice with both numbers and their last values, for about 5 seconds; the player's page and the chat show nothing. Again on an unlinked copy the player owns: it is called like its token. Player uses a card, GM presses +: no notice. Give the counter the name `<b>x</b>` and press + as the player: the notice shows the tags as text. Once more with Foundry in Portuguese.
9. GM: `await wp017.cleanup()`, and delete what was imported.

```
WP017 adversity | WP017 adversity; 30; false; -1 | 7: Basic Maneuver*, Basic Attack, Confront Challenge, Focus Mind, Movement, Power Strike, Tactical Assist
WP017 ally | WP017 ally; 30; true; 1 | 7: Basic Maneuver*, Basic Attack, Confront Challenge, Focus Mind, Movement, Power Strike, Tactical Assist
WP017 character | WP017 character; 30; true; 1 | 7: Basic Maneuver*, Basic Attack, Confront Challenge, Focus Mind, Movement, Power Strike, Tactical Assist
WP017 goal | WP017 goal; 30; true; 1 | 0:
WP017 vehicle | WP017 vehicle; 30; true; 1 | 6: Offensive Maneuvers*, Ramming, Perform Task, Defensive Maneuvers, Supercharge Engine, Attack Support

placed    Angry WP017 adversity (2) | Boss | Hero [WP017 character] | WP017 adversity | WP017 character
orc       Angry WP017 orc (2) | Boss | Hero [WP017 character] | WP017 character | WP017 orc
Zed       Angry WP017 orc (2) | Boss | Hero [WP017 character] | WP017 character | Zed
heroine   Angry WP017 orc (2) | Boss | WP017 heroine | WP017 heroine | Zed
```

```js
globalThis.wp017 = {
  Actor: foundry.documents.Actor.implementation,
  all: () => game.actors.filter(({ name }) => name.startsWith("WP017")),
  find: (name) => wp017.all().find((actor) => actor.name === `WP017 ${name}`),
  scene: () => game.scenes.find(({ name }) => name === "WP017"),
  make: (type, name = type, data = {}) => wp017.Actor.create({ name: `WP017 ${name}`, type, ...data }),
  /** Whoever may, the player too: ask as a sheet would. */
  async ask(query, data) {
    const request = { id: foundry.utils.randomID(), data };
    const answer = await game.users.activeGM.query(`animaprime-reboot.${query}`, request, { timeout: 10_000 });
    return answer.refused ? game.i18n.localize(answer.refused.key) : answer;
  },
  line(actor) {
    const { name, displayName, actorLink, disposition } = actor.prototypeToken;
    const cards = [...actor.items].sort((a, b) => a.sort - b.sort);
    const text = cards.map((card) => card.name + (card.system.basicManeuver ? "*" : "")).join(", ");
    const isNew = actor.flags["animaprime-reboot"]?.isNew ? "NEW " : "";
    return `${actor.name} | ${name}; ${displayName}; ${actorLink}; ${disposition} | ${isNew}${cards.length}: ${text}`;
  },
  state: () => wp017.all().map(wp017.line).sort().join("\n"),
  /** Each token, and the name on its sheet where that is another. */
  tokens: () =>
    wp017
      .scene()
      .tokens.map(({ name, actor }) => (actor.name === name ? name : `${name} [${actor.name}]`))
      .sort()
      .join(" | "),
  /** One of each type, one after the other as a person would. */
  async types() {
    for (const type of ["character", "adversity", "ally", "vehicle", "goal"]) await wp017.make(type);
  },
  /** GM only: two tokens of the character, three copies of the adversity, one of them with a name of its own. */
  async map() {
    const scene = await foundry.documents.Scene.implementation.create({ name: "WP017" });
    const place = async (actor, i, data) =>
      (await wp017.find(actor).getTokenDocument({ x: 200 * i, y: 200, ...data }, { parent: scene })).toObject();
    const data = [
      await place("character", 1),
      await place("character", 2, { name: "Hero" }),
      await place("adversity", 3),
      await place("adversity", 4, { name: "Angry WP017 adversity (2)" }),
      await place("adversity", 5, { name: "Boss" }),
    ];
    await scene.createEmbeddedDocuments("Token", data);
  },
  copy: (name) => wp017.scene().tokens.find((token) => token.name === name).actor,
  async cleanup() {
    await wp017.scene()?.delete();
    await wp017.Actor.deleteDocuments(wp017.all().map(({ id }) => id));
  },
};
```

## Gate

**Verdict on the code of `a26741d`: pass with follow-ups** (lead-quality, 2026-12-22). F1 has to be settled before the package is accepted. L1 to L7 are open: nothing here was seen in Foundry. The owner's two questions are not counted.

**Checks run**, in a scratch clone of `a26741d`

| Check | Result |
| --- | --- |
| `npm run check` and `build:prod` | pass, 2177 tests; 58,985 bytes for everyone (limit 60,000), `gm.mjs` 22,401 (limit 25,000), `animaprime.css` 37,278 (limit 40,000) |
| Installed client classes of 14.371 in Node, imitation server, cards from `packs-src`: every type, created by a GM and by a player, with a trait, with a card, with own token data, duplicated, inside a compendium | as the package says, in one write per actor after its creation |
| Who may ask | `settleActor`: owners; `restoreBasics`: owners while unlocked, and GMs; `renameTokens`: GMs only. A stranger, a locked sheet, damaged data: refused, nothing written |
| Double grants: two watches, repeats through the queue, 40 actors at once with two watches, a token with a card of its own placed before its actor was settled | never twice. 41 requests for the 40 actors |
| `restoreBasics`: same id again, other id with the old ids, three windows at once, wrong lists | done once; everything else refused with "have changed" |
| Compendium slow, failing; actor deleted or given a card meanwhile | no grant to the deleted or to the one with a card; after a failure the mark stays and the next connection grants |
| Renames: linked, copies, a copy alone, a duplicate, `$&(.*)[x]`, "Orc" to "Orc King" and back, three in one moment, each with one and with two watches | right, and at most one write more per rename. Except F1 and F2 |
| 19 mutations of this package's code | 2 not noticed, see F4 |

**Defects**

- **F1 (medium): a rename puts the real name on tokens that hide part of it.** `src/net/actor-names.mjs`, `renameTokens`: `wordOf(called).test(from) ? called : from`. It is meant for duplicates ("Goblin (Copy)" with a prototype "Goblin"), but it holds for every prototype whose name is part of the actor's. Actor "Count Orlok", prototype and tokens "Count": renamed to "Count Dracula", every token on every scene is called "Count Dracula". "Ser Brandt the traitor", shown as "Ser Brandt", becomes "Ser Brandt a traitor" when the GM corrects a word. Reproduced. That is the leak the package set out to avoid with "Stranger". Suggestion: only when `from` is what Foundry calls a copy of `called`.
- **F2 (low): a token renamed right after its actor loses the name.** `await actor.update({ name }); await token.update({ name: "Masked" })`, as a macro would: the token ends with the actor's name, because our write was worked out before and arrives after. Reproduced. The window is one trip to the server, so by hand it hardly happens. To write down, or to leave as it is.
- **F3 (low): a rename that fails is not made up for.** `src/net/actor-watch.mjs` says of all requests that what fails is tried again when a GM's page is loaded. True for the cards, not for names: nothing stores the old one. Seen with a scene deleted in the same moment; the warning is in the console only. Correct the comment and put the case beside "a rename while no GM is connected".
- **F4 (tests):** not noticed are: `watchActors()` or `watchTurns()` missing in `loadGmQueries` of `src/animaprime.mjs`, which would switch off this package's grants and names, or the care for the turn order, without any test failing; and `basicCardsFor` without its deadline.

**Seen, not counted:** an owner can write `isNew` on an actor without cards and so gets the basic ones on a locked sheet. The owner may create the same cards by hand, so nothing is gained. A maneuver of a player's own named "Basic Maneuver" gets the mark, whatever it rolls; the real card can be edited to the same.

**Not verified:** everything in Foundry (L1 to L7): the real server with `gmOnlyFields`, two real GMs and two windows (here two watches in one page), a real compendium, `new-actor` loaded from `dist/`, the permission to create actors, texts on screen.

## Acceptance by the orchestrator
