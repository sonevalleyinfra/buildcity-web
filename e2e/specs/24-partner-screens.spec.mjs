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
let listingId;

test.beforeAll(async () => {
  admin = await partnerToken(ADMIN);
  NAME = `Fevicol Marine ${randomUUID().slice(0, 8)}`;
  SPARE = `Teflon Tape ${randomUUID().slice(0, 8)}`;
  const seeded = (await apiFetch("/api/v1/public-catalog")).json.listings.find((l) => l.name === PRODUCT_NAME);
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
  await expect(alertOf(page)).toContainText("can't be more than the MRP");
  await page.screenshot({ path: info.outputPath("above-mrp.png"), animations: "disabled" });
  await closeAlert(page);
  await expect(price).toHaveValue("16");

  await price.fill("9.50");
  const stock = sheet.getByLabel("Stock", { exact: false }).first();
  await stock.fill("7.5");
  await save.click();
  await expect(sheet).toBeVisible();
  expect(await stock.evaluate((el) => el.validity.stepMismatch)).toBe(true);
  await stock.fill("70");
  await save.click();
  await expect(alertOf(page)).toContainText("Listing updated");
  const row = await saved();
  expect([Number(row.price), row.stockQty]).toEqual([9.5, 70]);
});

test("DR: a product is added with a price in paise", async ({ page }, info) => {
  await signIn(page, DR, /\/dr\/dashboard/);
  await page.getByRole("button", { name: "Add Listing" }).locator("visible=true").first().click();
  const form = page.locator("form").filter({ hasText: "Master Product" });
  const option = await form.locator("option", { hasText: SPARE }).getAttribute("value");
  await form.locator("select").first().selectOption(option);
  await form.getByPlaceholder("390").fill("9.50");
  await form.getByPlaceholder("0", { exact: true }).fill("20");
  await page.screenshot({ path: info.outputPath("dr-add.png"), animations: "disabled" });
  await form.getByRole("button", { name: "Add Listing" }).click();
  await expect(alertOf(page)).toContainText("Listing Added");
  expect((await apiFetch("/api/v1/public-catalog")).json.listings.some((l) => l.name === SPARE && Number(l.price) === 9.5)).toBe(true);
});

test("DR: both catalog tabs fit a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await signIn(page, DR, /\/dr\/dashboard/);
  await page.getByRole("button", { name: /Catalog$/ }).locator("visible=true").first().click();
  const tabs = page.getByRole("tablist", { name: "Catalog view" });
  const box = await tabs.boundingBox();
  const last = await tabs.getByRole("tab", { name: /^Master catalog/ }).boundingBox();
  expect(last.x + last.width).toBeLessThanOrEqual(box.x + box.width + 1);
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
  const send = page.getByRole("button", { name: "Broadcast to All Customers" });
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
  await expect(alertOf(page)).toContainText("next time they open");
  await closeAlert(page);
  await expect(title).toHaveValue("");
  expect(await stored()).toHaveLength(1);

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

test("admin: status and actions are on screen at 360 and 1280 px, and the passbook closes with Escape", async ({ page }, info) => {
  await signIn(page, ADMIN, /\/admin/);
  const fits = async (locator, width) => {
    const box = await locator.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    return box;
  };
  const menu = page.getByRole("dialog", { name: "Admin menu" });
  await page.getByRole("button", { name: "Open menu" }).click();
  await menu.getByRole("button", { name: /^Orders/ }).click();
  const order = page.locator(".admin-table tbody tr").first();
  const id = await fits(order.getByText(/#ORD/), 360);
  const status = await fits(order.locator(".admin-table-top"), 360);
  expect(status.y - id.y).toBeLessThan(80);

  await page.setViewportSize(LAPTOP);
  for (const [tab, action] of [["Orders", "Status"], ["Listings", "Reject"], ["Customers", "Delete"], ["District reps", "Delete"], ["Vendors", "Delete"]]) {
    await page.locator("aside").getByRole("button", { name: new RegExp(`^${tab}`) }).click();
    const row = page.locator(".admin-table tbody tr").first();
    await fits(tab === "Orders" ? row.locator("td").last() : row.getByRole("button", { name: new RegExp(`^${action}`) }), LAPTOP.width - 40);
    const table = page.locator(".admin-table").first();
    expect(await table.evaluate((el) => el.scrollWidth - el.parentElement.clientWidth), tab).toBeLessThanOrEqual(0);
    await page.screenshot({ path: info.outputPath(`${tab}-1280.png`), animations: "disabled" });
  }

  await page.setViewportSize(PHONE);
  await page.getByRole("button", { name: "Open menu" }).click();
  await menu.getByRole("button", { name: /^Wallet/ }).click();
  await page.getByTitle("Click to view full wallet passbook & transactions").first().click();
  const passbook = page.getByRole("dialog", { name: "Wallet passbook" });
  await expect(passbook.getByRole("heading")).toBeInViewport({ ratio: 1 });
  await expect(passbook.getByRole("button", { name: "Close", exact: true })).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath("passbook.png"), animations: "disabled" });
  await page.keyboard.press("Escape");
  await expect(passbook).toHaveCount(0);

  const rate = page.locator("input[type=number]").first();
  await rate.fill("150");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(alertOf(page)).toContainText("can't be more than 100%");
  await closeAlert(page);

  // A session that is no longer valid leads to the partner sign-in, not the customer one
  await page.evaluate(() => localStorage.setItem("buildcity_token", "expired"));
  await page.reload();
  await expect(page).toHaveURL(/\/vendor\/login$/);
  await expect(page.getByRole("heading", { name: "Partner sign in" })).toBeVisible();
});
