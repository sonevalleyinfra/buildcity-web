// What a customer is told about a save must be true: "saved" only after the server has it (issue #195).
import path from "node:path";
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { ADMIN, REGION_NAME, apiFetch, customerToken, passwordFor } from "../api.mjs";
import { OTP, STATE_DIR, customerPhone } from "../state.mjs";

const myAddresses = async () => (await apiFetch("/api/v1/addresses/me", { token: customerToken() })).json;
const block = (page, url, method) => page.route(url, (route) => (route.request().method() === method ? route.abort() : route.fallback()));

test.describe("customer", () => {
  test.use({ storageState: path.join(STATE_DIR, "customer.json"), viewport: { width: 360, height: 740 } });
  test.beforeEach(({ page }) => autoPickRegion(page, REGION_NAME));

  test("an edited street is saved, and a failed save says so", async ({ page }) => {
    const [saved] = await myAddresses();
    const street = `Edited House ${Date.now()}, Lane 4`;
    const sheet = page.getByRole("dialog", { name: "Edit address" });
    const line = sheet.getByLabel("Site address");

    await page.goto("/addresses");
    await page.getByRole("button", { name: "Edit address" }).first().click();
    await line.fill(street);
    await block(page, "**/api/v1/addresses/**", "PUT");
    await sheet.getByRole("button", { name: "Save changes" }).click();
    await expect(sheet.getByRole("alert")).toContainText("Address not saved");
    await expect(line).toHaveValue(street);

    await page.unroute("**/api/v1/addresses/**");
    await sheet.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Address updated")).toBeVisible();
    await page.reload();
    await expect(page.getByText(street)).toBeVisible();
    const now = await myAddresses();
    expect(now.map((a) => a.street)).toContain(street);
    expect(now.map((a) => a.id)).toContain(saved.id);

    await block(page, "**/api/v1/addresses/**", "DELETE");
    await page.getByRole("button", { name: "Delete address" }).first().click();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByText("Address not deleted")).toBeVisible();
    await page.getByRole("button", { name: "OK" }).click();
    await expect(page.getByText(street)).toBeVisible();
  });

  test("a profile that was not saved keeps the form open", async ({ page }) => {
    await page.goto("/profile");
    await page.getByRole("button", { name: /Edit/ }).first().click();
    const name = page.getByLabel("Full name");
    const before = await name.inputValue();
    await name.fill("");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Please enter your full name.")).toBeVisible();

    await block(page, "**/api/v1/users/profile", "PUT");
    await name.fill("Not Saved Name");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Profile not saved")).toBeVisible();
    await expect(name).toHaveValue("Not Saved Name");
    await expect(page.getByText("Profile saved")).toHaveCount(0);
    const me = (await apiFetch("/api/v1/users/me", { token: customerToken() })).json;
    expect((me.user || me).name).toBe(before);
  });
});

test("sign-up accepts a Hindi name and questions an unknown referral code", async ({ page }) => {
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/register?phone=1000099887");
  await page.getByRole("button", { name: "Continue with OTP" }).click();
  await page.getByPlaceholder("Enter 6-digit OTP").fill(OTP);
  const name = page.getByPlaceholder("e.g. Ramesh Kumar");
  await name.fill("मोहम्मद Irfan");
  await page.getByRole("button", { name: "Have a referral code?" }).click();
  await page.getByPlaceholder("e.g. BC7842").fill("ZZZ999");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByText(/This referral code was not found/)).toBeVisible();
  await expect(name).toHaveValue("मोहम्मद Irfan");
  await page.getByPlaceholder("e.g. BC7842").fill("");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByText("You're all set, मोहम्मद")).toBeVisible();
});

test("a wallet credit whose answer is lost is added once", async ({ page }) => {
  const balance = async () => Number((await apiFetch("/api/v1/wallet", { token: customerToken() })).json.balance);
  const before = await balance();

  await page.setViewportSize({ width: 360, height: 740 });
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/vendor/login");
  await page.getByPlaceholder("10-digit number").fill(ADMIN.phone);
  await page.getByPlaceholder("Enter password").fill(passwordFor(ADMIN));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin/);
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("dialog", { name: "Admin menu" }).getByRole("button", { name: /^Customers/ }).click();
  await page.getByPlaceholder("Search name, number or code").fill(customerPhone());
  const row = page.getByTestId("customer-row");
  await expect(row).toHaveCount(1); // the search has answered
  await expect(row).toContainText(customerPhone());
  await row.getByRole("button").click();

  // The server gets the first request, but its answer is thrown away, so the admin presses the button again
  let calls = 0;
  await page.route("**/api/v1/admin/wallet-adjust", async (route) => {
    if (route.request().method() === "OPTIONS") return route.continue();
    calls += 1;
    const response = await route.fetch();
    return calls === 1 ? route.abort("connectionreset") : route.fulfill({ response });
  });
  await page.getByRole("button", { name: "Change balance" }).click();
  const form = page.getByRole("dialog", { name: "Change the wallet balance" });
  await form.getByLabel("Amount").fill("7");
  await form.getByLabel("What it is for").fill("Lost answer");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByRole("alert")).toContainText("Not saved.");
  await expect(form.getByLabel("Amount")).toHaveValue("7");
  expect(await balance()).toBe(before + 7);
  await form.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(`Already done the first time: it was counted once, not twice. The wallet has ₹${(before + 7).toLocaleString("en-IN")}.`)).toBeVisible();
  await expect(form).toHaveCount(0);
  expect(calls).toBe(2);
  expect(await balance()).toBe(before + 7);
});
