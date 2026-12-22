/**
 * A temporary, deliberately plain sheet for the types of actor whose real one is not built yet.
 *
 * Foundry no longer registers default Actor sheets (13.341), so a system without sheets cannot open its documents.
 */
import { templatePath } from "../config/constants.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

export class PlaceholderActorSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["animaprime", "placeholder-sheet"],
    position: { width: 420, height: "auto" },
    window: { resizable: true },
    form: { submitOnChange: true },
  };

  static PARTS = {
    body: { template: templatePath("placeholder/document-sheet.hbs") },
  };

  /** @inheritDoc */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const doc = this.document;
    return Object.assign(context, {
      name: doc.name,
      img: doc.img,
      typeLabel: game.i18n.localize(CONFIG[doc.documentName].typeLabels[doc.type] ?? doc.type),
      systemJson: JSON.stringify(doc.system.toObject(), null, 2),
    });
  }
}
