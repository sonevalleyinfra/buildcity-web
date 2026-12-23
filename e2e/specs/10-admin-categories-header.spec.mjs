import { test, expect } from "../fixtures.mjs";
import { ADMIN, passwordFor } from "../api.mjs";

const box = async (locator) => {
  const { x, y, width, height } = await locator.boundingBox();
  return { left: x, top: y, right: x + width, bottom: y + height };
};
const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

test("the Categories header fits a phone and stays on one row on a computer", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/vendor/login");
  await page.getByPlaceholder("10-digit number").fill(ADMIN.phone);
  await page.getByPlaceholder("Enter password").fill(passwordFor(ADMIN));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin/);
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("dialog", { name: "Admin menu" }).getByRole("button", { name: "Categories", exact: true }).click();

  const header = page.getByTestId("categories-header");
  const title = header.getByRole("heading", { name: "Categories" });
  const assign = header.getByRole("button", { name: "Auto-Assign Subcategories" });
  const add = header.getByRole("button", { name: "Add category" });
  await expect(add).toBeVisible();
  await page.evaluate(() => document.fonts.ready);

  for (const width of [320, 360, 390, 412]) {
    await page.setViewportSize({ width, height: 780 });
    const card = await box(header);
    const parts = [await box(title), await box(assign), await box(add)];
    for (const part of parts) {
      expect(part.left, `left edge at ${width} px`).toBeGreaterThanOrEqual(card.left);
      expect(part.right, `right edge at ${width} px`).toBeLessThanOrEqual(card.right);
    }
    expect(overlaps(parts[0], parts[1]) || overlaps(parts[0], parts[2]) || overlaps(parts[1], parts[2]), `overlap at ${width} px`).toBe(false);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `page width at ${width} px`).toBeLessThanOrEqual(width);
  }

  await page.setViewportSize({ width: 360, height: 780 });
  const nameField = page.getByPlaceholder(/^Category Name/);
  await add.click();
  await expect(nameField).toBeVisible();
  await add.click();
  await expect(nameField).toHaveCount(0);

  await page.setViewportSize({ width: 1280, height: 800 });
  const [titleBox, assignBox, addBox] = [await box(title), await box(assign), await box(add)];
  expect(titleBox.right).toBeLessThan(assignBox.left);
  expect(assignBox.right).toBeLessThan(addBox.left);
  expect(assignBox.top).toBe(addBox.top);
  expect(titleBox.top).toBeLessThan(addBox.bottom);
  expect(addBox.top).toBeLessThan(titleBox.bottom);
});
