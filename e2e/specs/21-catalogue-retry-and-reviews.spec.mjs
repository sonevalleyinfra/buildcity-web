// The shop never looks empty when the products could not be loaded, and a delivered product can be reviewed once.
import path from "node:path";
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { PRODUCT_NAME, REGION_NAME, STATE_DIR } from "../state.mjs";

test("products that can't be loaded show a retry, not an empty shop", async ({ page }) => {
  await autoPickRegion(page, REGION_NAME);
  let down = true;
  await page.route("**/api/v1/public-catalog", (route) =>
    down ? route.fulfill({ status: 503, contentType: "application/json", body: '{"error":"down"}' }) : route.continue()
  );
  const problem = page.getByRole("heading", { name: "Products couldn't be loaded" });
  for (const address of ["/", "/categories", "/search?q=cement"]) {
    await page.goto(address);
    await expect(problem).toBeVisible();
    await expect(page.getByText(/No products in|coming soon|No results for/)).toHaveCount(0);
  }
  down = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("link").filter({ hasText: PRODUCT_NAME }).first()).toBeVisible();
  await expect(problem).toHaveCount(0);
});

test.describe("reviews", () => {
  test.use({ storageState: path.join(STATE_DIR, "customer.json") });

  test("a customer reviews a delivered product once", async ({ page }) => {
    await autoPickRegion(page, REGION_NAME);
    await page.goto("/search?q=cement");
    await page.getByRole("link").filter({ hasText: PRODUCT_NAME }).first().click();
    await page.getByRole("button", { name: "Write a review" }).click();
    await expect(page.getByText("Your review is shown with your account name")).toBeVisible();
    await page.getByPlaceholder(/Share your experience/).fill("Fresh bags, delivered to the site.");
    await page.getByRole("button", { name: "Submit Review" }).click();
    await expect(page.getByText("Thanks! Your review is now live.")).toBeVisible();

    // A second try from a browser that has forgotten the first one: the server says no, in plain words
    await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("buildcity_reviewed_")).forEach((k) => localStorage.removeItem(k)));
    await page.reload();
    await page.getByRole("button", { name: "Write a review" }).click();
    await page.getByPlaceholder(/Share your experience/).fill("Once more.");
    await page.getByRole("button", { name: "Submit Review" }).click();
    await expect(page.getByRole("alert").getByText("You have already reviewed this product.")).toBeVisible();
  });
});
