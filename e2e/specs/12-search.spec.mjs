// Search finds what a customer types: while typing, word by word, by thickness, by local word and despite a small typo.
import path from "node:path";
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { PRODUCT_NAME, REGION_NAME, STATE_DIR } from "../state.mjs";

test.use({ storageState: path.join(STATE_DIR, "customer.json") });

test("search finds products as the customer types", async ({ page }) => {
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/categories");
  await page.goto("/search");
  const box = page.getByRole("searchbox").first();
  const product = page.getByRole("link").filter({ hasText: PRODUCT_NAME }).first();
  const heading = (text) => page.getByRole("heading", { level: 1, name: text });

  // Results follow the typing, with no Enter, and the search is kept in the address
  await box.fill("cem");
  await expect(product).toBeVisible();
  await expect(page).toHaveURL(/\/search\?q=cem$/);

  // Words are matched one by one, in any order: the old search needed the exact phrase
  await box.fill("50kg test");
  await expect(heading("Results for “50kg test”")).toBeVisible();
  await expect(product).toBeVisible();

  // A local word and a thickness find the TMT added by the mart spec
  await box.fill("sariya 12 mm");
  await expect(heading("Results for “sariya 12 mm”")).toBeVisible();
  await expect(page.getByRole("link").filter({ hasText: "E2E Alpha" }).first()).toBeVisible();
  await expect(product).toHaveCount(0);

  // A small spelling mistake is searched as the nearest word, and says so
  await box.fill("cemnt");
  await expect(heading("Results for “cement”")).toBeVisible();
  await expect(page.getByText("Nothing matched “cemnt”.")).toBeVisible();
  await expect(product).toBeVisible();

  // Nothing on sale: the page offers what is, and a tap searches for it
  await box.fill("paint");
  await expect(page.getByRole("heading", { name: "No results for “paint”" })).toBeVisible();
  await page.getByRole("list", { name: "Suggested searches" }).getByRole("link", { name: "E2E Category", exact: true }).click();
  await expect(page).toHaveURL(/\/search\?q=E2E(%20|\+)Category$/);
  await expect(product).toBeVisible();

  // Typing did not pile up history: Back undoes the tap, then leaves Search
  await page.goBack();
  await expect(page).toHaveURL(/\/search\?q=paint$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/categories$/);
});
