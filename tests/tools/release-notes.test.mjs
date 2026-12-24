import { expect, it } from "vitest";
import { notesOf } from "../../tools/release-notes.mjs";

it("finds what the changelog says about one version", () => {
  const text =
    "# Changelog\n\n## Unreleased\n\n- soon\n\n## 1.2.0 — 2027-01-02\n\n### New\n\n- a\n\n## 1.2.0-rc1\n\n- b\n";
  expect(notesOf(text, "Unreleased")).toBe("- soon");
  expect(notesOf(text, "1.2.0")).toBe("### New\n\n- a");
  expect(notesOf(text, "1.2.0-rc1")).toBe("- b");
  expect(notesOf(text, "1.0.0")).toBeNull();
});
