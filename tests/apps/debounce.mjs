/** `foundry.utils.debounce`: calls once, when nobody has asked for so long. */
export function debounce(act, delay) {
  let timer;
  return (...given) => {
    clearTimeout(timer);
    timer = setTimeout(() => act(...given), delay);
  };
}
