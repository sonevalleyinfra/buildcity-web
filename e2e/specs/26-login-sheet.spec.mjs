// Logging in over the page, giving the name later, and where each role lands after logging out.
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { ADMIN, DR, REGION_NAME, VENDOR, apiFetch, passwordFor } from "../api.mjs";
import { OTP, PRODUCT_NAME, customerPhone } from "../state.mjs";

const nextPhone = (n) => `10000${String((Number(customerPhone().slice(5)) + n) % 100000).padStart(5, "0")}`;
const sheet = (page) => page.locator("dialog.slide-sheet");
const logIn = async (page, phone) => {
  await page.getByPlaceholder("Enter 10-digit mobile number").fill(phone);
  await page.getByRole("button", { name: "Continue with OTP" }).click();
  await page.getByPlaceholder("Enter 6-digit OTP").fill(OTP);
};

test.describe("on a phone", () => {
  test.use({ viewport: { width: 360, height: 740 } });
  test.beforeEach(({ page }) => autoPickRegion(page, REGION_NAME));

  // Opens the seeded product, taps Buy Now, and signs up without giving a name
  const buyAndSkip = async (page, phone) => {
    await page.goto(`/search?q=${encodeURIComponent(PRODUCT_NAME)}`);
    await page.getByRole("link").filter({ hasText: PRODUCT_NAME }).first().click();
    await page.getByRole("button", { name: "Buy Now" }).click();
    await expect(sheet(page)).toBeVisible();
    await expect(page).toHaveURL(/\/product\//); // the product is still there behind the sheet
    await logIn(page, phone);
    await page.getByRole("button", { name: "Skip for now" }).click();
    await expect(page).toHaveURL(/\/checkout/);
    await expect(sheet(page)).toHaveCount(0);
  };
  const checkoutPath = (r) => new URL(r.url()).pathname === "/api/v1/orders/checkout";
  const placeOrder = (page) => page.getByRole("button", { name: "Place Order (Cash on Delivery)" });

  test("a new customer skips the details; the order then asks for the name in the address form", async ({ page }) => {
    await buyAndSkip(page, nextPhone(1));
    const name = page.getByLabel("Full name");
    await expect(name).toHaveValue(""); // never "Customer 1234"
    await page.getByLabel("Site address").fill("12 Ghat Road, Assi");
    await page.getByLabel("Pincode").fill("221005");
    let sent = 0;
    page.on("request", (r) => checkoutPath(r) && sent++);
    await placeOrder(page).click();
    await expect(page.getByText("Please enter your full name.")).toBeVisible();
    await expect(name).toBeFocused();
    expect(sent).toBe(0);

    await name.fill("Asha Devi");
    const placed = page.waitForResponse(checkoutPath);
    await placeOrder(page).click();
    const response = await placed;
    expect(response.status()).toBe(201);
    expect(response.request().postDataJSON().address).toMatchObject({ fullName: "Asha Devi", pincode: "221005" });
    await expect(page.getByText("Order placed", { exact: true })).toBeVisible();
    expect(sent).toBe(1);
  });

  test("an address saved without a name: the name is asked for before the order goes out", async ({ page }) => {
    await buyAndSkip(page, nextPhone(5));
    const token = await page.evaluate(() => localStorage.getItem("buildcity_token"));
    const address = { phone: nextPhone(5), street: "Plot 8, Nagwa", city: REGION_NAME, pincode: "221005" };
    expect((await apiFetch("/api/v1/addresses", { method: "POST", token, body: address })).ok).toBe(true);
    await page.reload();
    await expect(page.locator('input[name="address"]:checked')).toHaveCount(1);
    let sent = 0;
    page.on("request", (r) => checkoutPath(r) && sent++);
    await placeOrder(page).click();

    const details = page.getByRole("dialog", { name: "One last detail" });
    await expect(details).toBeVisible();
    await expect(details.getByRole("button", { name: "Skip for now" })).toHaveCount(0);
    await details.getByRole("button", { name: "Save and place order" }).click();
    await expect(details.getByText("Please enter your full name.")).toBeVisible();
    await details.getByRole("button", { name: "Close" }).click();
    await expect(details).toHaveCount(0);
    expect(sent).toBe(0);

    await placeOrder(page).click();
    await details.getByPlaceholder("e.g. Ramesh Kumar").fill("Asha Devi");
    const placed = page.waitForResponse(checkoutPath);
    await details.getByRole("button", { name: "Save and place order" }).click();
    const response = await placed;
    expect(response.status()).toBe(201);
    expect(response.request().postDataJSON().address.fullName).toBe("Asha Devi");
    await expect(page.getByText("Order placed", { exact: true })).toBeVisible();
    expect(sent).toBe(1);
  });

  test("the sheet closes by Back, the button and Escape, and leads on to the page that was asked for", async ({ page }) => {
    await page.goto("/categories");
    await page.goto("/");
    const open = page.getByRole("link", { name: "Log in" });
    for (const close of [() => page.goBack(), () => sheet(page).getByRole("button", { name: "Close" }).click(), () => page.keyboard.press("Escape")]) {
      await open.click();
      await expect(sheet(page)).toBeVisible();
      await close();
      await expect(sheet(page)).toHaveCount(0);
      await expect(page).toHaveURL(/\/$/);
    }
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Orders" }).click();
    await logIn(page, nextPhone(2));
    // Closing the details form means "later": the customer is logged in and goes on
    await expect(sheet(page).getByPlaceholder("e.g. Ramesh Kumar")).toBeVisible();
    await sheet(page).getByRole("button", { name: "Close" }).click();
    await expect(page).toHaveURL(/\/orders$/);
    // Back does not show the login again
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expect(sheet(page)).toHaveCount(0);
  });

  test("a wrong OTP can be corrected, and the login page works on its own", async ({ page }) => {
    await page.goto("/orders");
    await expect(page).toHaveURL(/\/login\?redirect=/);
    await page.getByPlaceholder("Enter 10-digit mobile number").fill(nextPhone(3));
    await page.getByRole("button", { name: "Continue with OTP" }).click();
    const otp = page.getByPlaceholder("Enter 6-digit OTP");
    await otp.fill("000000");
    await expect(page.getByRole("alert")).toContainText("Invalid or expired OTP");
    await expect(otp).toHaveValue("");
    await otp.fill(OTP);
    await page.getByRole("button", { name: "Skip for now" }).click();
    await expect(page).toHaveURL(/\/orders$/);
  });

  test("a partner's number is sent to the partner sign in", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Log in" }).click();
    await page.getByPlaceholder("Enter 10-digit mobile number").fill(VENDOR.phone);
    await page.getByRole("button", { name: "Continue with OTP" }).click();
    await page.getByRole("link", { name: "Go to partner sign in" }).click();
    await expect(page.getByRole("heading", { name: "Partner sign in" })).toBeVisible();
    await expect(sheet(page)).toHaveCount(0);
  });
});

test("after login a redirect can't lead to another website", async ({ page }) => {
  await page.goto("/login?redirect=//example.com/orders");
  await logIn(page, nextPhone(4));
  await page.getByRole("button", { name: "Skip for now" }).click();
  await expect(page.getByRole("button", { name: "Logout" })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/");
});

for (const { who, account, start, dashboard, end, title } of [
  { who: "admin", account: ADMIN, start: "/admin/login", dashboard: "/admin/dashboard", end: "/admin/login", title: "Admin sign in" },
  { who: "vendor", account: VENDOR, start: "/vendor/login", dashboard: "/vendor/dashboard", end: "/vendor/login", title: "Partner sign in" },
  { who: "DR", account: DR, start: "/vendor/login", dashboard: "/dr/dashboard", end: "/vendor/login", title: "Partner sign in" },
]) {
  test(`${who}: logging out leads to "${title}", from the dashboard and from the store`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await autoPickRegion(page, REGION_NAME);
    const signIn = async () => {
      await page.getByPlaceholder("10-digit number").fill(account.phone);
      await page.getByPlaceholder("Enter password").fill(passwordFor(account));
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page).toHaveURL(new RegExp(`${dashboard}$`));
    };
    const atSignIn = async () => {
      await expect(page).toHaveURL(new RegExp(`${end}$`));
      await expect(page.getByRole("heading", { name: title })).toBeVisible();
      expect(await page.evaluate(() => localStorage.getItem("buildcity_token"))).toBeNull();
    };
    await page.goto(start);
    await signIn();
    if (who !== "admin") await page.getByRole("button", { name: /^(Profile|Account)/ }).locator("visible=true").first().click();
    await page.getByRole("button", { name: /^Log ?out$/i }).locator("visible=true").first().click();
    await atSignIn();

    await signIn();
    await page.goto("/categories");
    await page.getByRole("banner").getByRole("button", { name: "Logout" }).click();
    await atSignIn();
    // Opening the dashboard without a login leads there too
    await page.goto(dashboard);
    await atSignIn();
  });
}
