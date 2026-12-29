// The Categories page keeps the chosen category in the address, so Back and a refresh return to it (issue #158).
import path from "node:path";
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { REGION_NAME, STATE_DIR } from "../state.mjs";

test.use({ storageState: path.join(STATE_DIR, "customer.json") });

test("the chosen category survives a product visit and a refresh", async ({ page }) => {
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/categories");
  const chosen = page.getByRole("heading", { name: "Cement", exact: true, level: 1 });
  await expect(chosen).toHaveCount(0);

  await page.locator("main button").filter({ hasText: /^Cement/ }).first().click();
  await expect(page).toHaveURL(/\/categories\?cat=Cement$/);
  await expect(chosen).toBeVisible();

  await page.locator('main a[href*="/product/"]').first().click();
  await expect(page).toHaveURL(/\/product\//);
  await page.goBack();
  await expect(page).toHaveURL(/\/categories\?cat=Cement$/);
  await expect(chosen).toBeVisible();

  await page.reload();
  await expect(chosen).toBeVisible();

  // Back to everything: the choice leaves the address
  await page.getByRole("group", { name: "Categories" }).getByRole("button", { name: /^All/ }).click();
  await expect(page).toHaveURL(/\/categories$/);
  await expect(page.getByRole("heading", { name: "All products" })).toBeVisible();
});
