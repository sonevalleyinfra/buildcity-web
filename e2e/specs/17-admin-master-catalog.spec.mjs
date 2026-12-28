// Admin → Master products: search, filters, and one form that can't give a cement two types (issue #189).
import { test, expect } from "../fixtures.mjs";
import { ADMIN, VENDOR, apiFetch, partnerToken, passwordFor } from "../api.mjs";
import { runId } from "../state.mjs";

test("admin finds a product, corrects its cement type and adds a new one", async ({ page }) => {
  const token = await partnerToken(ADMIN);
  const brand = `Zeta${runId()}`;
  const wrongName = `${brand} Champion PPC`;
  const newName = `${brand} Gold`;
  const { categories } = (await apiFetch("/api/v1/public-catalog")).json;
  const cement = categories.find((c) => c.name === "Cement") || (await apiFetch("/api/v1/categories", { token, method: "POST", body: { name: "Cement" } })).json;
  const made = await apiFetch("/api/v1/master-products", {
    token,
    method: "POST",
    body: { name: wrongName, categoryId: cement.id, subCategoryName: "OPC 43", brand, type: "PPC", grade: "PPC Cement", unit: "50kg Bag", suggestedPrice: 350, imageUrl: "/categories/cement.png" },
  });
  expect(made.status).toBe(201);
  const ids = [made.json.id];
  const saved = async (name) => (await apiFetch("/api/v1/public-catalog")).json.masterProducts.find((p) => p.name === name);

  try {
    await page.goto("/vendor/login");
    await page.getByPlaceholder("10-digit number").fill(ADMIN.phone);
    await page.getByPlaceholder("Enter password").fill(passwordFor(ADMIN));
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/admin/);
    await page.getByRole("button", { name: "Master products" }).click();

    const rows = page.getByTestId("master-row");
    await page.getByRole("searchbox").fill(wrongName);
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText("Filed under OPC 43, but the name says PPC.");

    await page.getByRole("button", { name: `Edit ${wrongName}` }).click();
    const form = page.getByRole("dialog", { name: "Edit master product" });
    await expect(form.getByText("Please check before saving")).toBeVisible();
    await form.getByLabel("Cement type").selectOption("PPC");
    await expect(form.getByText("Please check before saving")).toHaveCount(0);
    await form.getByRole("button", { name: "Save changes" }).click();
    await expect(form).toHaveCount(0);
    await expect.poll(async () => (await saved(wrongName))?.subCategoryName).toBe("PPC");
    expect(await saved(wrongName)).toMatchObject({ type: "PPC Cement", grade: "PPC (IS 1489 Part 1)", suggestedPrice: "350", description: null });
    await expect(page.getByText(`${wrongName} is saved.`)).toBeVisible();
    await expect(rows).not.toContainText("Filed under");

    await page.getByRole("button", { name: "New product" }).click();
    const add = page.getByRole("dialog", { name: "New master product" });
    await add.getByLabel("Category", { exact: true }).selectOption("Cement");
    // Nothing is guessed for the admin
    await expect(add.getByLabel("Brand")).toHaveValue("");
    await expect(add.getByLabel("Suggested price")).toHaveValue("");
    await add.getByLabel("Product name").fill(`  ${newName} `);
    await add.getByLabel("Brand").fill(brand);
    await add.getByLabel("Suggested price").fill("360");
    await add.getByRole("button", { name: "Cement", exact: true }).click();
    await add.getByRole("button", { name: "Add product" }).click();
    await expect(add.getByText("Choose the cement type.")).toBeVisible();
    await expect(add.getByLabel("Cement type")).toBeFocused();
    await add.getByLabel("Cement type").selectOption("OPC 53");
    await add.getByRole("button", { name: "Add product" }).click();
    await expect(add).toHaveCount(0);
    await expect.poll(async () => (await saved(newName))?.type).toBe("OPC 53 Cement");
    ids.push((await saved(newName)).id);
  } finally {
    for (const id of ids) await apiFetch(`/api/v1/master-products/${id}`, { token, method: "DELETE" }).catch(() => {});
  }
});

test("the form always asks for a sub-category, and a typed one is saved to its category", async ({ page }) => {
  const token = await partnerToken(ADMIN);
  const catalog = async () => (await apiFetch("/api/v1/public-catalog")).json;
  const post = async (path, body) => (await apiFetch(path, { token, method: "POST", body })).json;
  // Digits only: letters in a run id can spell "tmt", which would make this a steel category
  const plainName = `Bricks ${parseInt(runId(), 36)}`;
  const productName = `Red Brick ${runId()}`;
  const already = (await catalog()).categories.find((c) => c.name === "Sand & Aggregate");
  const sand = already || (await post("/api/v1/categories", { name: "Sand & Aggregate" }));
  const plain = await post("/api/v1/categories", { name: plainName });
  let made;
  let sub;

  try {
    await page.goto("/vendor/login");
    await page.getByPlaceholder("10-digit number").fill(ADMIN.phone);
    await page.getByPlaceholder("Enter password").fill(passwordFor(ADMIN));
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/admin/);
    await page.getByRole("button", { name: "Master products" }).click();
    await page.getByRole("button", { name: "New product" }).click();
    const add = page.getByRole("dialog", { name: "New master product" });

    await add.getByLabel("Category", { exact: true }).selectOption("Sand & Aggregate");
    await add.getByLabel("Sub-category").selectOption("Gitti");

    await add.getByLabel("Category", { exact: true }).selectOption(plainName);
    await expect(add.getByLabel("Sub-category")).toHaveValue("");
    await add.getByLabel("Sub-category").fill("Red Bricks");
    await add.getByLabel("Product name").fill(productName);
    await add.getByLabel("Brand").fill("Local");
    await add.getByLabel("Unit the price is for").fill("Piece");
    await add.getByLabel("Suggested price").fill("9");
    await add.getByRole("button", { name: "Cement", exact: true }).click();
    await add.getByRole("button", { name: "Add product" }).click();
    await expect(add).toHaveCount(0);

    await expect.poll(async () => (made = (await catalog()).masterProducts.find((p) => p.name === productName))?.subCategoryName).toBe("Red Bricks");
    sub = (await apiFetch(`/api/v1/subcategories?categoryId=${plain.id}`)).json[0];
    expect(sub.name).toBe("Red Bricks");
    expect(made.subCategoryId).toBe(sub.id);
  } finally {
    const drop = (path) => apiFetch(path, { token, method: "DELETE" }).catch(() => {});
    if (made) await drop(`/api/v1/master-products/${made.id}`);
    if (sub) await drop(`/api/v1/subcategories/${sub.id}`);
    await drop(`/api/v1/categories/${plain.id}`);
    if (!already) await drop(`/api/v1/categories/${sand.id}`);
  }
});

test("the suggested price is optional, and vendors then start from an empty price", async ({ page }, info) => {
  const token = await partnerToken(ADMIN);
  const name = `Free Price ${runId()}`;
  const catalog = async () => (await apiFetch("/api/v1/public-catalog")).json;
  const category = (await catalog()).categories.find((c) => c.name === "E2E Category");
  const signIn = async (account, home) => {
    await page.goto("/vendor/login");
    await page.getByPlaceholder("10-digit number").fill(account.phone);
    await page.getByPlaceholder("Enter password").fill(passwordFor(account));
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(home);
  };
  let id;
  try {
    const made = await apiFetch("/api/v1/master-products", { token, method: "POST", body: { name, categoryId: category.id, subCategoryName: "Loose", brand: "Free", unit: "Bag", suggestedPrice: 50, imageUrl: "/categories/cement.png" } });
    id = made.json.id;
    await signIn(ADMIN, /\/admin/);
    await page.getByRole("button", { name: "Master products" }).click();
    await page.getByRole("searchbox").fill(name);
    await page.getByRole("button", { name: `Edit ${name}` }).click();
    const form = page.getByRole("dialog", { name: "Edit master product" });
    await form.getByLabel("Suggested price").fill("");
    await form.getByLabel("Suggested price").scrollIntoViewIfNeeded();
    await form.screenshot({ path: info.outputPath("form.png") });
    await form.getByRole("button", { name: "Save changes" }).click();
    await expect(form).toHaveCount(0);
    await expect(page.getByTestId("master-row")).toContainText("No suggested price");
    await expect.poll(async () => Number((await catalog()).masterProducts.find((p) => p.id === id).suggestedPrice)).toBe(0);

    await page.context().clearCookies();
    await page.evaluate(() => localStorage.clear());
    await signIn(VENDOR, /\/vendor\/dashboard/);
    await page.getByRole("button", { name: "Add product" }).first().click();
    const row = page.locator("[id^=catalog-product-row-]").filter({ hasText: name });
    await expect(row).toContainText("You set the price");
    await row.getByRole("button", { name: "Add", exact: true }).click();
    const offer = page.getByRole("dialog", { name });
    const price = offer.getByLabel("Selling price");
    await expect(offer.getByLabel("MRP")).toHaveValue("");
    await expect(price).toHaveValue("");
    await expect(offer.getByText("Customers see")).toHaveCount(0);
    await offer.getByLabel("MRP").fill("80");
    await expect(price).toHaveValue(""); // no price is made up for the shop
    await offer.getByRole("button", { name: "Send for review" }).click();
    await expect(offer.getByText("Enter your price.")).toBeVisible();
    await expect(price).toBeFocused();
    await price.fill("72");
    await expect(offer.getByText("Customers see")).toBeVisible();
    await offer.screenshot({ path: info.outputPath("vendor.png") });

    // Lower rates for packs: each starts at the price of one, and the shop sees what a pack costs
    await offer.getByRole("switch", { name: /Lower price for bigger packs/ }).click();
    await offer.getByRole("checkbox", { name: "20 bags" }).check();
    const pack = offer.getByRole("textbox", { name: "20 bags" });
    await expect(pack).toHaveValue("72");
    await pack.fill("81");
    await offer.getByRole("button", { name: "Send for review" }).click();
    await expect(offer.getByText("Can't be more than the MRP of ₹80.")).toBeVisible();
    await pack.fill("68.50");
    await expect(offer.getByText("₹1,370 for 20 bags, 14% off the MRP")).toBeVisible();
    await offer.getByLabel("Stock").fill("400");
    await offer.screenshot({ path: info.outputPath("vendor-packs.png") });
    await offer.getByRole("button", { name: "Send for review" }).click();
    await expect(page.getByText(`${name} is sent for review.`)).toBeVisible();
    const listing = (await apiFetch("/api/v1/vendor/listings", { token })).json.find((l) => l.name === name);
    expect([Number(listing.price), Number(listing.mrp), listing.stockQty, listing.approvalStatus]).toEqual([72, 80, 400, "PENDING_REVIEW"]);
    expect(listing.customPacks).toMatchObject({ bulkEnabled: true, packs: [{ qty: 20, price: 1370, mrp: 1600 }] });
    // Out of the way of the other tests; a listing can't be deleted
    await apiFetch(`/api/v1/vendor/listings/${listing.id}/status`, { token, method: "PATCH", body: { approvalStatus: "REJECTED" } });
  } finally {
    if (id) await apiFetch(`/api/v1/master-products/${id}`, { token, method: "DELETE" }).catch(() => {});
  }
});
