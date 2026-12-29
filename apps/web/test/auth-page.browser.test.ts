import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium, type Browser, type Page, type Route } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { accountPolicyVersion } from "@markos/validation";

const baseUrl = process.env.SETTINGS_BROWSER_BASE_URL;
if (!baseUrl) throw new Error("SETTINGS_BROWSER_BASE_URL is required for rendered authentication tests");

const screenshotDir = process.env.MARKOS_UI_SCREENSHOT_DIR;
let browser: Browser;

const unverifiedSession = authSession(false);
const verifiedSession = authSession(true);

describe("rendered Sunlit authentication", () => {
  beforeAll(async () => {
    browser = await chromium.launch({
      ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}),
      headless: true
    });

    if (screenshotDir) await mkdir(screenshotDir, { recursive: true });
  });

  afterAll(async () => {
    await browser?.close();
  });

  it("registers, requests verification, verifies the token, and resumes onboarding", async () => {
    const context = await browser.newContext({ viewport: { height: 768, width: 1366 } });
    const page = await context.newPage();
    const requests: Array<{ body: unknown; path: string }> = [];

    await mockApi(page, async (route, pathname) => {
      requests.push({ body: route.request().postDataJSON(), path: pathname });

      if (pathname === "/v1/auth/register") return route.fulfill(json(unverifiedSession, 201));
      if (pathname === "/v1/auth/verification/request") {
        return route.fulfill(
          json({
            alreadyVerified: false,
            email: unverifiedSession.user.email,
            expiresAt: "2026-08-12T11:00:00.000Z",
            verificationToken: "local-verification-token-1234567890"
          })
        );
      }
      if (pathname === "/v1/auth/verify-email") {
        return route.fulfill(json({ email: verifiedSession.user.email, isVerified: true }));
      }
      if (pathname === "/v1/auth/refresh") return route.fulfill(json(verifiedSession));
      if (pathname === "/v1/onboarding") {
        return route.fulfill(json(emptyOnboardingState()));
      }

      if (pathname === "/v1/onboarding") return route.fulfill(json({ status: "COMPLETE", businessProfile: { status: "APPROVED" } }));
      return route.fulfill(json([]));
    });

    await page.goto(`${baseUrl}/en/signup`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { level: 1, name: "Create your account" }).waitFor();

    await expect(page.locator('[data-auth-page="signup"]').getAttribute("dir")).resolves.toBe("ltr");
    await expect(page.locator('[data-auth-page="signup"]').evaluate((element) => getComputedStyle(element).colorScheme)).resolves.toBe("light");
    await expect(page.getByRole("complementary", { name: "Static preview of a populated MARKOS calendar" }).isVisible()).resolves.toBe(true);
    await expect(page.getByRole("group", { name: "Choose language" }).isVisible()).resolves.toBe(true);
    await expect(noVerticalOverflow(page)).resolves.toBe(true);
    await expect(page.getByRole("link", { name: "Terms of Service" }).first().getAttribute("href")).resolves.toBe("/en/terms");
    await expect(page.getByRole("button", { name: /Google|Apple/i }).count()).resolves.toBe(0);
    await expect(page.getByRole("button", { name: "Create account", exact: true }).isEnabled()).resolves.toBe(true);
    await page.getByRole("checkbox").check();

    await page.getByLabel("Full name").fill("Mariam Ali");
    await page.getByLabel("Email").fill(unverifiedSession.user.email);
    await page.locator('input[autocomplete="new-password"]').fill("a-secure-passphrase");
    await page.getByRole("button", { name: "Create account" }).click();

    await page.waitForURL(/\/en\/verify\?email=mariam%40example\.com$/);
    await page.getByRole("heading", { level: 1, name: "Check your email" }).waitFor();
    await page.getByRole("button", { name: "Verify locally", exact: true }).click();
    await page.getByRole("button", { name: "Continue setup", exact: true }).click();
    await page.waitForURL(/\/en\/onboarding$/);

    expect(requests.find((request) => request.path === "/v1/auth/register")?.body).toEqual({
      email: "mariam@example.com",
      fullName: "Mariam Ali",
      locale: "en",
      password: "a-secure-passphrase",
      acceptedTerms: true,
      policyVersion: accountPolicyVersion
    });
    expect(requests.find((request) => request.path === "/v1/auth/verification/request")?.body).toEqual({ email: "mariam@example.com", locale: "en" });
    expect(requests.find((request) => request.path === "/v1/auth/verify-email")?.body).toEqual({ token: "local-verification-token-1234567890" });
    await expect(noHorizontalOverflow(page)).resolves.toBe(true);
    await saveScreenshot(page, "auth-onboarding-en-desktop");
    await context.close();
  }, 90_000);

  it("logs a verified user into the canonical app route", async () => {
    const context = await browser.newContext({ viewport: { height: 900, width: 1440 } });
    const page = await context.newPage();
    let loginBody: unknown;

    await mockApi(page, async (route, pathname) => {
      if (pathname === "/v1/auth/login") {
        loginBody = route.request().postDataJSON();
        return route.fulfill(json(verifiedSession));
      }
      if (pathname === "/v1/auth/refresh") return route.fulfill(json(verifiedSession));
      if (pathname === "/v1/onboarding") return route.fulfill(json({ status: "COMPLETE", businessProfile: { status: "APPROVED" } }));
      return route.fulfill(json([]));
    });

    await page.goto(`${baseUrl}/en/login`, { waitUntil: "networkidle" });
    await expect(page.getByRole("button", { name: /Google|Apple/i }).count()).resolves.toBe(0);
    await expect(page.getByRole("button", { name: "Log in", exact: true }).isEnabled()).resolves.toBe(true);
    await expect(page.getByRole("complementary", { name: "Static preview of a populated MARKOS Insights dashboard" }).isVisible()).resolves.toBe(true);
    await expect(page.getByRole("img", { name: "Rising reach chart" }).isVisible()).resolves.toBe(true);
    await expect(page.getByRole("img", { name: "Reels 45%, carousels 35%, posts 20%" }).isVisible()).resolves.toBe(true);
    await expect(page.getByRole("group", { name: "Choose language" }).isVisible()).resolves.toBe(true);
    await page.getByLabel("Email").fill(verifiedSession.user.email);
    await page.locator('input[autocomplete="current-password"]').fill("a-secure-passphrase");
    await page.getByRole("button", { name: "Log in" }).click();
    await page.waitForURL(/\/en\/app$/);

    expect(loginBody).toEqual({ email: "mariam@example.com", password: "a-secure-passphrase" });
    await expect(noHorizontalOverflow(page)).resolves.toBe(true);
    await context.close();
  });

  it("reveals the optional MFA step only after the API requests it", async () => {
    const context = await browser.newContext({ viewport: { height: 900, width: 1440 } });
    const page = await context.newPage();
    const loginBodies: unknown[] = [];

    await mockApi(page, async (route, pathname) => {
      if (pathname === "/v1/auth/login") {
        const body = route.request().postDataJSON();
        loginBodies.push(body);
        if (!(body as { totpCode?: string }).totpCode) {
          return route.fulfill({
            body: JSON.stringify({ error: { code: "MFA_REQUIRED", message: "MFA is required" } }),
            contentType: "application/json",
            status: 401
          });
        }
        return route.fulfill(json(verifiedSession));
      }
      if (pathname === "/v1/auth/refresh") return route.fulfill(json(verifiedSession));
      if (pathname === "/v1/onboarding") return route.fulfill(json({ status: "COMPLETE", businessProfile: { status: "APPROVED" } }));
      return route.fulfill(json([]));
    });

    await page.goto(`${baseUrl}/en/login`, { waitUntil: "networkidle" });
    await page.getByLabel("Email").fill(verifiedSession.user.email);
    await page.locator('input[autocomplete="current-password"]').fill("a-secure-passphrase");
    await page.getByRole("button", { name: "Log in" }).click();

    const mfaCode = page.getByLabel("MFA code");
    const mfaStatus = page.getByRole("status");
    await mfaCode.waitFor();
    await mfaStatus.getByText(/6-digit code/).waitFor();
    await mfaCode.fill("123456");
    await page.getByRole("button", { name: "Log in" }).click();
    await page.waitForURL(/\/en\/app$/);

    expect(loginBodies).toEqual([
      { email: "mariam@example.com", password: "a-secure-passphrase" },
      { email: "mariam@example.com", password: "a-secure-passphrase", totpCode: "123456" }
    ]);
    await context.close();
  });

  it("confirms an email in a different browser without adopting its session, then continues in the signup tab", async () => {
    const original = await browser.newContext();
    const other = await browser.newContext();
    const page = await original.newPage();
    const link = await other.newPage();
    let verified = false;
    let otherRefreshes = 0;
    await mockApi(page, async (route, pathname) => {
      if (pathname === "/v1/auth/verification/request") return route.fulfill(json({ alreadyVerified: false, email: unverifiedSession.user.email }));
      if (pathname === "/v1/auth/refresh") return route.fulfill(json(verified ? verifiedSession : unverifiedSession));
      if (pathname === "/v1/onboarding") return route.fulfill(json(emptyOnboardingState()));
      return route.fulfill(json(null));
    });
    await link.addInitScript(() =>
      localStorage.setItem(
        "markos.session",
        JSON.stringify({ user: { id: "snacklab-owner", email: "other@example.com" }, workspace: { id: "snacklab", name: "SnackLab" }, roles: ["OWNER"] })
      )
    );
    await mockApi(link, async (route, pathname) => {
      if (pathname === "/v1/auth/verify-email") {
        verified = true;
        return route.fulfill(json({ email: verifiedSession.user.email, isVerified: true }));
      }
      if (pathname === "/v1/auth/refresh") {
        otherRefreshes++;
        return route.fulfill(json({ ...verifiedSession, user: { ...verifiedSession.user, email: "other@example.com" } }));
      }
      return route.fulfill(json(null));
    });
    try {
      await page.goto(baseUrl + "/en/verify?email=mariam%40example.com");
      await page.getByRole("button", { name: "I’ve verified my email", exact: true }).click();
      await page.getByText("Your email is not verified yet. Open the link in your email, then try again.").waitFor();
      await link.goto(baseUrl + "/en/verify?token=token-from-email-1234567890");
      await link.getByRole("heading", { name: "Email verified", exact: true }).waitFor();
      expect(new URL(link.url()).pathname).toBe("/en/verify");
      expect(new URL(link.url()).search).toBe("");
      expect(otherRefreshes).toBe(0);
      await link.getByText(/Return to the tab where you created/).waitFor();
      await page.bringToFront();
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await page.getByRole("button", { name: "Continue setup", exact: true }).waitFor();
      expect(new URL(page.url()).pathname).toBe("/en/verify");
      await page.getByRole("button", { name: "Continue setup", exact: true }).click();
      await page.waitForURL(/\/en\/onboarding$/);
      await page.getByRole("button", { name: "Tell me the basics" }).waitFor();
    } finally {
      await original.close();
      await other.close();
    }
  });

  it("does not continue verification under a different signed-in account", async () => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await mockApi(page, async (route, pathname) => {
      if (pathname === "/v1/auth/refresh")
        return route.fulfill(json({ ...verifiedSession, user: { ...verifiedSession.user, id: "other-user", email: "other@example.com" } }));
      return route.fulfill(json({ alreadyVerified: false }));
    });
    try {
      await page.goto(baseUrl + "/en/verify?email=mariam%40example.com");
      await page.getByRole("button", { name: "I’ve verified my email", exact: true }).click();
      await page
        .getByRole("alert")
        .getByText(/different account/)
        .waitFor();
      expect(new URL(page.url()).pathname).toBe("/en/verify");
    } finally {
      await context.close();
    }
  });

  it.each(["/en/app", "/en/app/content-studio", "/ar/app/calendar"])("blocks incomplete onboarding at direct app entry %s", async (path) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await mockApi(page, async (route, pathname) => {
      if (pathname === "/v1/auth/refresh") return route.fulfill(json(verifiedSession));
      if (pathname === "/v1/onboarding") return route.fulfill(json(emptyOnboardingState()));
      return route.fulfill(json(null));
    });
    try {
      await page.goto(baseUrl + path);
      await page.waitForURL(new RegExp("/" + path.split("/")[1] + "/onboarding$"));
      expect(await page.locator("[data-app-sidebar]").count()).toBe(0);
    } finally {
      await context.close();
    }
  });

  it("holds app entry on a failed readiness check and allows retry", async () => {
    const context = await browser.newContext();
    const page = await context.newPage();
    let failed = true;
    await mockApi(page, async (route, pathname) => {
      if (pathname === "/v1/auth/refresh") return route.fulfill(json(verifiedSession));
      if (pathname === "/v1/onboarding")
        return route.fulfill(
          failed
            ? { status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: "UNAVAILABLE", message: "Please retry" } }) }
            : json(emptyOnboardingState())
        );
      return route.fulfill(json(null));
    });
    try {
      await page.goto(baseUrl + "/en/app");
      await page.getByRole("heading", { name: "Could not open MARKOS" }).waitFor();
      expect(await page.locator("[data-app-sidebar]").count()).toBe(0);
      failed = false;
      await page.getByRole("button", { name: "Try again", exact: true }).click();
      await page.waitForURL(/\/en\/onboarding$/);
    } finally {
      await context.close();
    }
  });

  it.each([false, true])("blocks direct app access before email verification (signed out: %s)", async (signedOut) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    let knowledgeReads = 0;
    await mockApi(page, async (route, pathname) => {
      if (pathname === "/v1/auth/refresh")
        return route.fulfill(
          signedOut
            ? { status: 401, contentType: "application/json", body: JSON.stringify({ error: { code: "INVALID_REFRESH_TOKEN", message: "Sign in" } }) }
            : json(unverifiedSession)
        );
      if (pathname === "/v1/onboarding") knowledgeReads++;
      return route.fulfill(json({ alreadyVerified: false }));
    });
    try {
      await page.goto(baseUrl + "/en/app/calendar");
      await page.waitForURL(signedOut ? /\/en\/login/ : /\/en\/verify/);
      expect(knowledgeReads).toBe(0);
      expect(await page.locator("[data-app-sidebar]").count()).toBe(0);
    } finally {
      await context.close();
    }
  });

  it("keeps an expired verification link on a recoverable confirmation screen", async () => {
    const context = await browser.newContext();
    const page = await context.newPage();
    let refreshes = 0;
    await mockApi(page, async (route, pathname) => {
      if (pathname === "/v1/auth/refresh") refreshes++;
      return route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "EMAIL_VERIFICATION_INVALID", message: "Verification link is invalid or expired" } })
      });
    });
    try {
      await page.goto(baseUrl + "/ar/verify?token=expired-verification-token");
      await page.getByRole("alert").filter({ hasText: "رابط التحقق" }).waitFor();
      expect(new URL(page.url()).pathname).toBe("/ar/verify");
      expect(await page.getByRole("heading", { name: "تم تأكيد البريد الإلكتروني", exact: true }).count()).toBe(0);
      expect(refreshes).toBe(0);
      await page.getByRole("link", { name: /سجّل الدخول/ }).waitFor();
    } finally {
      await context.close();
    }
  });

  it("keeps recovery fields disabled until MARKOS can receive input", async () => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    try {
      const page = await context.newPage();
      for (const path of ["en/forgot-password", "ar/reset-password"]) {
        await page.goto(`${baseUrl}/${path}`, { waitUntil: "domcontentloaded" });
        await expect(page.locator("#recovery-email").isDisabled()).resolves.toBe(true);
        await expect(page.locator('form button[type="submit"]').isDisabled()).resolves.toBe(true);
      }
    } finally {
      await context.close();
    }
  });

  it("keeps recovery limitations honest and renders canonical legal pages", async () => {
    const context = await browser.newContext({ viewport: { height: 900, width: 1280 } });
    const page = await context.newPage();

    await page.goto(`${baseUrl}/en/login`, { waitUntil: "networkidle" });
    await page.getByRole("link", { name: "Forgot password?" }).click();
    await page.locator("#recovery-email").fill("account@example.com");
    await mockApi(page, async (route) =>
      route.fulfill(json({ challengeId: "e4a2ac69-14be-4e9c-9da8-456407c653dc", expiresAt: new Date(Date.now() + 600000).toISOString() }, 202))
    );
    await page.getByRole("button", { name: "Send recovery code" }).click();
    await page.getByLabel("Eight-digit code").waitFor();
    expect(page.url()).toBe(`${baseUrl}/en/forgot-password`);
    expect(await page.getByText("account@example.com", { exact: true }).isVisible()).toBe(true);

    await page.goto(`${baseUrl}/en/terms`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { level: 1, name: "The terms for using MARKOS" }).waitFor();
    await expect(page.getByText("Operated by Raedat Software Company W.L.L", { exact: true }).isVisible()).resolves.toBe(true);

    await page.goto(`${baseUrl}/ar/privacy`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { level: 1, name: "كيف يتعامل ماركوس مع المعلومات" }).waitFor();
    await expect(page.locator('[data-legal-document="privacy"]').getAttribute("dir")).resolves.toBe("rtl");
    await expect(noHorizontalOverflow(page)).resolves.toBe(true);
    await context.close();
  }, 60_000);
});

async function mockApi(page: Page, handler: (route: Route, pathname: string) => Promise<unknown>) {
  await page.route("**/v1/**", async (route) => {
    await handler(route, new URL(route.request().url()).pathname);
  });
}

function authSession(isVerified: boolean) {
  return {
    mfaVerified: true,
    mfaVerifiedUntil: Math.floor(Date.now() / 1000) + 3600,
    roles: ["OWNER"],
    tokens: { accessToken: isVerified ? "verified-access-token" : "unverified-access-token", expiresIn: 900 },
    user: { email: "mariam@example.com", fullName: "Mariam Ali", id: "user-mariam", isVerified, locale: "en" },
    workspace: { id: "workspace-mariam", name: "Mariam's Workspace", slug: "mariam-workspace" }
  };
}

function emptyOnboardingState() {
  const sections = {
    company: ["COMPANY"],
    story: ["STORY"],
    products: ["PRODUCTS"],
    audience: ["AUDIENCE"],
    competitors: ["COMPETITORS"],
    brand: ["TONE"],
    objectives: ["OBJECTIVES"]
  };
  return {
    status: "NOT_STARTED",
    onboardingScore: 0,
    readyForProfile: false,
    vaultScore: {
      score: 0,
      completedSections: [],
      missingSections: ["COMPANY", "STORY", "PRODUCTS", "AUDIENCE", "COMPETITORS", "BRAND", "TONE", "OBJECTIVES"],
      requiredSections: ["COMPANY", "STORY", "PRODUCTS", "AUDIENCE", "COMPETITORS", "BRAND", "TONE", "OBJECTIVES"],
      entryCount: 0
    },
    modules: Object.entries(sections).map(([module, moduleSections]) => ({ module, completed: false, skipped: false, sections: moduleSections })),
    businessProfile: { status: "NOT_GENERATED", interactionId: null, profile: null, updatedAt: null }
  };
}

function json(data: unknown, status = 200) {
  return { body: JSON.stringify({ data }), contentType: "application/json", status };
}

async function noHorizontalOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
}

async function noVerticalOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollHeight <= document.documentElement.clientHeight);
}

async function saveScreenshot(page: Page, name: string) {
  if (!screenshotDir) return;
  await page.screenshot({ fullPage: true, path: path.join(screenshotDir, `${name}.png`) });
}
