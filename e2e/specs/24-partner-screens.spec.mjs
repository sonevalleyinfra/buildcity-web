// The vendor, DR and admin screens: prices in paise, errors where the person is looking, a broadcast that says what
// really happened, and buttons that stay on screen on a phone and on a small laptop.
import { randomUUID } from "node:crypto";
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { ADMIN, DR, REGION_NAME, VENDOR, apiFetch, apiURL, partnerToken, passwordFor } from "../api.mjs";
import { PRODUCT_NAME } from "../state.mjs";

const PHONE = { width: 360, height: 740 };
const LAPTOP = { width: 1280, height: 800 };
let admin;
let NAME;
let SPARE;
let SHOP;
let listingId;

test.beforeAll(async () => {
  admin = await partnerToken(ADMIN);
  NAME = `Fevicol Marine ${randomUUID().slice(0, 8)}`;
  SPARE = `Teflon Tape ${randomUUID().slice(0, 8)}`;
  const seeded = (await apiFetch("/api/v1/public-catalog")).json.listings.find((l) => l.name === PRODUCT_NAME);
  SHOP = seeded.vendor.shopName;
  const master = async (name) => (await apiFetch("/api/v1/master-products", { method: "POST", token: admin, body: { name, categoryId: seeded.categoryId, unit: "Piece", suggestedPrice: 12 } })).json;
  await master(SPARE);
  const made = await apiFetch("/api/v1/vendor/listings", { method: "POST", token: admin, body: { masterProductId: (await master(NAME)).id, vendorId: seeded.vendorId, regionName: REGION_NAME, price: 12, mrp: 15, stockQty: 80 } });
  expect(made.status, JSON.stringify(made.json)).toBe(201);
  listingId = made.json.id;
});

test.beforeEach(async ({ context, page }) => {
  // A refused session is tried once more on the hosted API; these tests stay on this machine
  await context.route(/buildcity\.(cloud|in)/, (route) => route.abort());
  await page.setViewportSize(PHONE);
  await autoPickRegion(page, REGION_NAME);
});

const signIn = async (page, account, url) => {
  await page.goto("/vendor/login");
  await page.getByPlaceholder("10-digit number").fill(account.phone);
  await page.getByPlaceholder("Enter password").fill(passwordFor(account));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(url);
};
const alertOf = (page) => page.getByRole("alertdialog");
const closeAlert = async (page) => { await alertOf(page).getByRole("button").last().click(); await expect(alertOf(page)).toHaveCount(0); };
const saved = async () => (await apiFetch("/api/v1/public-catalog")).json.listings.find((l) => l.id === listingId);

test("vendor: a price in paise is saved, half a unit of stock and a price above the MRP are not", async ({ page }, info) => {
  await signIn(page, VENDOR, /\/vendor\/dashboard/);
  await page.getByRole("button", { name: /^Products/ }).locator("visible=true").first().click();
  await page.getByRole("button", { name: `Edit ${NAME}` }).click({ position: { x: 120, y: 20 } });
  const sheet = page.getByRole("dialog");
  const price = sheet.getByLabel("Selling price", { exact: false }).first();
  const save = sheet.getByRole("button", { name: "Save changes" });

  await price.fill("16");
  await save.click();
  await expect(sheet.getByText("Can't be more than the MRP of ₹15.")).toBeInViewport({ ratio: 1 });
  await expect(price).toBeFocused();
  await page.screenshot({ path: info.outputPath("above-mrp.png"), animations: "disabled" });
  await expect(price).toHaveValue("16");

  await price.fill("9.50");
  const stock = sheet.getByLabel("Stock", { exact: false }).first();
  await stock.fill("7.5");
  await save.click();
  await expect(sheet.getByText("Enter a whole number. 0 if you have none.")).toBeVisible();
  await stock.fill("70");
  await save.click();
  await expect(page.getByRole("status").filter({ hasText: "Saved. Customers now see your changes." })).toBeVisible();
  await expect(sheet).toHaveCount(0);
  const row = await saved();
  expect([Number(row.price), row.stockQty]).toEqual([9.5, 70]);
});

test("DR: a product is added with a price in paise", async ({ page }, info) => {
  await signIn(page, DR, /\/dr\/dashboard/);
  await page.getByRole("button", { name: /^Listings/ }).locator("visible=true").first().click();
  await page.getByRole("button", { name: "Add listing" }).locator("visible=true").first().click();
  const row = page.locator("[id^=catalog-product-row-]").filter({ hasText: SPARE });
  // Nothing can be added before the shop is chosen, unless there is only one
  await page.getByLabel("For which shop?").selectOption({ label: SHOP });
  await row.getByRole("button", { name: "Add", exact: true }).click();
  const form = page.getByRole("dialog", { name: SPARE });
  await form.getByRole("button", { name: "Use ₹12, suggested" }).click();
  await expect(form.getByLabel("Selling price")).toHaveValue("12");
  await form.getByLabel("Selling price").fill("9.50");
  await form.getByLabel("Stock").fill("20");
  await page.screenshot({ path: info.outputPath("dr-add.png"), animations: "disabled" });
  await form.getByRole("button", { name: "Put on sale" }).click();
  await expect(page.getByText(`${SPARE} is on sale at ${SHOP}.`)).toBeVisible();
  await expect(row).toContainText("Added");
  expect((await apiFetch("/api/v1/public-catalog")).json.listings.some((l) => l.name === SPARE && Number(l.price) === 9.5)).toBe(true);
});

test("registration without internet: the reason shows by the button and nothing typed is lost", async ({ page }, info) => {
  await page.goto("/vendor/login");
  await page.getByRole("button", { name: /Become a partner/ }).click();
  const shop = page.getByPlaceholder(/Shree Ram Hardware/);
  await shop.fill("Kashi Hardware");
  await page.getByPlaceholder("e.g. Ramesh Kumar").fill("Ramesh");
  await page.getByPlaceholder("10-digit number").fill("1000033333");

  // The request goes to the same address as every other call
  const [asked] = await Promise.all([page.waitForRequest(/auth\/otp\/request/), page.getByRole("button", { name: "Send OTP" }).click()]);
  expect(asked.url()).toBe(`${apiURL()}/api/v1/auth/otp/request`);
  await page.getByPlaceholder("Enter SMS OTP").fill("123456");
  await page.getByPlaceholder("Min 8 characters").fill("Kashi-Shop#2027");
  await page.getByPlaceholder("Re-enter password").fill("Kashi-Shop#2027");

  await page.route("**/auth/vendor/register", (route) => route.abort());
  const submit = page.getByRole("button", { name: "Register as Partner" });
  await submit.click();
  const reason = page.getByRole("alert");
  await expect(reason).toHaveText("We couldn't reach the server. Check your internet and try again.");
  await expect(reason).toBeInViewport({ ratio: 1 });
  await expect(submit).toBeInViewport();
  await expect(shop).toHaveValue("Kashi Hardware");
  await page.screenshot({ path: info.outputPath("register-offline.png"), animations: "disabled" });
});

test("admin: a broadcast asks first, keeps the text when it fails, and arrives as the offer it is", async ({ page, browser }, info) => {
  await signIn(page, ADMIN, /\/admin/);
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("dialog", { name: "Admin menu" }).getByRole("button", { name: /^Send notifications/ }).click();
  const title = page.getByPlaceholder("e.g. Special cement rates live today");
  const text = `Special cement rates ${randomUUID().slice(0, 6)}`;
  await title.fill(text);
  await page.locator("textarea").fill("Order today, delivery today.");
  const send = page.getByRole("button", { name: "Send to every customer" });
  const stored = async () => (await apiFetch("/api/v1/notifications/me", { token: admin })).json.filter((n) => n.title.includes(text));

  await send.click();
  await expect(alertOf(page)).toContainText("Send to every customer?");
  await page.screenshot({ path: info.outputPath("broadcast-confirm.png"), animations: "disabled" });
  await alertOf(page).getByRole("button", { name: "Go back" }).click();
  expect(await stored()).toHaveLength(0);

  await page.route("**/api/v1/notifications", (route) => (route.request().method() === "POST" ? route.fulfill({ status: 500, json: { error: "Database is busy." } }) : route.continue()));
  await send.click();
  await alertOf(page).getByRole("button", { name: "Send to everyone" }).click();
  await expect(alertOf(page)).toContainText("Not sent");
  await expect(alertOf(page)).toContainText("Database is busy.");
  await closeAlert(page);
  await expect(title).toHaveValue(text);

  await page.unroute("**/api/v1/notifications");
  await send.click();
  await alertOf(page).getByRole("button", { name: "Send to everyone" }).click();
  await expect(page.getByRole("status").filter({ hasText: "next time they open" })).toBeVisible();
  await expect(title).toHaveValue("");
  expect(await stored()).toHaveLength(1);
  await expect(page.getByRole("button", { name: `Take back ${text}` })).toBeVisible();

  const shopper = await browser.newContext({ storageState: "e2e/.state/customer.json", viewport: PHONE });
  await shopper.route(/buildcity\.(cloud|in)/, (route) => route.abort());
  const home = await shopper.newPage();
  await autoPickRegion(home, REGION_NAME);
  await home.goto("/");
  await home.getByRole("button", { name: /^Notifications/ }).locator("visible=true").first().click();
  const notice = home.getByRole("dialog", { name: "Notifications" }).getByRole("button").filter({ hasText: text });
  await expect(notice).toContainText("Offer");
  await home.screenshot({ path: info.outputPath("customer-notice.png"), animations: "disabled" });
  await shopper.close();
});

test("admin: status and actions are on screen at 360 and 1280 px, and a customer's sheet closes with Escape", async ({ page }, info) => {
  await signIn(page, ADMIN, /\/admin/);
  const fits = async (locator, width) => {
    // Fresh orders can replace the row at any moment, and an element that has just gone has no box
    let box = null;
    await expect.poll(async () => (box = await locator.boundingBox())).not.toBeNull();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    return box;
  };
  const menu = page.getByRole("dialog", { name: "Admin menu" });
  await page.getByRole("button", { name: "Open menu" }).click();
  await menu.getByRole("button", { name: /^Orders/ }).click();
  const order = page.getByTestId("staff-order").first();
  const id = await fits(order.getByText(/#\d{6}-/).first(), 360);
  const badge = await fits(order.getByText(/^(Pending|Processing|Out for delivery)$/).first(), 360);
  expect(badge.y - id.y).toBeLessThan(80);
  await fits(order.getByLabel(/^Status of #/), 360);

  await page.setViewportSize(LAPTOP);
  for (const [tab, row, action] of [["Orders", "staff-order", "Status of"], ["Listings", "listing-row", "Reject"], ["Customers", "customer-row", ""], ["District reps", "staff-row", "Delete"], ["Vendors", "staff-row", "Delete"]]) {
    await page.locator("aside").getByRole("button", { name: new RegExp(`^${tab}`) }).click();
    const first = page.getByTestId(row).first();
    await expect(first).toBeVisible();
    await fits(tab === "Orders" ? first.getByLabel(/^Status of #/) : first.getByRole("button", { name: new RegExp(`^${action}`) }).first(), LAPTOP.width - 20);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), tab).toBeLessThanOrEqual(LAPTOP.width);
    await page.screenshot({ path: info.outputPath(`${tab}-1280.png`), animations: "disabled" });
  }

  await page.setViewportSize(PHONE);
  await page.getByRole("button", { name: "Open menu" }).click();
  await menu.getByRole("button", { name: /^Customers/ }).click();
  await page.getByTestId("customer-row").first().getByRole("button").click();
  const customer = page.getByRole("dialog", { name: /./ });
  await expect(customer.getByRole("heading", { level: 2 })).toBeInViewport({ ratio: 1 });
  await expect(customer.getByRole("button", { name: "Close", exact: true })).toBeInViewport({ ratio: 1 });
  await expect(customer.getByRole("button", { name: "Change balance" })).toBeEnabled();
  await page.screenshot({ path: info.outputPath("customer.png"), animations: "disabled" });
  await page.keyboard.press("Escape");
  await expect(customer).toHaveCount(0);

  await page.getByRole("button", { name: "Open menu" }).click();
  await menu.getByRole("button", { name: /^Wallet/ }).click();
  await page.getByLabel("Cashback", { exact: true }).last().fill("150");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("This can't be more than 100%.")).toBeInViewport({ ratio: 1 });

  // A session that is no longer valid leads to the admin sign-in, not the customer one
  await page.evaluate(() => localStorage.setItem("buildcity_token", "expired"));
  await page.reload();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(page.getByRole("heading", { name: "Admin sign in" })).toBeVisible();
});
