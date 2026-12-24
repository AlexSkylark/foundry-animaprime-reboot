import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";
import { footOf } from "../../src/apps/question-foot.mjs";
import { PATHS } from "../../src/apps/item-fields.mjs";

// A sheet and a question are a `<form>`, and a form gives its fields by name: `form.style` is the field of that name and no
// longer the style. Foundry then writes the place of the window into the field, and waits for ever for it to be gone. So no
// name in any template may be that of a property. Those of a form in Edge in December 2026, but for `on…` and constants:
const PROPERTIES = `
acceptCharset accessKey action activeViewTransition addEventListener after afterHTML afterHTMLUnsafe animate append
appendChild appendHTML appendHTMLUnsafe ariaActionsElements ariaActiveDescendantElement ariaAtomic ariaAutoComplete
ariaBrailleLabel ariaBrailleRoleDescription ariaBusy ariaChecked ariaColCount ariaColIndex ariaColIndexText
ariaColSpan ariaControlsElements ariaCurrent ariaDescribedByElements ariaDescription ariaDetailsElements ariaDisabled
ariaErrorMessageElements ariaExpanded ariaFlowToElements ariaHasPopup ariaHidden ariaInvalid ariaKeyShortcuts
ariaLabel ariaLabelledByElements ariaLevel ariaLive ariaModal ariaMultiLine ariaMultiSelectable ariaNotify
ariaOrientation ariaPlaceholder ariaPosInSet ariaPressed ariaReadOnly ariaRelevant ariaRequired ariaRoleDescription
ariaRowCount ariaRowIndex ariaRowIndexText ariaRowSpan ariaSelected ariaSetSize ariaSort ariaValueMax ariaValueMin
ariaValueNow ariaValueText assignedSlot attachInternals attachShadow attributeStyleMap attributes autocapitalize
autocomplete autocorrect autofocus baseURI before beforeHTML beforeHTMLUnsafe blur checkValidity checkVisibility
childElementCount childNodes children classList className click clientHeight clientLeft clientTop clientWidth
cloneNode closest compareDocumentPosition computedStyleMap constructor contains contentEditable currentCSSZoom
customElementRegistry dataset dir dispatchEvent draggable editContext elementTiming elements encoding enctype
enterKeyHint firstChild firstElementChild focus focusGroup focusGroupStart getAnimations getAttribute getAttributeNS
getAttributeNames getAttributeNode getAttributeNodeNS getBoundingClientRect getClientRects getElementsByClassName
getElementsByTagName getElementsByTagNameNS getHTML getRootNode hasAttribute hasAttributeNS hasAttributes
hasChildNodes hasOwnProperty hasPointerCapture hidden hidePopover id inert innerHTML innerText inputMode
insertAdjacentElement insertAdjacentHTML insertAdjacentText insertBefore isConnected isContentEditable
isDefaultNamespace isEqualNode isPrototypeOf isSameNode lang lastChild lastElementChild length localName
lookupNamespaceURI lookupPrefix matches method moveBefore name namespaceURI nextElementSibling nextSibling noValidate
nodeName nodeType nodeValue nonce normalize offsetHeight offsetLeft offsetParent offsetTop offsetWidth outerHTML
outerText ownerDocument parentElement parentNode part popover prefix prepend prependHTML prependHTMLUnsafe
previousElementSibling previousSibling propertyIsEnumerable pseudo querySelector querySelectorAll rel relList
releasePointerCapture remove removeAttribute removeAttributeNS removeAttributeNode removeChild removeEventListener
replaceChild replaceChildren replaceWith replaceWithHTML replaceWithHTMLUnsafe reportValidity requestFullscreen
requestPointerLock requestSubmit reset role scroll scrollBy scrollHeight scrollIntoView scrollIntoViewIfNeeded
scrollLeft scrollTo scrollTop scrollWidth setAttribute setAttributeNS setAttributeNode setAttributeNodeNS setHTML
setHTMLUnsafe setPointerCapture shadowRoot showPopover slot spellcheck startViewTransition streamAfterHTML
streamAfterHTMLUnsafe streamAppendHTML streamAppendHTMLUnsafe streamBeforeHTML streamBeforeHTMLUnsafe streamHTML
streamHTMLUnsafe streamPrependHTML streamPrependHTMLUnsafe streamReplaceWithHTML streamReplaceWithHTMLUnsafe style
submit tabIndex tagName target textContent title toLocaleString toString toggleAttribute togglePopover translate
valueOf virtualKeyboardPolicy webkitMatchesSelector webkitRequestFullScreen webkitRequestFullscreen when
writingSuggestions
`
  .trim()
  .split(/\s+/);

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const allIn = (folder, end) =>
  readdirSync(new URL(`../../${folder}`, import.meta.url), { recursive: true })
    .filter((file) => file.endsWith(end))
    .map((file) => [file.replaceAll("\\", "/"), read(`${folder}/${file}`)]);
/** The path of a document's name. Foundry's own sheets have a field of that name, and nobody asks a form for its own. */
const isBad = (name) => name !== "name" && PROPERTIES.includes(name);

/** Every `name` and `id` in the templates, with `*` for what is filled in. */
const inTemplates = allIn("templates", ".hbs").flatMap(([file, text]) =>
  Array.from(text.matchAll(/\s(name|id)="((?:\{\{[^}]*\}\}|[^"])*)"/g), ([, kind, value]) => ({
    ...{ file, kind, value, pattern: value.replace(/\{\{[^}]*\}\}/g, "*") },
  })),
);

it("gives no field and no button in a template the name of a property of the form", () => {
  expect(inTemplates.length).toBeGreaterThan(40);
  expect(inTemplates.filter(({ pattern }) => isBad(pattern))).toEqual([]);
  // What is filled in stands beside a sign that no property has, or comes from one of these.
  const filled = inTemplates.filter(({ pattern }) => /\*/.test(pattern) && !/[-.|]/.test(pattern));
  expect([...new Set(filled.map(({ file, value }) => `${file} ${value}`))].toSorted()).toEqual([
    ...["combat/band.hbs {{name}}", "combat/row.hbs {{name}}"],
    ...["components/button.hbs {{name}}", "components/step.hbs {{name}}", "components/wounds.hbs {{name}}"],
    ...["dialogs/ask.hbs {{check.name}}", "dialogs/ask.hbs {{name}}"],
    ...["items/cost.hbs {{amount.name}}", "items/cost.hbs {{as.name}}", "items/cost.hbs {{name}}"],
    ...["items/cost.hbs {{often.name}}", "items/fields.hbs {{path}}"],
  ]);
});

it("fills no such name in", () => {
  const given = allIn("src/apps", ".mjs").flatMap(([file, text]) =>
    Array.from(text.matchAll(/\bname: (?:"([^"]*)"|`([^`]*)`)/g), ([, whole, pattern]) => [file, whole ?? pattern]),
  );
  expect(given.map(([, name]) => name)).toEqual(expect.arrayContaining(["cancel", "finish", "stepWound.${i}"]));
  expect(given.filter(([, name]) => isBad(name))).toEqual([]);
  expect(
    footOf("", String)
      .buttons.map(({ name }) => name)
      .filter(isBad),
  ).toEqual([]);
  expect(PATHS.filter(isBad)).toEqual([]);
});
