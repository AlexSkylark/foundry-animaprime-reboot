/** Stands in for a window that the build has made, see windows.test.mjs. */
export const state = { fails: 0 };

export async function prepare() {
  state.opened = "the module";
  if (state.fails-- > 0) throw new Error("no template");
}

export class ReadySheet {
  static async prepare() {
    state.opened = "ReadySheet";
  }
  async render() {
    return this;
  }
}
