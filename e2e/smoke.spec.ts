import { test, expect } from "@playwright/test";

test.describe("KaroPadhai Production Smoke Suite", () => {
  test("GET /api/health returns ok", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
    expect(body.database?.ok).toBe(true);
  });

  test("Landing page renders without errors", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/KaroPadhai/i);
    await expect(page.locator("body")).toContainText(/Library/i);
  });

  test("Login page renders passcode and Google Owner options", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("button", { name: /Continue with Google/i })).toBeVisible();
    await expect(page.locator('input[type="password"]')).toBeVisible();
  });

  test("Signup page renders Google verification and registration form", async ({ page }) => {
    await page.goto("/signup");
    await expect(page.getByRole("heading", { name: /Register Your Library/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Continue with Google/i })).toBeVisible();
  });

  test("Demo library desk loads without login wall", async ({ page }) => {
    await page.goto("/l/demo-library");
    await expect(page).toHaveURL(/\/l\/demo-library/);
    await expect(page.locator("body")).not.toContainText(/Something went wrong/i);
  });

  test("Public library subdomain site renders cleanly on mobile (375px)", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/l/demo-library/site");
    await expect(page.locator("header")).toBeVisible();
    await page.getByRole("button", { name: /Toggle menu/i }).click();
    await expect(page.getByRole("link", { name: /Student Portal/i }).first()).toBeVisible();
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasOverflow).toBe(false);
  });
});
