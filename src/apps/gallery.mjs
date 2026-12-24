/**
 * The component gallery, for whoever builds a screen: every shared component in its states. Loaded only when asked for,
 * with `game["animaprime-reboot"].gallery()`. −, +, wound circles and tabs change the sample; nothing is stored.
 */
import { DEFAULT_ITEM_ICONS, assetPath, rollPicture, templatePath } from "../config/constants.mjs";
import { CONDITIONS } from "../rules/conditions.mjs";
import * as parts from "./components.mjs";
import { loadWindow } from "./windows.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/* Stand for texts of the Gamemaster, which are never translated. */
const SHORT = "Choose one opponent in your zone and strike.";
const LONG =
  "Reorganize a linha de frente, aproveitando desmoronamentos e interseccionamentos do campo de batalha.\n" +
  "Descreva como a sua personagem transforma o contratempo numa oportunidade para o grupo inteiro, sem esquecer " +
  "quem ficou para trás.";
const NAMES = {
  maneuver: ["Basic Maneuver", "Reposicionamento Estratégico"],
  strike: ["Basic Attack", "Tempestade de Estilhaços Incandescentes"],
  achievement: ["Pick the Lock", "Decifrar o Criptograma Ancestral"],
  power: ["Focus Mind", "Comunhão com os Antepassados"],
  boost: ["Sharp Edge", "Encantamento Potencializador"],
  reaction: ["Parry", "Contragolpe Instintivo"],
  extra: ["Movement", "Improvisação Extraordinária"],
};
const SYSTEMS = {
  maneuver: { cost: 0, roll: "6d", gain: { r1: 0, r2: 0, r3: 1, r4: 1, r5: 1, r6: 2 } },
  strike: { cost: 0, roll: "2d+1", sdl: 3, targets: 1, range: "short", damage: "Physical" },
  achievement: { cost: 0, roll: "1d", sdl: 4, effect: "The goal gains progress." },
  power: { cost: 0, effect: "Recover one Focus die." },
  boost: { cost: 1, actionTypes: ["strike", "maneuver"], effect: "Roll one more die." },
  reaction: { cost: 2, trigger: "An enemy strikes an ally.", effect: "Take the strike instead." },
  extra: { cost: 0, effect: "Move to an adjacent zone.", additionalEffect: "" },
};

/**
 * What the template draws.
 * @param {(key: string, data?: object) => string} say
 * @param {Map<string, number>} changes  What the buttons added, by sample.
 * @param {Record<string, string>} open  The open tab of each strip.
 */
export function samples(say, changes, open) {
  const word = (key, data) => say(`ANIMAPRIME.Gallery.${key}`, data);
  const card = (key, data) => say(`ANIMAPRIME.Card.${key}`, data);
  const now = (id, value) => value + (changes.get(id) ?? 0);
  // Each button gets a name of its own, so that focus returns to the one pressed.
  const sample = (id, it, caption = "") => {
    const track = it.track ?? it;
    for (const button of [track.less, track.more, ...(track.circles ?? [])]) if (button?.name) button.name += `.${id}`;
    return { id, caption, it };
  };

  const pool = (id, kind, value, { max, canEdit = true, caption } = {}) =>
    sample(id, parts.poolCounter({ pool: kind, value: now(id, value), max, canEdit }, say), caption);
  const pools = [
    pool("p1", "focus", 0, { max: 2 }),
    pool("p2", "focus", 1, { max: 2 }),
    pool("p3", "focus", 2, { max: 2 }),
    pool("p4", "focus", 3, { max: 2, caption: word("AboveMax") }),
    pool("p5", "strike", 0),
    pool("p6", "strike", 3),
    pool("p7", "charge", 12),
    pool("p8", "threat", 128),
    pool("p9", "focus", 4, { max: 9 }),
    pool("p10", "charge", 4, { max: 10, caption: say("TYPES.Actor.vehicle") }),
    pool("p11", "focus", 1, { max: 2, canEdit: false, caption: word("ReadOnly") }),
    pool("p12", "threat", 1, { canEdit: false, caption: word("ReadOnly") }),
  ];
  const rerolls = [pool("r1", "rerolls", 2), pool("r2", "rerolls", 0, { canEdit: false, caption: word("ReadOnly") })];

  const track = (id, wounds, max, { canEdit = true, defense = 4 } = {}) =>
    parts.woundTrack({ wounds: now(id, wounds), max, defense, canEdit }, say);
  const wounds = [
    [0, 2],
    [3, 5],
    [2, 6],
    [6, 6],
    [5, 8],
    [3, 12],
  ];
  const tracks = [true, false].flatMap((canEdit) =>
    wounds.map(([taken, max], i) => {
      const id = `w${i}${canEdit}`;
      return sample(id, track(id, taken, max, { canEdit }), canEdit ? "" : word("ReadOnly"));
    }),
  );
  const portraits = [
    ["f1", 2],
    ["f2", 6],
  ].map(([id, taken]) =>
    sample(id, { img: "icons/svg/mystery-man.svg", name: "Iara Montenegro", track: track(id, taken, 6) }),
  );

  const enemy = (threat, taken) => parts.readouts({ threat, defense: 10, wounds: taken, isFallen: taken === 6 }, say);
  const enemies = [
    [0, 0],
    [2, 1],
    [5, 3],
    [8, 4],
    [10, 5],
    [13, 6],
  ].map(([threat, taken]) => enemy(threat, taken));

  const condition = ({ id, icon }, strength = null, isHostileToReader = false, time = null) =>
    parts.conditionChip({ id, strength, icon: assetPath(`icons/${icon}`), time, isHostileToReader }, say);
  const shielded = CONDITIONS.find(({ id }) => id === "shielded");
  const count = (id, kind, value, { name, canEdit = true, isHostileToReader } = {}) =>
    sample(id, parts.countChip({ kind, value: now(id, value), name, canEdit, isHostileToReader }, say));
  const counts = (isHostileToReader) => [
    count("c1", "edge", 2, { isHostileToReader }),
    count("c2", "guard", 1, { isHostileToReader }),
    count("c3", "counter", 3, { name: "Fury", isHostileToReader }),
    count("c4", "boost", 1, { name: "Encantamento Potencializador", canEdit: false, isHostileToReader }),
  ];
  const chips = [
    ...CONDITIONS.map((each, i) => ({ id: `s${i}`, it: condition(each) })),
    { id: "s", it: condition(shielded, 4, false, { kind: "rounds", count: 2 }) },
    ...counts(false),
  ];
  const hostileChips = [condition(shielded, 4, true, { kind: "turns", count: 1 }), ...counts(true).map(({ it }) => it)];

  const action = (id, type, long, extra = {}) =>
    parts.actionCard(
      {
        id,
        type,
        name: NAMES[type][long ? 1 : 0],
        img: DEFAULT_ITEM_ICONS[type],
        ...extra,
        system: { description: long ? LONG : SHORT, ...SYSTEMS[type], ...extra.system },
      },
      say,
    );
  const five = { cost: 2, roll: "10d+2", targets: 99, range: "long" };
  const cards = [
    ...Object.keys(SYSTEMS).flatMap((type) => [
      action(`${type}1`, type, false),
      action(`${type}2`, type, true, type === "strike" ? { system: five } : {}),
    ]),
    action("gear", "strike", false, { isScripted: true, canOpen: true }),
    action("short", "strike", true, {
      system: { cost: 3 },
      isUsable: false,
      isCostShort: true,
      reason: say("ANIMAPRIME.Refusal.Charge", { cost: 3, held: 1 }),
    }),
    action("blocked", "achievement", false, { isUsable: false, reason: say("ANIMAPRIME.Target.none") }),
    action("changed", "strike", false, { system: { cost: 3 }, changed: { cost: 1, roll: "3d+1" } }),
  ];

  // The two greys side by side: an extra and a card that cannot be used.
  const compare = [
    action("plain", "extra", false),
    action("unable", "strike", false, { isUsable: false, reason: say("ANIMAPRIME.Target.none") }),
  ];

  const die = (kind, face, result, voidedBy) => ({
    kind,
    face: String(face),
    result,
    label: card("DieLabel", {
      name: card(`Die.${kind}`),
      words: voidedBy ? card(`VoidedBy.${voidedBy}`) : card(`DieResult.${result}`),
    }),
  });
  const view = (dice, type, isCancelled) => dice.map((each) => parts.dieView({ ...each, type, isCancelled }));
  const rolled = ["ability", "strike", "focus", "threat", "progress", "bonus", "edge", "condition"].map((kind) => ({
    caption: card(`Die.${kind}`),
    dice: view(
      [
        die(kind, 2, "none"),
        die(kind, 5, "success"),
        die(kind, 6, "success"),
        die(kind, 5, "voided", "weakened"),
        die(kind, "×3", "voided", "resistance"),
      ],
      kind === "ability" ? "skill" : "strike",
    ),
  }));
  const maneuver = ["base", "reckless", "quickened", "supported", "bonus", "edge"].map((kind) => ({
    caption: card(`Die.${kind}`),
    dice: view(
      [die(kind, 1, "none"), die(kind, 4, "strike"), die(kind, 6, "charge"), die(kind, 4, "voided", "dazed")],
      "maneuver",
    ),
  }));
  const luck = { caption: card("Die.luck"), dice: view([die("luck", 2, "negative"), die("luck", 5, "positive")]) };
  const diceRows = [...rolled, luck, ...maneuver];

  const section = (dice, type, result, tone, more = {}) => ({
    dice: view(dice, type, tone === "cancelled"),
    legend: parts.diceLegend(dice, say),
    result: { tone, text: result },
    ...more,
  });
  const frame = (speaker, type, name, sections, more = {}) =>
    parts.chatFrame({
      speaker,
      when: "2 min",
      img: rollPicture(type, DEFAULT_ITEM_ICONS[type]),
      kind: say(`TYPES.ChatMessage.${type}`),
      name,
      sections,
      ...more,
    });
  const joined = (left, right) => card("Joined", { left, right });
  const successes = (count, right) => joined(card("Successes.other", { count }), right);
  const trait = (faces, difficulty, outcome, tone) => {
    const count = faces.filter((face) => face >= difficulty).length;
    const words = card(`SkillOutcome.${outcome}`);
    const dice = faces.map((face) => die("ability", face, face >= difficulty ? "success" : "none"));
    const text = count ? successes(count, words) : words;
    return frame("Iara Montenegro", "skill", "Medicina e Primeiros Socorros", [section(dice, "skill", text, tone)], {
      note: card(`SkillDifficulty.${difficulty}`),
    });
  };
  const luckFrame = (face, outcome, tone) =>
    frame("Bento Aquino", "luck", say("TYPES.ChatMessage.luck"), [
      section([die("luck", face, outcome)], "luck", card(`LuckOutcome.${outcome}`), tone),
    ]);
  const target = "Sentinela de Ferro";
  const mixed = [
    die("ability", 5, "success"),
    die("ability", 3, "none"),
    die("ability", 6, "success"),
    die("strike", 4, "success"),
    die("strike", 2, "none"),
    die("focus", 6, "success"),
    die("threat", 1, "none"),
    die("ability", 5, "voided", "weakened"),
    die("strike", "×2", "voided", "guard"),
  ];
  const strike = (more) => frame("Iara Montenegro", "strike", NAMES.strike[1], more);
  const threat = successes(3, card("Threat", { count: 2 }));
  const hit = successes(4, card("Hit"));
  const chats = [
    trait([4, 3, 3, 1], 6, "failure", "failure"),
    trait([6, 2], 4, "partial", "partial"),
    trait([6, 6, 5, 3], 3, "success", "success"),
    trait([6, 6, 6, 4], 3, "critical", "critical"),
    luckFrame(2, "negative", "failure"),
    luckFrame(5, "positive", "success"),
    strike([
      section(mixed, "strike", threat, "partial", {
        title: target,
        facts: [card("Lost.weakened.one", { count: 1 }), card("Lost.guard.other", { count: 2 })],
      }),
    ]),
    strike([
      section(mixed.slice(0, 4), "strike", hit, "success", {
        title: "Bento Aquino",
      }),
      section(mixed.slice(3, 7), "strike", successes(5, card("HitSeveral")), "success", { title: target }),
      section(mixed.slice(0, 4), "strike", hit, "success", { title: "Vigia da Ponte", isFolded: true }),
    ]),
    frame("Bento Aquino", "maneuver", NAMES.maneuver[1], [
      section(
        [die("base", 1, "none"), die("base", 4, "strike"), die("base", 6, "charge"), die("reckless", 3, "strike")],
        "maneuver",
        joined(card("GainStrike.other", { count: 2 }), card("GainCharge.one", { count: 1 })),
        "success",
      ),
    ]),
    {
      ...strike([section(mixed.slice(0, 7), "strike", threat, "partial")]),
      waiting: {
        text: card("State.pending"),
        actions: [
          { action: "rollAgain", label: card("Action.reroll", { left: 2 }) },
          { action: "accept", label: card("Action.commit"), isMain: true },
        ],
      },
    },
    {
      ...strike([section(mixed.slice(0, 7), "strike", card("State.cancelled"), "cancelled", { title: target })]),
      isCancelled: true,
    },
    frame("Iara Montenegro", "action", NAMES.power[1], [], {
      img: DEFAULT_ITEM_ICONS.power,
      kind: say("TYPES.Item.power"),
      texts: LONG.split("\n"),
      aimed: card("Aimed.one", { names: target }),
    }),
  ];

  const button = (key, more) => ({ action: "sample", label: word(key), ...more });
  const buttons = [
    button("Teal"),
    button("Gold", { isMain: true }),
    button("Disabled", { isDisabled: true }),
    button("LongLabel"),
    { action: "sample", label: say("ANIMAPRIME.Delete.Title.card"), isDanger: true },
  ];
  const strip = (group, keys) =>
    parts.tabStrip(
      keys.map((key) => ({ id: key, label: word(key), isActive: (open[group] ?? keys[0]) === key })),
      group,
    );
  const strips = [
    strip("two", ["CharacterActions", "BasicActions"]),
    strip("four", ["CharacterActions", "BasicActions", "Reactions", "Notes"]),
    strip("long", ["LongTab", "Notes"]),
  ];
  const choice = {
    ...{ action: "sample", label: say("ANIMAPRIME.Sheet.Side.Label") },
    options: ["friendly", "hostile"].map((value, i) => ({
      ...{ value, label: say(`ANIMAPRIME.Sheet.Side.${value}`), isPressed: !i },
    })),
  };
  const surfaces = ["paper", "plain"].map((id) => ({
    id,
    title: word(id === "paper" ? "Paper" : "Plain"),
    buttons: buttons.slice(0, 3),
    tabs: strip(id, ["CharacterActions", "BasicActions"]),
    chips: [{ id: `${id}a`, it: condition(shielded) }, count(`${id}b`, "edge", 2)],
    pools: [pool(`${id}c`, "focus", 1, { max: 2 }), pool(`${id}d`, "rerolls", 2)],
    dice: rolled[0].dice,
    enemy: enemy(5, 3),
    card: action(id, "extra", false),
  }));

  const titles = ["Pools", "Wounds", "Readouts", "Chips", "Hostile", "Cards", "Dice", "Chat", "Controls", "Surfaces"];
  return {
    titles: Object.fromEntries(titles.map((key) => [key, word(key)])),
    ...{ pools, rerolls, tracks, portraits, enemies, chips, hostileChips },
    ...{ cards, compare, narrowCard: action("narrow", "strike", true, { system: five }) },
    ...{ diceRows, chats, buttons, strips, choice, surfaces },
    pair: [button("LongLabel"), button("Gold", { isMain: true })],
  };
}

export class Gallery extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "animaprime-gallery",
    tag: "form",
    classes: ["animaprime", "gallery"],
    position: { width: 1024, height: 736 },
    window: { title: "ANIMAPRIME.Gallery.Title", resizable: true },
    actions: { stepPool: Gallery.#step, stepWound: Gallery.#step, stepCount: Gallery.#step },
  };

  static PARTS = {
    body: { template: templatePath("gallery/gallery.hbs"), scrollable: [""] },
  };

  #changes = new Map();

  /** @this {Gallery} */
  static #step(event, target) {
    if (parts.isOff(target)) return null;
    const id = target.closest("[data-sample]")?.dataset.sample;
    this.#changes.set(id, (this.#changes.get(id) ?? 0) + Number(target.dataset.by));
    return this.render();
  }

  /** @inheritDoc */
  async _preFirstRender(context, options) {
    await super._preFirstRender(context, options);
    // With the styles of what opens in a chat card.
    await Promise.all([parts.loadComponents(), loadWindow("chat-card")]);
  }

  /** @inheritDoc */
  async _prepareContext() {
    const say = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
    return samples(say, this.#changes, this.tabGroups);
  }
}
