// A save that fails says why and keeps the form; a price edit leaves the stock alone; the customers tab shows
// the server's counts; and the DR's listings fit a phone with a long shop name.
import { randomUUID } from "node:crypto";
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { ADMIN, DR, REGION_NAME, VENDOR, apiFetch, partnerToken, passwordFor } from "../api.mjs";
import { PRODUCT_NAME, runId } from "../state.mjs";

// Playwright runs beforeAll again after a failed test, so each run of it gets its own product
let NAME;
const LONG_SHOP = `Shri Vishwanath Building Materials And Hardware Trading Company ${runId()}`;
let admin;
let listingId;

test.beforeAll(async () => {
  NAME = `Berger Wall Primer ${randomUUID().slice(0, 8)}`;
  admin = await partnerToken(ADMIN);
  const post = async (path, body) => {
    const res = await apiFetch(path, { method: "POST", token: admin, body });
    expect(res.status, JSON.stringify(res.json)).toBe(201);
    return res.json;
  };
  const seeded = (await apiFetch("/api/v1/public-catalog")).json.listings.find((l) => l.name === PRODUCT_NAME);
  const master = await post("/api/v1/master-products", { name: NAME, categoryId: seeded.categoryId, unit: "Piece", suggestedPrice: 200 });
  const list = (vendorId) => post("/api/v1/vendor/listings", { masterProductId: master.id, vendorId, regionName: REGION_NAME, price: 200, mrp: 250, stockQty: 80 });
  listingId = (await list(seeded.vendorId)).id;
  const shop = await post("/api/v1/vendors", { shopName: LONG_SHOP, ownerName: "E2E Owner", phone: `8${String(Date.now()).slice(-9)}`, password: `E2e-${randomUUID()}`, regionName: REGION_NAME });
  await list(shop.vendor?.id || shop.id);
});

const login = async (page, account, url) => {
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/vendor/login");
  await page.getByPlaceholder("10-digit number").fill(account.phone);
  await page.getByPlaceholder("Enter password").fill(passwordFor(account));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(url);
};
const openAdminTab = async (page, name) => {
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("dialog", { name: "Admin menu" }).getByRole("button", { name: new RegExp(`^${name}`) }).click(); // some show a count
};
const pageWidth = (page) => page.evaluate(() => document.documentElement.scrollWidth);

test("admin: a refused category shows the reason and keeps what was typed; customers show real counts", async ({ page }, info) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await login(page, ADMIN, /\/admin/);

  await openAdminTab(page, "Categories");
  const existing = (await apiFetch("/api/v1/categories")).json[0].name;
  await page.getByRole("button", { name: "Add category" }).click();
  const form = page.getByRole("dialog", { name: "Add a category" });
  await form.getByLabel("Name").fill(existing);
  await form.getByRole("button", { name: "Add category" }).click();
  await expect(form.getByRole("alert")).toContainText("already exists");
  await expect(form.getByLabel("Name")).toHaveValue(existing);

  // What was typed isn't thrown away by a slip of the thumb
  await form.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Keep editing" }).click();
  await expect(form.getByLabel("Name")).toHaveValue(existing);
  await form.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Leave" }).click();
  await expect(form).toHaveCount(0);

  await openAdminTab(page, "Coupons");
  await page.screenshot({ path: info.outputPath("coupons.png"), fullPage: true, animations: "disabled" });
  expect(await pageWidth(page)).toBeLessThanOrEqual(360);

  await openAdminTab(page, "Customers");
  const { usersPage } = (await apiFetch("/api/v1/cloud-sync", { token: admin })).json;
  const customers = (await apiFetch("/api/v1/users", { token: admin })).json;
  const buyer = (customers.users || customers).find((u) => u.role === "CUSTOMER" && u.orders?.length > 0);
  expect(usersPage.withOrders).toBeGreaterThan(0);
  await expect(page.getByText(`${usersPage.withAddress} saved an address, ${usersPage.withOrders} have ordered.`)).toBeVisible();
  const row = page.getByTestId("customer-row").filter({ hasText: buyer.phone });
  await expect(row).toContainText(/[1-9]\d* orders?/);
  await expect(row).toContainText(buyer.addresses[0].street);
  await page.screenshot({ path: info.outputPath("customers.png"), fullPage: true, animations: "disabled" });
});

test("vendor: a failed save keeps the sheet open, and a new price does not touch the stock", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await login(page, VENDOR, /\/vendor\/dashboard/);
  await page.getByRole("button", { name: /^Products/ }).locator("visible=true").first().click();
  await page.getByRole("button", { name: `Edit ${NAME}` }).click({ position: { x: 120, y: 20 } });
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel(/price/i).first().fill("190");

  // Sales made since the sheet was opened
  expect((await apiFetch(`/api/v1/vendor/listings/${listingId}`, { method: "PATCH", token: admin, body: { stockQty: 37 } })).status).toBe(200);

  const url = `**/api/v1/vendor/listings/${listingId}`;
  await page.route(url, (route) => route.abort());
  await sheet.getByRole("button", { name: "Save changes" }).click();
  const problem = sheet.getByRole("alert");
  const done = page.getByRole("status").filter({ hasText: "Saved. Customers now see your changes." });
  await expect(problem).toContainText("Not saved");
  await expect(sheet.getByLabel(/price/i).first()).toHaveValue("190");

  await page.unroute(url);
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(done).toBeVisible();
  await expect(sheet).toHaveCount(0);
  const saved = (await apiFetch("/api/v1/public-catalog")).json.listings.find((l) => l.id === listingId);
  expect([Number(saved.price), saved.stockQty]).toEqual([190, 37]);

  // 195 is saved but its answer is lost, then 198 is saved, then 195 again: the shop must really be back at 195
  let lose = true;
  await page.route(url, async (route) => {
    if (route.request().method() !== "PATCH") return route.continue();
    const response = await route.fetch();
    if (!lose) return route.fulfill({ response });
    lose = false;
    return route.abort("connectionreset");
  });
  await page.getByRole("button", { name: `Edit ${NAME}` }).click({ position: { x: 120, y: 20 } });
  await sheet.getByLabel(/price/i).first().fill("195");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(problem).toContainText("Not saved");
  await sheet.getByLabel(/price/i).first().fill("198");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet).toHaveCount(0);
  await page.getByRole("button", { name: `Edit ${NAME}` }).click({ position: { x: 120, y: 20 } });
  await sheet.getByLabel(/price/i).first().fill("195");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet).toHaveCount(0);
  expect(Number((await apiFetch("/api/v1/public-catalog")).json.listings.find((l) => l.id === listingId).price)).toBe(195);
});

test("DR: a long shop name fits the listings at 360 px, with Reject in reach", async ({ page }, info) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await login(page, DR, /\/dr\/dashboard/);
  await page.getByRole("button", { name: /^Listings/ }).locator("visible=true").first().click();
  const shop = page.getByText(LONG_SHOP).locator("visible=true").first();
  await expect(shop).toBeVisible();
  for (const name of await page.getByRole("button", { name: "Reject", exact: true }).locator("visible=true").all()) {
    const { x, width } = await name.boundingBox();
    expect(x + width).toBeLessThanOrEqual(360);
  }
  await shop.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("dr-listings.png"), animations: "disabled" });
  expect(await pageWidth(page)).toBeLessThanOrEqual(360);
});
