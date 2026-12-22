/** The dialog before an action. Plain, until WP-037 replaces it. */
import { templatePath } from "../config/constants.mjs";
import { SKILL_DIFFICULTIES } from "../rules/skill.mjs";
import { readOptions } from "./action-options.mjs";

const say = (key, data) => game.i18n.localize(key, data);

/**
 * @param {import("./action-options.mjs").Options} options
 * @param {(chosen: object) => import("../net/action-checks.mjs").Notice|null} [check]  Why these choices cannot be used.
 *   The dialog then stays open and says so.
 * @returns {Promise<object|null>} what was chosen, null when the player closed the dialog
 */
export async function chooseOptions(options, check = () => null) {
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
  const { DialogV2 } = foundry.applications.api;

  return new Promise((resolve, reject) => {
    // Not `DialogV2.input`, which answers and closes whatever was chosen.
    const dialog = new DialogV2({
      classes: ["animaprime", "action-dialog"],
      window: { title: options.name },
      position: { width: 400 },
      content,
      form: { closeOnSubmit: false },
      buttons: [
        {
          action: "ok",
          label: "ANIMAPRIME.Action.Use",
          icon: "fa-solid fa-check",
          default: true,
          callback: (_event, { form }) =>
            readOptions(options, new foundry.applications.ux.FormDataExtended(form).object),
        },
      ],
      async submit(chosen) {
        const refused = check(chosen);
        if (refused) return showRefusal(dialog, say(refused.key, refused.data));
        resolve(chosen);
        await dialog.close();
      },
    });
    // Foundry places a window when it is drawn and moved, not when the page gets lower.
    const stayInView = () => dialog.setPosition();
    window.addEventListener("resize", stayInView);
    dialog.addEventListener(
      "close",
      () => {
        window.removeEventListener("resize", stayInView);
        resolve(null);
      },
      { once: true },
    );
    dialog.render({ force: true }).catch(reject);
  });
}

/** Between the fields and the button, where it is in sight however far the fields are scrolled. */
function showRefusal(dialog, text) {
  const { element } = dialog;
  let line = element.querySelector(".action-dialog__refusal");
  if (!line) {
    line = document.createElement("p");
    line.className = "action-dialog__refusal";
    line.setAttribute("role", "alert");
    element.querySelector(".form-footer").before(line);
  }
  line.textContent = text;
  dialog.setPosition();
  // The button is disabled while Foundry submits and loses the focus, and Escape would no longer reach the dialog.
  (element.querySelector("input:invalid") ?? element.querySelector("input, select"))?.focus();
}
