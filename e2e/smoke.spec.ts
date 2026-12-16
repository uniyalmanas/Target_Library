import { test, expect } from "@playwright/test";

test.describe("LibraryOS Production Smoke Suite", () => {
  test("GET /api/health returns ok", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
    expect(body.database?.ok).toBe(true);
  });

  test("Landing page renders without errors", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/LibraryOS/i);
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
});
