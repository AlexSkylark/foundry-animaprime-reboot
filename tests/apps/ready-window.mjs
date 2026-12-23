/** Stands in for a window that the build has made, see windows.test.mjs. */
export const state = { fails: 0 };

export async function prepare(id) {
  state.opened = id;
  if (state.fails-- > 0) throw new Error("no template");
}

export class ReadySheet {
  async render() {
    return this;
  }
}
