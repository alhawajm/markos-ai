import { it, expect } from "vitest";
import { campaignLastDay, campaignNextStep, campaignShot, campaignHandoff } from "@markos/shared-types";
import { reviewDate, reviewRange } from "../app/[locale]/_components/campaign-review-model";

it("shows the last planned day instead of the exclusive database boundary", () => {
  const start = "2026-12-31T00:00:00.000Z";
  const end = "2027-01-07T00:00:00.000Z";
  expect(reviewRange("en", start, end)).toBe("31 Dec – 6 Jan");
  expect(reviewRange("ar", start, end)).toBe(`${reviewDate("ar", start)} – ${reviewDate("ar", "2027-01-06T00:00:00.000Z")}`);
  expect(campaignLastDay("2028-03-01T00:00:00.000Z").toISOString()).toBe("2028-02-29T00:00:00.000Z");
});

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

it("picks a flexible slot and identifies original shots without inferring asset availability", () => {
  const ideas = ["Film your first batch.", "التقط صورة للمنتج.", "Use the existing clip.", "No original footage needed."].map((description, actionIndex) => ({
    week: 1,
    actionIndex,
    day: actionIndex + 1,
    title: "Slot " + actionIndex,
    contentType: "REEL" as const,
    description,
    goal: "",
    contentPillar: ""
  }));
  const t = (en: string) => en;
  const step = campaignNextStep(ideas, [], t);
  expect(step.status).toBe("4 ideas to prepare · 1 post to photograph · 1 post to film · 2 Reels to start now");
  expect(step.next?.actionIndex).toBe(2);
  expect(campaignHandoff("campaign", step.next!, step.draftId, t)[0]).toEqual({ campaignId: "campaign", week: 1, actionIndex: 2 });
  const draft = { id: "draft", campaignWeek: 1, campaignActionIndex: 1, status: "IN_REVIEW" as const };
  const resume = campaignNextStep(ideas, [draft], t);
  expect(campaignHandoff("campaign", resume.next!, resume.draftId, t)[0]).toEqual({ contentItemId: "draft" });
  expect(campaignNextStep(ideas.slice(0, 2), [], (_, ar) => ar).status).toContain("فيديو");
  expect(campaignShot("لا تلتقط صورة جديدة. استخدم الفيديو المتاح")).toBeNull();
  expect(campaignShot("Record a sale and thank the customer.")).toBeNull();
  expect(campaignShot(null)).toBeNull();
  expect(campaignShot("Optional: record a short clip")).toBeNull();
  expect(campaignShot("صوّر مقطعًا للمخبز")).toBe("clip");
  expect(campaignShot("Use an original photo")).toBe("photo");
});
