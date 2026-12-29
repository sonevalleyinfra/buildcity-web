// Today's rates, the home price calculator, the help sheet and the forms: what a customer does before and around an order.
import path from "node:path";
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { ADMIN, REGION_NAME, apiFetch, partnerToken } from "../api.mjs";
import { PRODUCT_NAME, STATE_DIR, runId } from "../state.mjs";

const CEMENT = `E2E Board Cement ${runId()}`;
const PHONE = { width: 360, height: 740 };

test.use({ storageState: path.join(STATE_DIR, "customer.json"), viewport: PHONE });

test.beforeAll(async () => {
  const admin = await partnerToken(ADMIN);
  const { vendorId } = (await apiFetch("/api/v1/public-catalog")).json.listings.find((l) => l.name === PRODUCT_NAME);
  const category =
    (await apiFetch("/api/v1/categories")).json.find((c) => c.name === "Cement") ||
    (await apiFetch("/api/v1/categories", { method: "POST", token: admin, body: { name: "Cement" } })).json;
  const master = await apiFetch("/api/v1/master-products", { method: "POST", token: admin, body: { name: CEMENT, categoryId: category.id, unit: "Bag", suggestedPrice: 301 } });
  const listing = await apiFetch("/api/v1/vendor/listings", { method: "POST", token: admin, body: { masterProductId: master.json.id, vendorId, price: 301, stockQty: 500 } });
  expect(listing.status, JSON.stringify(listing.json)).toBe(201);
});

const tool = (page, name) => page.getByRole("navigation", { name: "Rates and calculator" }).getByRole("link", { name });

test("a button on the landing page opens today's rates: the lowest price here and every product", async ({ page }) => {
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/");
  await tool(page, /^Aaj ka rate/).click();
  await expect(page).toHaveURL(/\/rates$/);
  const board = page.getByTestId("todays-rates");
  await expect(board.getByRole("heading", { level: 1 })).toHaveText(`Today's rates in ${REGION_NAME}`);
  const cement = board.getByRole("link", { name: /^Cement/ });
  await expect(cement).toContainText("₹301per 50 kg bag");
  await expect(page.getByRole("region", { name: /^Cement/ }).getByRole("link", { name: CEMENT })).toContainText("₹301");
  expect(decodeURIComponent(await page.getByRole("link", { name: "Send today's rates" }).getAttribute("href"))).toMatch(/Cement: ₹301 per 50 kg bag[^]*\/rates$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
  await cement.click();
  await expect(page).toHaveURL(/\/mart\/cement$/);
  await expect(page.locator('main a[href*="/product/"]').filter({ hasText: CEMENT }).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
});

test("the calculator says what a house costs, and the service page goes on with its size", async ({ page }) => {
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/");
  await tool(page, /^Home price calculator/).click();
  await expect(page.getByRole("heading", { level: 1, name: "Home price calculator" })).toBeVisible();
  const total = page.getByTestId("need-total");
  await expect(total).toBeInViewport(); // the price is on the first screen
  await expect(total).toHaveText(/^₹[\d,]+$/);
  const before = await total.innerText();
  await page.getByLabel("Built-up area of one floor").fill("1200");
  await page.getByRole("group", { name: "Floors" }).getByText("2", { exact: true }).click();
  await expect(total).not.toHaveText(before);

  const complete = page.getByRole("link", { name: /^Complete house/ });
  await expect(complete).toContainText("₹37.2 lakh"); // 2 x 1,200 x 1,550
  await complete.click();
  await expect(page.getByLabel("Built-up area")).toHaveValue("2400");
  await expect(page.getByRole("region", { name: "Estimate" })).toContainText("₹37.2 lakh");
  // The size is still there after a refresh of the next step
  await page.getByRole("button", { name: "Book a free site visit" }).click();
  await page.reload();
  await expect(page.getByRole("main")).toContainText("2,400 sq ft, about ₹37.2 lakh");
});

test("the calculator turns the size of a slab into bags, and puts them into the cart", async ({ page }) => {
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/calculator?work=slab");
  await page.getByLabel("Length, feet").fill("20");
  await page.getByLabel("Width, feet").fill("15");
  await page.locator("label").filter({ hasText: /^5 in$/ }).click();
  const cement = page.locator('[data-need^="cement"]');
  await expect(cement).toContainText("29 bags");
  await expect(cement).toContainText(CEMENT); // the lowest price is suggested
  await expect(cement).toContainText("₹8,729"); // 29 x 301

  // The sizes are in the address, so a shared link or a refresh shows the same list
  await page.reload();
  await expect(cement).toContainText("29 bags");
  const saved = page.waitForResponse((r) => r.request().method() === "PUT" && new URL(r.url()).pathname === "/api/v1/cart");
  await cement.getByRole("button", { name: "Add cement to cart" }).click();
  await saved;
  await page.goto("/cart");
  await expect(page.getByLabel(`${CEMENT} quantity`, { exact: true })).toHaveValue("29");
  const emptied = page.waitForResponse((r) => r.request().method() === "PUT" && new URL(r.url()).pathname === "/api/v1/cart" && r.request().postDataJSON().items.length === 0);
  await page.getByRole("button", { name: `Remove ${CEMENT}` }).click();
  await emptied;
});

test("help is one tap away, and Back closes it without leaving the page", async ({ page }) => {
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/profile");
  await page.getByRole("button", { name: /Help/ }).click();
  const help = page.getByRole("dialog", { name: "How can we help?" });
  for (const phone of ["+919956886527", "+916291782061"]) await expect(help.locator(`a[href="tel:${phone}"]`)).toBeVisible();
  await expect(help.getByRole("link", { name: "Chat on WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/919956886527\?text=/);
  await page.goBack();
  await expect(help).toHaveCount(0);
  await expect(page).toHaveURL(/\/profile$/);
});

test("one tap on Save is enough, also while a field is still wrong", async ({ page }) => {
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/addresses");
  await page.getByRole("button", { name: "Add new address" }).click();
  const sheet = page.getByRole("dialog", { name: "New address" });
  await sheet.getByLabel("Site address").fill("Plot 5, near the school");
  await sheet.getByLabel("Mobile number").fill("98"); // the cursor is still in it when Save is tapped
  await sheet.getByRole("button", { name: "Save address" }).click();
  await expect(sheet.getByText("Please enter a 10-digit mobile number.")).toBeVisible();
  await expect(sheet.getByText("Please enter a 6-digit pincode.")).toBeVisible();
  await expect(sheet.getByLabel("Mobile number")).toBeFocused();
});
