// What a signed-in customer does while their cart is still loading must not be lost (issue #104).
import path from "node:path";
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { PRODUCT_NAME, REGION_NAME, STATE_DIR } from "../state.mjs";

test.use({ storageState: path.join(STATE_DIR, "customer.json") });

const isCart = (url) => new URL(url).pathname === "/api/v1/cart";

// Keeps the server's cart from arriving until release() is called
async function holdCart(page) {
  let release;
  const held = new Promise((resolve) => (release = resolve));
  await page.route((url) => isCart(url.href), async (route) => {
    if (route.request().method() === "GET") await held;
    await route.continue().catch(() => {}); // the page has moved on
  });
  return release;
}

// The save that follows once the cart has loaded; returns the quantity of each line
async function savedAfter(page, release) {
  const saved = page.waitForResponse((r) => isCart(r.url()) && r.request().method() === "PUT");
  release();
  const items = (await (await saved).json()).cartItems;
  await page.unrouteAll({ behavior: "ignoreErrors" });
  return items.map((i) => [i.name, i.qty]);
}

test("changes made while the cart is loading are kept", async ({ page }) => {
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/categories?cat=Cement");
  const href = await page.locator('a[href*="/product/"]').filter({ hasText: PRODUCT_NAME }).first().getAttribute("href");

  // Add, then open the cart page, all before the server has answered
  let release = await holdCart(page);
  await page.goto(href);
  await page.getByRole("button", { name: "Add to Cart", exact: true }).click();
  await expect(page.getByRole("button", { name: /Added to Cart/ })).toBeVisible();
  await page.goto("/cart");
  await expect(page.getByText(PRODUCT_NAME).first()).toBeVisible();
  expect(await savedAfter(page, release)).toEqual([[PRODUCT_NAME, 1]]);
  await expect(page.getByText(PRODUCT_NAME).first()).toBeVisible();

  // Change the quantity
  release = await holdCart(page);
  await page.reload();
  await page.getByRole("button", { name: "Increase quantity" }).first().click();
  expect(await savedAfter(page, release)).toEqual([[PRODUCT_NAME, 2]]);

  // Remove: the server still has the product, but it must not come back
  release = await holdCart(page);
  await page.reload();
  await page.getByRole("button", { name: `Remove ${PRODUCT_NAME}` }).first().click();
  expect(await savedAfter(page, release)).toEqual([]);
  await expect(page.getByText("Your cart is empty")).toBeVisible();
});
