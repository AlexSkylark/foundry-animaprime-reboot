/**
 * Asks yes or no with Foundry's own dialog, and answers once its window is gone. Foundry answers as soon as a button is
 * pressed and takes a quarter of a second to close; until then the page under a modal one takes no keyboard focus.
 * @param {{ yes: string, no?: string }} config  Keys of the two labels, for Foundry has these words only in the languages it
 *   comes in. The rest is that of `DialogV2.confirm`.
 * @returns {Promise<boolean>}
 */
export async function isSure({ yes, no = "ANIMAPRIME.Dialog.Cancel", ...config }) {
  let dialog;
  const answer = await foundry.applications.api.DialogV2.confirm({
    ...config,
    yes: { label: yes },
    no: { label: no },
    render: (_event, shown) => (dialog = shown),
  });
  // The second to close one waits for the first.
  await dialog?.close();
  return Boolean(answer);
}
