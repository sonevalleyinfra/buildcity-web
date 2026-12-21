import path from "node:path";
import { test, expect } from "../fixtures.mjs";
import { OTP, REGION_NAME, STATE_DIR, customerPhone } from "../state.mjs";

// Letters and spaces only: the register form strips anything else.
const CUSTOMER_NAME = "Playwright Customer";

// One served district: the storefront settles on it by itself and never asks.
async function expectRegionWithoutPrompt(page) {
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("buildcity_region") || "{}").name))
    .toBe(REGION_NAME);
  await expect(page.getByRole("heading", { name: "Choose Delivery Location" })).toHaveCount(0);
}

test("customer registers, logs out and logs back in with OTP", async ({ page, context }) => {
  const phone = customerPhone();

  // First visit: with a single served district there is no delivery-location prompt.
  await page.goto("/register");
  await expectRegionWithoutPrompt(page);

  await page.getByPlaceholder("e.g. Ramesh Kumar").fill(CUSTOMER_NAME);
  await page.getByPlaceholder("10-digit mobile number").fill(phone);
  const registerOtpSent = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/v1/auth/otp/request");
  await page.getByRole("button", { name: /Send Verification OTP/ }).click();
  expect((await registerOtpSent).ok()).toBeTruthy();

  await page.getByPlaceholder("Enter 6-digit SMS OTP").fill(OTP);
  await page.getByRole("button", { name: /Verify OTP & Create Account/ }).click();

  const logout = page.getByRole("button", { name: "Logout" });
  await expect(page).toHaveURL(/\/$/);
  await expect(logout).toBeVisible();

  await logout.click();
  await expect(page).toHaveURL(/\/login/);
  await expect(logout).toBeHidden();

  await page.getByPlaceholder("Enter 10-digit mobile number").fill(phone);
  // Wait for the OTP to be stored before typing it: filling early races the request on a slow runner.
  const otpSent = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/v1/auth/otp/request");
  await page.getByRole("button", { name: "Continue with OTP" }).click();
  expect((await otpSent).ok()).toBeTruthy();
  await page.getByPlaceholder("Enter 6-digit OTP").fill(OTP);
  await page.getByRole("button", { name: "Verify & Login" }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("banner").getByText(CUSTOMER_NAME)).toBeVisible();
  await expect(logout).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("buildcity_token"))).toBeTruthy();

  await context.storageState({ path: path.join(STATE_DIR, "customer.json") });
});
