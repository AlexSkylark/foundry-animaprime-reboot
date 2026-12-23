/**
 * Foundry's DialogV2 for a question to a user of the keyboard: `confirm` answers as soon as a button is pressed, and the
 * window closes later. Until it is gone the page takes no focus, as under a modal `<dialog>`.
 */
export function lateDialog(answer) {
  const button = {};
  const page = { body: {}, activeElement: button, isInert: false };
  Object.assign(button, { ownerDocument: page, focus: () => page.isInert || (page.activeElement = button) });
  const seen = { asked: [], page, button };
  seen.DialogV2 = {
    async confirm(config) {
      seen.asked.push(config);
      Object.assign(page, { isInert: true, activeElement: {} });
      let closing;
      const dialog = {
        close: () =>
          (closing ??= new Promise((done) => {
            setTimeout(() => done(Object.assign(page, { isInert: false, activeElement: page.body })), 20);
          })),
      };
      config.render?.({}, dialog);
      await Promise.resolve();
      queueMicrotask(dialog.close);
      return answer;
    },
  };
  return seen;
}
