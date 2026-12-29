// A shop signs itself up on a phone: each mistake is said at its field, the admin sees the address and approves the shop,
// and the shop signs in. Later it forgets its password and sets a new one. Back leads from each form to the sign-in.
import { randomInt } from "node:crypto";
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { ADMIN, REGION_NAME, apiFetch, partnerToken, passwordFor } from "../api.mjs";

const OTP = process.env.STAGING_OTP || "654321";
const PHONE = `10000${randomInt(10000, 100000)}`;
const SHOP = `Ghat Traders ${PHONE.slice(5)}`;
const ADDRESS = "Near Shiv Mandir, Lanka";
const FIRST = "Ghat-Shop#2027";
const SECOND = "Naya-Shop#2027";

let admin;

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  admin = await partnerToken(ADMIN);
});

test.beforeEach(async ({ context, page }) => {
  await context.route(/buildcity\.(cloud|in)/, (route) => route.abort()); // these tests stay on this machine
  await page.setViewportSize({ width: 360, height: 740 });
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/vendor/login");
});

const phoneField = (page) => page.getByPlaceholder("10-digit number");
const otpField = (page) => page.getByPlaceholder("Enter SMS OTP");
const button = (page, name) => page.getByRole("button", { name, exact: true });
const signIn = async (page, phone, password) => {
  await phoneField(page).fill(phone);
  await page.getByPlaceholder("Enter password").fill(password);
  await button(page, "Sign in").click();
};
const shopNow = async () => (await apiFetch("/api/v1/vendors", { token: admin })).json.find((v) => v.phone === PHONE);

test("sign-up: mistakes at their fields, then the request is sent and waits for approval", async ({ page }, info) => {
  await button(page, "Become a partner").click();
  await expect(page.getByRole("heading", { level: 1, name: "Become a BuildCity partner" })).toBeVisible();
  await expect(page).toHaveTitle("Become a BuildCity partner | BuildCity");

  const submit = button(page, "Register as partner");
  await submit.click();
  await expect(page.getByLabel("Shop name")).toBeFocused();
  await expect(page.getByLabel("Shop name")).toHaveAccessibleDescription("Enter the shop's name.");
  await expect(phoneField(page)).toHaveAccessibleDescription("Enter a 10-digit mobile number.");
  await expect(page.getByLabel("Choose a password")).toHaveAccessibleDescription("Choose a password of at least 8 characters.");
  await page.screenshot({ path: info.outputPath("empty.png"), fullPage: true, animations: "disabled" });

  await page.getByLabel("Shop name").fill(SHOP);
  await page.getByLabel("Owner's name").fill("Suresh Gupta");
  await phoneField(page).fill(`+91 ${PHONE}`);
  await expect(phoneField(page)).toHaveValue(PHONE);
  await page.getByLabel("Shop address").fill(ADDRESS);
  await page.getByLabel("Choose a password").fill(PHONE);
  await submit.click();
  await expect(phoneField(page)).toHaveAccessibleDescription("Tap Send OTP to confirm this number.");
  await expect(page.getByLabel("Choose a password")).toHaveAccessibleDescription("Don't use the mobile number as the password.");
  await page.getByLabel("Choose a password").fill(FIRST);

  await button(page, "Send OTP").click();
  await expect(otpField(page)).toBeFocused();
  await otpField(page).fill("111111");
  await submit.click();
  await expect(otpField(page)).toHaveAccessibleDescription("This OTP didn't work. Check the SMS or send a new one.");
  await expect(otpField(page)).toBeFocused();
  expect(await shopNow()).toBeUndefined();

  await otpField(page).fill(OTP);
  await submit.click();
  await expect(page.getByRole("heading", { level: 1, name: "Request sent" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("sent.png"), animations: "disabled" });
  expect((await shopNow()).status).toBe("PENDING");

  // The number comes along to the sign-in, which says that the shop still has to wait
  await button(page, "Go to sign in").click();
  await expect(phoneField(page)).toHaveValue(PHONE);
  await signIn(page, PHONE, FIRST);
  await expect(page.getByRole("alert")).toContainText("waiting for approval");
});

test("the admin sees the address, approves the shop, and it signs in", async ({ page }, info) => {
  await signIn(page, ADMIN.phone, passwordFor(ADMIN));
  await expect(page).toHaveURL(/\/admin/);
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("dialog", { name: "Admin menu" }).getByRole("button", { name: /^Vendors/ }).click();
  const row = page.getByTestId("staff-row").filter({ hasText: SHOP });
  await expect(row).toContainText("Waiting for approval");
  await expect(row).toContainText(`Address: ${ADDRESS}`);
  await row.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("waiting.png"), animations: "disabled" });
  await row.getByRole("button", { name: "Approve" }).click();
  await expect(row).toContainText("Active");

  await page.evaluate(() => localStorage.clear());
  await page.goto("/vendor/login");
  await signIn(page, PHONE, FIRST);
  await expect(page).toHaveURL(/\/vendor\/dashboard/);
});

test("a forgotten password is replaced with an OTP; Back leads to the sign-in form", async ({ page }) => {
  await phoneField(page).fill(PHONE);
  await button(page, "Forgot password?").click();
  await expect(page.getByRole("heading", { level: 1, name: "Reset password" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Partner sign in" })).toBeVisible();
  await button(page, "Forgot password?").click();
  await expect(phoneField(page)).toHaveValue(PHONE);

  await button(page, "Send OTP").click();
  await otpField(page).fill(OTP);
  const password = page.getByLabel("New password");
  await password.fill("12345678");
  await button(page, "Set new password").click();
  await expect(password).toHaveAccessibleDescription("This password is too common. Choose another.");
  await password.fill(SECOND);
  await button(page, "Show password").click();
  await expect(password).toHaveAttribute("type", "text");
  await button(page, "Set new password").click();

  await expect(page.getByRole("status").filter({ hasText: "Password changed" })).toBeVisible();
  await signIn(page, PHONE, FIRST);
  await expect(page.getByRole("alert")).toHaveText("Invalid mobile number or password.");
  await signIn(page, PHONE, SECOND);
  await expect(page).toHaveURL(/\/vendor\/dashboard/);
});
