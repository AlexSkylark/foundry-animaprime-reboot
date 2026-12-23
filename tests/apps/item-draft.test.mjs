import { beforeEach, describe, expect, it } from "vitest";
import { Draft, read, textOf, understood } from "../../src/apps/item-draft.mjs";
import { fieldAtOf, makeItem } from "./item-models.mjs";

let item;
let draft;
const stored = (path, value) => (path === "name" ? (item._source.name = value) : (item._source.system[path] = value));

beforeEach(() => {
  item = makeItem("strike", { name: "Slash", system: { roll: "2d", description: "One\r\nTwo" } });
  draft = new Draft((path) => read(item._source, path), fieldAtOf(item));
});

describe("what a typed value means", () => {
  const meant = (path, typed) => understood(path, typed, fieldAtOf(item)(path));

  it.each([
    ["system.cost", " 3 ", 3],
    ["system.cost", "0", 0],
    ["system.useLimit.times", "", null],
    ["system.useLimit.times", "2", 2],
    ["system.roll", " 2d+1 ", "2d+1"],
    ["system.damage", " fire ", "fire"],
    ["system.damage", "", ""],
    ["system.basic", true, true],
    ["name", " Slash ", "Slash"],
  ])("%s: %j is %j", (path, typed, value) => expect(meant(path, typed)).toEqual({ value }));

  it.each([
    ["system.cost", "", "Number"],
    ["system.cost", "-1", "Number"],
    ["system.cost", "1.5", "Number"],
    ["system.cost", "two", "Number"],
    ["system.cost", "1e3", "Number"],
    ["system.cost", "9999999", "Number"],
    ["system.targets", "0", "Number"],
    ["system.useLimit.times", "0", "NumberOrNone"],
    ["system.roll", "", "Roll"],
    ["system.roll", "2x", "Roll"],
    ["name", "  ", "Name"],
  ])("%s: %j is told as %s", (path, typed, key) => expect(meant(path, typed).problem.key).toBe(key));

  it("says from which number on", () => {
    expect(meant("system.targets", "0").problem.data).toEqual({ least: 1 });
    expect(meant("system.cost", "x").problem.data).toEqual({ least: 0 });
  });
});

describe("a draft", () => {
  it("stores only what differs", () => {
    draft.type("system.cost", "2");
    draft.type("system.roll", "2d ");
    draft.type("system.damage", "fire");
    draft.type("system.damage", "physical");
    expect(draft.changes()).toEqual({ "system.cost": 2 });
    expect(draft.isDirty).toBe(true);
    draft.type("system.cost", "0");
    expect(draft.isDirty).toBe(false);
  });

  it("takes the line breaks of a page for those that are stored", () => {
    draft.type("system.description", "One\nTwo!");
    expect(draft.isDirty).toBe(true);
    draft.type("system.description", textOf("One\r\nTwo"));
    expect(draft.isDirty).toBe(false);
  });

  it("does not store what is wrong, and tells it once the field is left", () => {
    draft.type("system.cost", "1x");
    expect(draft.changes()).toEqual({});
    expect([draft.isDirty, draft.wrong]).toEqual([true, ["system.cost"]]);
    expect(draft.state("system.cost")).toMatchObject({ typed: "1x", problem: null });
    draft.tell("system.cost");
    expect(draft.state("system.cost").problem.key).toBe("Number");
    // Wrong again after it was right: again not before the field is left.
    draft.type("system.cost", "1");
    draft.type("system.cost", "1x");
    expect(draft.state("system.cost").problem).toBeNull();
    // Meanwhile the card is shown with what is stored.
    expect(draft.applied(item._source).system.cost).toBe(0);
  });

  it("tells what is stored and wrong", () => {
    stored("roll", "two dice");
    expect(draft.state("system.roll").problem.key).toBe("Roll");
    expect(draft.isDirty).toBe(false);
  });

  it("keeps what somebody else changes in another field", () => {
    draft.type("system.cost", "2");
    stored("damage", "fire");
    expect(draft.state("system.damage")).toMatchObject({ typed: "fire", isOverwriting: false });
    expect(draft.changes()).toEqual({ "system.cost": 2 });
    expect(draft.applied(item._source).system).toMatchObject({ cost: 2, damage: "fire" });
  });

  it("tells when somebody else has changed the same field, and can take theirs", () => {
    draft.type("system.cost", "2");
    draft.type("system.cost", "3");
    expect(draft.state("system.cost").isOverwriting).toBe(false);
    stored("cost", 5);
    expect(draft.state("system.cost")).toMatchObject({ typed: "3", isOverwriting: true, stored: 5 });
    draft.type("system.cost", "4");
    expect(draft.state("system.cost").isOverwriting).toBe(true);
    draft.forget("system.cost");
    expect(draft.state("system.cost")).toMatchObject({ typed: 5, isOverwriting: false });
  });

  it("has nothing to tell when both wrote the same", () => {
    draft.type("system.cost", "2");
    stored("cost", 2);
    expect(draft.state("system.cost").isOverwriting).toBe(false);
    expect(draft.isDirty).toBe(false);
  });

  it("shows but does not store what the model has no field for", () => {
    draft.type("system.unknown", { moment: "rarely" });
    expect(draft.applied(item._source).system.unknown).toEqual({ moment: "rarely" });
    expect(draft.changes()).toEqual({});
    expect(draft.isDirty).toBe(false);
  });

  it("leaves the document as it is", () => {
    const before = JSON.stringify(item._source);
    draft.type("system.useLimit.times", "3");
    expect(draft.applied(item._source).system.useLimit).toEqual({ times: 3, per: "fight" });
    expect(JSON.stringify(item._source)).toBe(before);
  });
});
