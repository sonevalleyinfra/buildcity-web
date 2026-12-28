import { test, expect } from "../fixtures.mjs";
import { ADMIN, passwordFor } from "../api.mjs";

const box = async (locator) => {
  const { x, y, width, height } = await locator.boundingBox();
  return { left: x, top: y, right: x + width, bottom: y + height };
};
const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

test("the Categories screen fits a phone, and its heading and button share one row on a computer", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/vendor/login");
  await page.getByPlaceholder("10-digit number").fill(ADMIN.phone);
  await page.getByPlaceholder("Enter password").fill(passwordFor(ADMIN));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin/);
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("dialog", { name: "Admin menu" }).getByRole("button", { name: "Categories", exact: true }).click();

  const title = page.getByRole("heading", { level: 1, name: "Categories" });
  const add = page.getByRole("button", { name: "Add category" });
  const row = page.getByTestId("category-row").first();
  const actions = ["Rename", "Hide", "Delete"].map((name) => row.getByRole("button", { name: new RegExp(`^${name} `) }));
  await expect(add).toBeVisible();
  await expect(actions[2]).toBeVisible();
  await page.evaluate(() => document.fonts.ready);

  for (const width of [320, 360, 390, 412]) {
    await page.setViewportSize({ width, height: 780 });
    const parts = [];
    for (const part of [title, add, row.getByRole("heading"), ...actions]) parts.push(await box(part));
    parts.forEach((a, i) => {
      expect(a.left, `left edge at ${width} px`).toBeGreaterThanOrEqual(0);
      expect(a.right, `right edge at ${width} px`).toBeLessThanOrEqual(width);
      parts.slice(i + 1).forEach((b) => expect(overlaps(a, b), `overlap at ${width} px`).toBe(false));
    });
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `page width at ${width} px`).toBeLessThanOrEqual(width);
  }

  // The form opens with the cursor in it; closing it untouched asks nothing
  await page.setViewportSize({ width: 360, height: 780 });
  await add.click();
  const form = page.getByRole("dialog", { name: "Add a category" });
  await expect(form.getByLabel("Name")).toBeFocused();
  await form.getByRole("button", { name: "Cancel" }).click();
  await expect(form).toHaveCount(0);

  await page.setViewportSize({ width: 1280, height: 800 });
  const [titleBox, addBox] = [await box(title), await box(add)];
  expect(titleBox.right).toBeLessThan(addBox.left);
  expect(titleBox.top).toBeLessThan(addBox.bottom);
  expect(addBox.top).toBeLessThan(titleBox.bottom);
});
