/**
 * Temporary, deliberately plain sheets.
 *
 * Foundry no longer registers default Actor/Item sheets (13.341), so a system
 * without sheets cannot open its documents. These exist only so the skeleton is
 * usable for smoke tests; the real sheets are work packages WP-030 onward and
 * will follow the new visual identity (docs/visual-identity.md).
 */
import { templatePath } from "../config/constants.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2, ItemSheetV2 } = foundry.applications.sheets;

const placeholder = (Base) =>
  class extends HandlebarsApplicationMixin(Base) {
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
  };

export class PlaceholderActorSheet extends placeholder(ActorSheetV2) {}
export class PlaceholderItemSheet extends placeholder(ItemSheetV2) {}
