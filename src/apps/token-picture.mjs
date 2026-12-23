const VIDEO = /\.(m4v|mp4|ogv|webm)(\?|$)/i;

/**
 * The picture by which players know a unit: its token's, not the portrait, which they may never have seen.
 *
 * `token.texture` is not asked: while Foundry fades from one picture to the next, for a second, it holds the old one. What is
 * stored, and what an active effect puts in its place, are new at once.
 * @param {{ token: TokenDocument|null, actor: Actor }} unit
 * @returns {string}  "" for a video.
 */
export function pictureOf({ token, actor }) {
  const src = token?.overrides?.texture?.src ?? token?._source.texture.src ?? actor?.img ?? "";
  return VIDEO.test(src) ? "" : src;
}
