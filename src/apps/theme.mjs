/**
 * The base colour a user chose for our windows (visual-identity.md, "The base colour"). Everything that is made of the
 * petrol blue takes its hue and as much of its strength as leaves the text readable; how light a tone is stays, so a very
 * light or dark choice gives the same as a middle one. What a colour says something by stays: types of cards, pools,
 * wounds, threat, sides, results, and with them paper and gold.
 *
 * Loaded only when somebody has chosen another colour than the usual one.
 */

/** The tokens that are made of the base colour. */
export const THEMED = [
  ...["surface-base", "surface-panel", "selection", "disabled", "line-on-dark", "wound-empty", "pool-end"],
  ...["text-on-paper", "text-on-paper-muted", "text-on-dark-muted"],
  ...["fill-header", "fill-chat-title", "fill-selection", "fill-button", "fill-button-hover"],
].map((name) => `--ap-${name}`);

/** More than this and the dark grounds glow. */
const STRONGEST = 1.4;
/** The usual tones lie between green and blue. Around another colour that is too far apart: green would have olive buttons. */
const SPREAD = 0.35;

/** Hue in degrees and chroma of a colour "#rrggbb", in OKLCH. */
export function toneOf(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { hue: (Math.atan2(y, x) * 180) / Math.PI, chroma: Math.hypot(x, y) };
}

/** The colours in the value of a token, moved from around the usual colour to around the chosen one. */
export function tinted(value, chosen, usual) {
  const [to, from] = [toneOf(chosen), toneOf(usual)];
  const strength = Math.min(STRONGEST, to.chroma / from.chroma).toFixed(3);
  // `h` is the hue of the token.
  const hue = `calc(${to.hue.toFixed(1)} + (h - ${((from.hue + 360) % 360).toFixed(1)}) * ${SPREAD})`;
  return value.replace(/#[\da-f]{6}/gi, (hex) => `oklch(from ${hex} l calc(c * ${strength}) ${hue})`);
}

const ID = "animaprime-theme";

/** Paints every open page. @param {string} chosen  @param {string} usual */
export function paint(chosen, usual) {
  const pages = [document, ...Array.from(foundry.applications.detached.windows.values(), (one) => one.window.document)];
  for (const page of pages) page.getElementById(ID)?.remove();
  if (chosen === usual) return;
  // Without ours, they are as in tokens.css.
  const now = getComputedStyle(document.documentElement);
  const lines = THEMED.map((name) => `${name}: ${tinted(now.getPropertyValue(name), chosen, usual)};`);
  for (const page of pages) {
    const style = page.createElement("style");
    // Outside of all layers, so before the tokens.
    Object.assign(style, { id: ID, textContent: `:root { ${lines.join(" ")} }` });
    page.head.append(style);
  }
}
