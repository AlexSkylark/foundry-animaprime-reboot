/** The dialog before an action. Plain, until WP-037 replaces it. */
import { templatePath } from "../config/constants.mjs";
import { SKILL_DIFFICULTIES } from "../rules/skill.mjs";
import { readOptions } from "./action-options.mjs";

/**
 * @param {import("./action-options.mjs").Options} options
 * @returns {Promise<object|null>} what was chosen, null when the player closed the dialog
 */
export async function chooseOptions(options) {
  const say = (key, data) => game.i18n.localize(key, data);
  const context = {
    ...options,
    isStrike: options.type === "strike",
    isSkill: options.type === "skill",
    costLabel: options.cost ? say("ANIMAPRIME.Action.Cost", { cost: options.cost }) : "",
    styles: options.styles.map(({ id, refusal }) => ({
      id,
      label: say(`ANIMAPRIME.Card.StyleName.${id}`),
      disabled: Boolean(refusal),
      hint: refusal ? say(refusal.key, refusal.data) : "",
    })),
    difficulties: Object.values(SKILL_DIFFICULTIES).map((value) => ({
      value,
      label: say(`ANIMAPRIME.Card.SkillDifficulty.${value}`),
    })),
  };
  const html = await foundry.applications.handlebars.renderTemplate(
    templatePath("dialogs/action-options.hbs"),
    context,
  );
  // As an element, because Foundry would clean a string and could drop fields.
  const content = document.createElement("div");
  content.append(foundry.utils.parseHTML(html));
  const form = await foundry.applications.api.DialogV2.input({
    window: { title: options.name },
    content,
    ok: { label: "ANIMAPRIME.Action.Use" },
  });
  return form && readOptions(options, form);
}
