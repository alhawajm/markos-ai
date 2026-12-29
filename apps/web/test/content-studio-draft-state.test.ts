import { describe, expect, it } from "vitest";
import { bahrainInputValue, plannedAtInputToIso, revisionNotice } from "../app/[locale]/_components/content-studio-draft-state";
describe("Create planned time", () => {
  it("round trips Bahrain time without depending on browser timezone", () => {
    expect(plannedAtInputToIso("2026-08-28T18:30")).toBe("2026-08-28T15:30:00.000Z");
    expect(bahrainInputValue("2026-08-28T15:30:00.000Z")).toBe("2026-08-28T18:30");
  });
  it("rejects malformed dates and keeps an absent date unset", () => {
    expect(plannedAtInputToIso("")).toBeNull();
    expect(() => plannedAtInputToIso("2026-02-31T18:30")).toThrow();
    expect(() => plannedAtInputToIso("tomorrow")).toThrow();
  });
});

it("explains stale posts in both languages without masking other failures", () => {
  const conflict = Object.assign(new Error("Conflict"), { code: "CONTENT_REVISION_CONFLICT" });
  expect(revisionNotice(conflict, "en")).toContain("review the latest version");
  expect(revisionNotice(conflict, "ar")).toContain("راجع آخر نسخة");
  expect(revisionNotice(new Error("Network"), "en")).toBeUndefined();
});
