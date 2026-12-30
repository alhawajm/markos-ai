import { it, expect } from "vitest";
import { campaignNextStep } from "@markos/shared-types";

it("resumes the draft in this week first and never treats a published item as a new idea", () => {
  const t = (en: string) => en;
  const ideas = [0, 1].map((actionIndex) => ({
    week: 2,
    actionIndex,
    day: 8 + actionIndex,
    title: "Idea",
    contentType: "REEL" as const,
    description: "Show the process",
    goal: "Awareness",
    contentPillar: "Story"
  }));
  const item = { campaignWeek: 2, campaignActionIndex: 1, status: "DRAFT" as const, id: "x" };
  expect(campaignNextStep(ideas, [item], t).next?.actionIndex).toBe(1);
  expect(campaignNextStep(ideas, [{ ...item, campaignWeek: 1 }], t).next?.actionIndex).toBe(0);
  const done = ideas.map(({ actionIndex }) => ({ ...item, status: "PUBLISHED" as const, campaignActionIndex: actionIndex }));
  expect(campaignNextStep(ideas, done, t).next).toBeUndefined();
  expect(campaignNextStep(ideas, [...done.slice(0, 1), { ...item, status: "FAILED" }], t).status).toContain("failed");
});
