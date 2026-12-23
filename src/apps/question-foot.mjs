/**
 * The buttons of a window that asks something, as its template draws them. Pure, and a file of its own: beside the dialog of
 * an action, whoever deletes a card would load that dialog too.
 */

/** Cancel, and the one step forward. */
export const footOf = (label, say, { isDanger = false } = {}) => ({
  buttons: [
    { action: "cancel", label: say("ANIMAPRIME.Dialog.Cancel"), name: "cancel" },
    { isSubmit: true, isMain: !isDanger, isDanger, label, name: "answer" },
  ],
});
