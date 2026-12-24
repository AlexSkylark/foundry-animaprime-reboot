# WP-015 · Chat message sub-types

|                 |                                                         |
| --------------- | ------------------------------------------------------- |
| **Lead**        | lead-engine                                             |
| **State**       | done                                                    |
| **Base commit** | `eda3a84`, with the uncommitted rules of WP-024         |
| **Branch**      | shared working tree on `main`; the orchestrator commits |
| **Depends on**  | WP-001 (V5, done) · **Blocks** WP-014, 016, 038         |

## Goal

Each roll or action leaves one small chat message that holds ids, what the roll fixed and what came of it. The pipeline (WP-014) can commit or reroll from it, and any later design can draw it again.

## Read first

- `work/ROADMAP.md` WP-015, ADR-0007, ADR-0008, `docs/architecture.md` §2 and §6, `docs/foundry-migration.md` §3.3, `docs/rules-spec.md` §4 and §9.

## Scope

**In** — `src/data/{chat-models,roll-record}.mjs`, `src/documents/chat-message.mjs`, `src/apps/{chat-cards,chat-card-context}.mjs`, `templates/chat/card.hbs`, registration, `documentTypes.ChatMessage`, `ANIMAPRIME.Card.*` and `TYPES.ChatMessage.*`, their tests, this file.

**Out** — making, rerolling and committing rolls (WP-014), start of turn (WP-016), notes of scripts (WP-022), looks and buttons (WP-038), 3D dice (WP-044).

## Acceptance

- [x] A model for each kind of card; an entry stored without the later fields loads.
- [x] An ordinary strike at up to 5 targets stays under 2 kB, everything at once at 3 takes about 2 kB (test).
- [x] No defense, difficulty or total needed in a message (test).
- [x] Nothing rendered is stored in `content`; no logic in the template; texts in both languages.
- [ ] Observed in Foundry: messages persist and are drawn again after a reload, for the GM and for a player.

## Decisions and context

**What a card holds.** The dice by kind, how many were not rolled and why, the faces, what the roll fixed (modifier, scale, strength of weakened or dazed, extra wounds, the gain table of a maneuver), and the outcome that needs a secret number: wounds, threat, progress, completed. Everything else, such as which die was voided, is worked out again by `src/rules` when the card is read. So a commit needs no current number.

**The defense is used at the roll and not written.** That goes for a goal's difficulty too. For a reroll the GM's client needs it again: it takes the target's own from the actor, and what conditions changed at the roll from the card (`defenseChange`), which `settleStrike` drops when no reroll can follow. Consequences: a GM who edits the defense while a roll is pending changes its reroll, not its commit; and if the target was deleted, the card can no longer be rolled again.

**What a player can learn of a hostile target.** Two limits first: the browser console shows the actor's defense in any case (ADR-0008), and Foundry sends every message to everybody, so a whisper to the GM would hide nothing. The question is what the page shows.

| What the card shows                      | What it tells                                 | Old card          |
| ---------------------------------------- | --------------------------------------------- | ----------------- |
| Hit or not, with the successes           | One bound on the defense for each strike      | the same          |
| Scale                                    | The difference in power scale                 | the same          |
| Threat gained                            | Nothing: it does not depend on the defense    | the same          |
| "Several wounds" instead of their number | That the total was at least twice the defense | showed the number |
| Threat dice of the target                | Its exact threat, see point 2 for the owner   | the same          |

The number of wounds is only above 1 with a higher power scale. Next to the successes it gives the defense to whoever divides: over defenses 2 to 8, scales 2 and 4 and totals up to 32, it leaves one possible defense in 135 of 210 cases and at most two in 195. It is in the message, because the commit needs it, but a player's page never gets it while the target is secret. Extra wounds of a script hide behind the same word. No text may say that a strike _equalled_ the defense (for WP-038).

**Secret** is fixed for each target at the roll, so an old card does not change when a being changes sides.

**Genuine cards.** Players can create messages of any type, but only as their own author. A card is drawn only if `message.author.isGM`; otherwise the message shows one line and nothing of the card. WP-014 accepts a card only by the same test.

- _The GM user is deleted:_ the message keeps an id that leads to nobody, and the card is still drawn. Nobody can post as a user who does not exist. The price: a forged card shows up if its author is deleted later.
- _The GM is demoted:_ the cards become the line, until the user is a GM again. That is right: as their author, that player can now edit them. A mark that only GMs can write (`gmOnlyFields`) would keep them, but it rests on server behaviour that nobody has observed, for a rare case.

**No `migrateData` yet.** There are no older cards. Shapes only grow, with initial values that mean "as before"; the rule is at the top of `chat-models.mjs`.

**`rolls` stays empty.** Serialized rolls would break the budget. WP-014 or 044 shows 3D dice from the GM's client.

---

## Plan

Done by the lead, without workers: few files that depend on each other.

1. `roll-record.mjs`: write a roll down and read it back through `src/rules`.
2. Models, document class, renderer registry, context, template, texts, registration.
3. Tests, a check with Foundry's own `common`, mutations. Steps for Foundry.

## Result

### What there is

| Type          | Holds besides state, asker and unit                                         |
| ------------- | --------------------------------------------------------------------------- |
| `skill`       | item, faces, difficulty, help, outcome                                      |
| `maneuver`    | item, boost, style, target of the style, gain table, dice, faces, outcome   |
| `strike`      | item, boost, and for each target: dice, faces, what the roll fixed, outcome |
| `achievement` | item, boost, and the same for its goal                                      |
| `action`      | power, boost, reaction or extra: item, boost, targets                       |
| `condition`   | what each condition did at the start of a turn                              |

- **`src/data/roll-record.mjs`**, pure: `recordStrike(roll, defense)`, `rerollStrike(record, faces, defense)`, `readStrike(record)`, and the same for achievements and maneuvers. `read…` answers exactly what the rules answered at the roll. `settleStrike(record)` leaves out `defenseChange`.
- **`message.system.outcomes`**: the rules' answers, one for each roll. In a strike, numbers that are 0 are not stored, so read `outcomes` and not `targets[i].outcome`.
- **`AnimaPrimeChatMessage.cardRenderers`**: a renderer for each type, now one for all. It gets the message and returns an element. The result goes into the message in the hook `renderChatMessageHTML`, registered in `init`, so that modules find the card in place. A renderer that throws leaves an error in the console and "cannot be shown" in the card.
- Texts of an action are read from its item; name and picture are kept in case it is gone.
- Against a defense of 0 the rules answer infinitely many wounds. JSON has no such number: the card holds 999.

### Size

Whole message, as Foundry's own model writes it:

| Strike | 3 targets | 5 targets | First over 2000 bytes |
| --- | --- | --- | --- |
| Ordinary: 8 dice each, no boost | 1513 | 1927 | 6 targets, 2134 |
| The same with a boost | 1596 | 2010 | 5 targets |
| Everything at once: every kind of die, resistance, guard dice, scale, weakened, shielded, extra wounds, a boost | 2004 | 2690 | 3 targets |

Long names throughout. From an unlinked token the item's uuid is longer: 46 bytes more, 92 with a boost. A settled record saves 18 bytes for each target whose defense conditions had changed.

### Verified

- `npm run lint`, `format:check`, `check:boundaries`, `check:i18n`, and `npx vitest run`: clean; 1510 tests in 28 files, others' uncommitted work included.
- In Node with the `common` of the installed 14.371, real `BaseChatMessage` and strict validation: all six types survive storing; missing fields get defaults; wrong states, faces, uuids and conditions are refused. The template, compiled with Foundry's Handlebars, escapes a card's texts.
- 24 mutations of the record and the context, with a control run before and after: 23 caught. The other one is harmless: a modifier below 0 that is stored as it is counts as 0 in the rules.

### Not verified

- **Nothing was run in Foundry**: `init`, the hook, the look in the log, reload, a player's page, permissions. What is said about them was read in the source.
- No build was made, so the size of the bundle is not measured.
- The rules used are those WP-024 has in the working tree. If their signatures change again, `tests/data/roll-record.test.mjs` fails.

### For other packages

- **WP-014:** as soon as a strike cannot be rolled again (its unit has no rerolls left, commit, cancel), store `targets.map(settleStrike)`. More than `MOST_TARGETS` (100) targets are refused by the model, so refuse them before anything is paid. `recordStrike({ unit, name, secret, pool, faces, modifier, scale, weakened, extraWounds, defenseChange }, defense)` with `secret` from `hasSecretDefense(target.side)`, `defense` the target's own and `defenseChange` the difference to `effectiveDefense`. `weakened` and `dazed` as numbers, from `conditionStrength`. Use `MOST_WOUNDS` as "all it can take". Set `state`, `user`, `charge`, `rerolls`. Check `author.isGM`. Tell the GM about `pool.cut` another way: the card does not keep it. Leave `rolls` and `content` empty. Rerolling one target of several: replace the whole `targets` list.
- **WP-016:** write a `condition` card. **WP-019, 022:** notes and dice of scripts need fields of their own, with a limit on their size.
- **WP-024:** the strength of a hostile being's shield is in `defenseChange` of the message. It is on no page.
- **WP-038:** buttons, looks, and the rule above on what a card may say. A type can get a renderer of its own in `src/apps/chat-cards.mjs`.

### For the owner

1. **Several wounds.** Confirmed by the owner: players read "several wounds" while the enemy's defense is secret, the GM the number.
2. **Threat dice.** A strike rolls the target's threat, so everyone at the table can count it, as in the old system. It contradicts "exact threat stays coarse" (rules-spec §4): with the readout next to it, the exact threat leaves one possible defense in 9 of 56 cases and at most two in 19 (defense 2 to 8, threat 1 to 8). Hiding them would mean not showing players all the dice of their own strike. Recommended: accept it, and say so in rules-spec §4. The progress dice of a hostile goal, when an enemy advances it, do the same.

### After the gate

- **F1** (and F1 of WP-024's second half): the lists of removed dice in a pool end at 200 each; the dice rolled and every result are as before. The models refuse more than 600 dice in a pool, 200 not rolled for one reason, 200 faces, 100 targets, one entry for each condition, and any number above 10 million. They refuse, and do not shorten as Foundry's own `max` does. The card shows dice that were not rolled as one entry for each kind and reason, "×3".
- **F2:** above, "Genuine cards". **F3:** rules-spec §4 and §9 corrected. **F4:** the table above, `docs/architecture.md` §4 and §6.
- `settleStrike`, for the gate's advice on `defenseChange`.

Verified: lint, format, boundaries, i18n clean; 1562 tests in 30 files, others' uncommitted work included. In Node, the new `layOutPool` against the one before: 190,931 different pools, equal wherever a list was within the limit, and the dice rolled equal in all. With Foundry's own `common`: eleven oversized cards are refused, the gate's forged message among them, and loaded tolerantly they give no dice; dropping `defenseChange` by an update leaves the rest as it was. 19 mutations of these fixes, each made at least one more test fail than the unchanged control copy (one test failed there without a mutation, for want of files that were not copied). Not verified: anything in Foundry or a browser.

### Steps for Foundry (J1 to J5)

Run after I1 to I3, whose steps are in [WP-025](WP-025-tokens-actors-and-sides.md), in the same session: a world with this system, a GM and one player in two browser profiles.

1. `npm run build`, then `echo 'export * from "./src/data/roll-record.mjs";' | npx esbuild --bundle --format=esm --outfile=dist/wp015-probe.mjs`. `documentTypes` in `system.json` changed, so restart the world.
2. As GM paste the script, then `wp015.records = await import("/systems/animaprime-reboot/wp015-probe.mjs"); await wp015.setup()` with the chat tab open. Expect six entries, in the console no error, and
   - `model`: `StrikeCardModel`, `ManeuverCardModel`, `AchievementCardModel`, `SkillCardModel`, `ActionCardWithoutRollModel`, `ConditionCardModel`; `content` always empty;
   - strike: `text` is `<b>bold?</b>` as text, `bold: false`; results "… Secret takes 5 wounds.", "… Open takes 5 wounds.", "Safe gains 1 threat."; the dice of each target end with `×1 ×1`, the ones not rolled;
   - state: strike, maneuver and skill wait; the action is cancelled; the others say nothing.
3. **J1:** note `JSON.stringify(wp015.read())`, reload, paste, read again: the same.
4. **J2:** as the player, paste, `wp015.read()`. The same except "Secret takes several wounds." In the strike, `html.includes("Secret takes 5")` is false. Reload and repeat.
5. **J3:** as the player, `await wp015.attack()`: update and author refused, delete `state` still `pending`; `own card` answers "Not shown: only a GM can make a card."; `huge card` is refused or answers "nothing done", and no such message exists. Core may show its own notification.
6. **J4:** as GM, `await wp015.edges()`: `broken` is "This card cannot be shown. The details are in the browser console." and the error is in the console; the strike keeps name and picture, has no `text`, and says it was rolled again. The player's log has no "WP015 whisper".
7. **J5:** pop the chat out and look; switch the player to Portuguese, reload, look; then in the player's console `Hooks.on("renderChatMessageHTML", (m, html) => console.log(m.type, Boolean(html.querySelector(".chat-card"))))` and let the GM update a card: `true`.
8. `await wp015.cleanup()`, delete `dist/wp015-probe.mjs`, `npm run build`.

Since WP-016 the system no longer offers `game["animaprime-reboot"].rules`: to run this again, take the three pool functions from `src/rules`.

```js
globalThis.wp015 = {
  type: (type, system, more = {}) => ({
    type,
    speaker: { alias: "WP015" },
    system: { user: game.user.id, name: `WP015 ${type}`, ...system },
    ...more,
  }),
  /** The creation data of one card of each kind, and what the GM and a player must read in them. */
  cards({ actor, token, item }) {
    const { strikePool, achievementPool, maneuverPool } = game["animaprime-reboot"].rules;
    const { recordStrike, recordAchievement, recordManeuver } = this.records;
    const base = { unit: token, item, img: "icons/svg/sword.svg", charge: 1 };
    const pool = strikePool({ abilityDice: 4, strikeDice: 2, threatDice: 1, resistance: 1, guardDice: 1 });
    // 5 dice are rolled. Defense 3, which no page may show.
    const at = (name, more, faces = [6, 6, 6, 6, 1]) =>
      recordStrike({ unit: token, name, secret: true, pool, faces, ...more }, 3);
    const gain = { 1: 0, 2: 0, 3: 1, 4: 1, 5: 1, 6: 2 };
    const goal = achievementPool({ abilityDice: 2, progressDice: 1 });
    return [
      this.type("strike", {
        ...base,
        boost: { item, name: "WP015 boost" },
        targets: [at("Secret", { scale: 4 }), at("Open", { scale: 4, secret: false }), at("Safe", {}, [6, 1, 1, 1, 1])],
      }),
      this.type("maneuver", {
        ...base,
        ...recordManeuver({ pool: maneuverPool(3), faces: [1, 4, 6], gain, style: "cunning" }),
        target: { unit: token, name: "Drone", hampering: false },
      }),
      this.type("achievement", {
        ...base,
        state: "committed",
        target: recordAchievement({ unit: token, name: "Gate", pool: goal, faces: [6, 1, 5] }, 7),
      }),
      this.type("skill", { ...base, faces: [4, 6], difficulty: 4, help: true, outcome: "success" }),
      this.type("action", {
        ...base,
        actionType: "power",
        state: "cancelled",
        targets: [{ unit: token, name: "Drone" }],
      }),
      this.type("condition", {
        unit: actor,
        state: "committed",
        conditions: [
          { id: "burning", face: 3, threatGain: 1 },
          { id: "doomed", threatGain: 2 },
        ],
      }),
    ].map((card) => ({
      ...card,
      system: { ...card.system, name: card.type === "condition" ? undefined : card.system.name },
    }));
  },
  async setup() {
    const actor = await Actor.implementation.create({
      name: "WP015 goblin",
      type: "adversity",
      prototypeToken: { actorLink: false, disposition: -1 },
    });
    const [item] = await actor.createEmbeddedDocuments("Item", [
      { name: "WP015 card", type: "strike", system: { description: "<b>bold?</b>" } },
    ]);
    const scene = await Scene.implementation.create({ name: "WP015" });
    const [token] = await scene.createEmbeddedDocuments("Token", [
      { name: "WP015 A1", actorId: actor.id, actorLink: false, disposition: -1, x: 100, y: 100 },
    ]);
    const uuids = { actor: actor.uuid, token: token.uuid, item: `${token.uuid}.Actor.${actor.id}.Item.${item.id}` };
    await ChatMessage.implementation.createDocuments(this.cards(uuids));
    return this.read();
  },
  mine: () => game.messages.filter((message) => message.speaker.alias === "WP015"),
  /** What the log shows on this page, and what is stored. */
  read() {
    return this.mine().map((message) => {
      const html = document.querySelector(`#chat [data-message-id="${message.id}"] .message-content`);
      const texts = (selector) => [...(html?.querySelectorAll(selector) ?? [])].map((node) => node.textContent.trim());
      return {
        type: message.type,
        model: message.system.constructor.name,
        bytes: JSON.stringify(message.toObject()).length,
        content: message._source.content,
        text: texts(".chat-card__text"),
        bold: Boolean(html?.querySelector("b")),
        dice: texts(".chat-card__die").join(" "),
        facts: texts(".chat-card__facts li"),
        results: texts(".chat-card__result"),
        state: texts(".chat-card__state").join(),
        html: html?.innerHTML,
      };
    });
  },
  /** On a player's page. */
  async attack() {
    const [card] = this.mine(),
      out = {};
    const attempt = async (name, run) => {
      out[name] = await run().then(
        (done) => done ?? "nothing done",
        (error) => `refused: ${error.message}`,
      );
    };
    await attempt("update", () => card.update({ "system.state": "committed" }));
    await attempt("delete", () => card.delete());
    await attempt("forge the author", () =>
      ChatMessage.implementation.create({ ...card.toObject(), _id: undefined, author: game.users.activeGM.id }),
    );
    const own = { ...card.toObject(), _id: undefined, author: game.user.id };
    await attempt("own card", async () => {
      const html = await (await ChatMessage.implementation.create(own)).renderHTML();
      return html.querySelector(".message-content").innerHTML.trim();
    });
    const targets = [{ pool: { ability: 1e6 }, resisted: 1e6, faces: [] }];
    await attempt("huge card", () => ChatMessage.implementation.create({ ...own, system: { targets } }));
    out.state = game.messages.get(card.id)?.system.state;
    return out;
  },
  /** As GM: a card without its item, a renderer that throws, a whisper to nobody but the GM. */
  async edges() {
    const [strike] = this.mine();
    await game.actors.getName("WP015 goblin").items.getName("WP015 card").delete();
    await strike.update({ "system.rerolls": 1 });
    const { cardRenderers } = strike.constructor,
      { action } = cardRenderers;
    cardRenderers.action = async () => {
      throw new Error("WP015 on purpose");
    };
    const broken = await this.mine()
      .find(({ type }) => type === "action")
      .renderHTML()
      .finally(() => {
        cardRenderers.action = action;
      });
    const source = strike.toObject();
    await ChatMessage.implementation.create({
      ...source,
      _id: undefined,
      whisper: [game.user.id],
      system: { ...source.system, name: "WP015 whisper" },
    });
    return { broken: broken.querySelector(".message-content").textContent.trim(), strike: this.read()[0] };
  },
  async cleanup() {
    await ChatMessage.implementation.deleteDocuments(this.mine().map(({ id }) => id));
    await game.scenes.getName("WP015")?.delete();
    await game.actors.getName("WP015 goblin")?.delete();
  },
};
```

## Gate

**Verdict:** **pass with follow-ups** (lead-quality, 2026-12-22, uncommitted tree on `eda3a84`, files as of 16:39). The record gives back what the rules gave, and a player's page tells less than the old card did. **Close F1 before the commit**: one small forged message can take down every browser that draws the chat. J1 to J5 in Foundry are still open.

| Check | Result |
| --- | --- |
| Lint, format, boundaries, i18n (328 × 2), tests (1510) | clean, on the shared tree |
| Write down, through JSON, read back, and roll again | 120,000 strikes, achievements and maneuvers each: equal to the rules, wounds above 999 as 999. Includes infinite wounds, guard with resistance, extra wounds, strengths, 8,132 cut strikes |
| A player's page, through the real model and template | 234,000 pages of a hostile target over defenses 0 to 12 and three values of `defenseChange`: the page depends only on the dice and on "no hit, one wound, several wounds" |
| Texts with HTML and quotes in every name and text of all six types | escaped. `javascript:` as picture is refused |
| 21 damaged or forged cards | loaded with defaults, or an exception that `renderHTML` catches; except F1 |
| Old messages | type `base` untouched; a card without `system` loads with the defaults |

**1. Secrecy: what a player can learn while the target is hostile**

| Source | What it tells | New? |
| --- | --- | --- |
| Page: hit or not | One bound on the defense. In a simulated series against an unchanged defense, about 22 strikes at equal scale until one value is left | As before |
| Page: "a wound" or "several", higher scale | At or above twice the defense, or below. At scale 2 one strike settles the defense in 4 of 400 cases; the old card, with the number, in 67 of 400 | Better than before |
| Page: threat dice, dice resisted or guarded | Exact threat, the resistance used, guard dice used | Threat and resistance as before; guard is meant to be visible (WP-024 item 23) |
| Console: `wounds`, `scale`, `modifier`, faces | The defense, often exactly | Accepted by the owner: the actor's defense is there too |
| Console: `defenseChange` | **Yes: that and by how much** shielded and unguarded changed the defense at the roll. The icon does not show the strength | **Nothing new for the console**: the effect's flag `strength` is on the actor every client holds. It is on no page, not in a tooltip or an attribute |

`defenseChange` is only needed for a reroll. Write it only for a unit that can reroll, and drop it at the commit: that leaves no trace in old messages and saves bytes. A recommendation, not a condition.

**Findings**

- **F1, a small message can take down every browser that shows the chat.** `pool`, `resisted` and `guarded` have no upper limit, and the card draws one element for each die, rolled or not. Any player can create `{ type: "strike", system: { targets: [{ pool: { ability: N }, resisted: N, faces: [] }] } }`, about 820 bytes. In Node: N = 1 million gives 140 MB of HTML in 2.2 s; N = 60 million ends the process, out of memory, past the `try` in `renderHTML`. The message stays in the world and is drawn again after each reload, for the GM too. Not tried in a browser. _Expected:_ a limit in the model, or in what is read from it; and draw a number, not elements, for many dice that were not rolled. The rules can reach it without a forger too: F1 of the second half of WP-024.
- **F2, a forged card looks genuine.** The document class draws a card for any author. A player can post "Obliterating hit! X takes 5 wounds." under any alias, and the card says so like one of the GM's. The pipeline will check `author.isGM`, the page does not. _Expected:_ draw the card only if a GM wrote the message, else leave it to Foundry or mark it. This would also close F1 for players.
- **F3, a reroll uses the current defense, the spec says the kept one.** §4 step 4: "Everything the outcome depends on is fixed now and kept: … defense". Run: a strike rolled against 3; the GM or an effect on `system.defense` makes it 9; rerolled to 6, 6, 6, 6 it gives 4 threat instead of a wound. If the target was deleted there is no reroll. The reason, no defense in a message, is good. Accept it and correct the text of §4 as the package proposes: the two must not disagree when WP-014 starts.
- **F4, size.** 3 targets with a boost and everything at once, extra wounds included, take 2006 bytes; the package measured 1967 without them. 5 ordinary targets 1929, 6 take 2136, 5 with everything 2692. A strike at "all" goes over 2 kB, as the package says.

**`cut: 0`:** nothing of the result is lost. The ability dice that count for the cap are the rolled ones, so the outcome is the same. Lost is only the fact that dice were cut; WP-014 must tell the GM at the roll. A reroll cannot tell it again.

**Languages:** both complete and consistent with the existing terms. "Teste de traço" beside "Traço / Habilidade" is right. No player read them.

**Not verified:** Foundry, so not the hook, the log, reload, permissions or a player's page (J1 to J5); that other clients survive F1; the build. I made no mutations of my own. The cards add about 10 kB to the entry (27.7 to 37.8 kB, the changed rules included).

### Foundry part (2026-12-22, Foundry 14.371)

**J1 to J5: pass**, with one expectation to correct (J3). Same build as WP-026's third gate: HEAD (`40e920a`) plus the fix of WP-026. World relaunched after the package list was reset. A GM and a player in Chrome, no modules. The cards were created one after the other, because Foundry returns documents created together in any order (see WP-025).

| Row | Observed |
| --- | --- |
| J1 | Six cards with the right models, empty `content`, `<b>bold?</b>` as text, dice, results and states as listed. `read()` the same after a reload, on both pages |
| J2 | GM "Secret takes 5 wounds", player "Secret takes several wounds"; "Secret takes 5" nowhere in the player's page, before and after the reload |
| J3 | Update and delete refused, `state` still pending. The player's own card: "Not shown: only a GM can make a card.", on both pages. Huge card refused |
| J4 | `broken` as expected, with the error in the console; the log goes on. Without its item the strike keeps name and picture, has no text, and says "Rerolled: 1". The whisper is not in the player's log |
| J5 | All six in Portuguese, in the chat pop-out; "vários ferimentos". A listener of `renderChatMessageHTML` finds the card in place, also when the GM updates one |

**J3, posting in the GM's name is not refused.** The message is created, but under the player's own name, so both pages show only the line. Also when I put the GM's id into the request on its way out: the server overwrites the author. So `author.isGM` can be trusted.

**The huge card past the client's check.** The server does not know our models and stores it (request altered on its way out). Every page then refuses to load it, with an error in the console, at arrival and after a reload; none hangs. It stays in the world as an invalid message, where only `game.messages.invalidDocumentIds` shows it. So F1 is closed for a tampered client too.

A whisper to the GM is in the player's `game.messages`, not visible: Foundry's behaviour, and why the card must not count on whispers.

**Not verified:** a card of a deleted or demoted GM, a real module, the detached window (J5 used the pop-out), the look (WP-038).

## Acceptance by the orchestrator

2026-12-22: code accepted. Models, records and drawing read; the gate passed and F1 to F4 are answered. As decided: the defense is read again at a reroll, cards of a deleted GM stay, those of a demoted one are hidden. The package closes when J1 to J5 have been observed in Foundry.

2026-12-22: accepted, and observed in Foundry 14.371 with a GM and a player. Closed.
