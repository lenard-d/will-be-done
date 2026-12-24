import { expect, test } from "playwright/test";
import {
  createSpace,
  openSpace,
  signupUser,
  uniqueE2EName,
} from "./helpers.ts";

test.use({ viewport: { width: 320, height: 740 }, hasTouch: true });

test("mobile column actions share the title row and open from one menu", async ({
  page,
}) => {
  const space = uniqueE2EName("Mobile column actions");
  await signupUser(page);
  await createSpace(page, space);
  await openSpace(page, space);
  await page.locator('[data-sidebar="trigger"]').tap();
  await page.getByRole("link", { name: "All tasks", exact: true }).tap();
  await page.getByRole("button", { name: "Add column", exact: true }).tap();
  const dialog = page.getByRole("dialog", { name: "Column name", exact: true });
  await dialog
    .getByRole("textbox")
    .fill("A column title that is much too long");
  await dialog.getByRole("button", { name: "Confirm" }).tap();

  const column = page.locator("[data-all-tasks-column]").last();
  await column.scrollIntoViewIfNeeded();
  const actions = column.getByRole("button", { name: "Column actions" });
  const title = await column
    .getByRole("button", { name: /^A column title/ })
    .boundingBox();
  const menu = await actions.boundingBox();
  if (!title || !menu) throw new Error("Column header is missing");
  // Same row: the vertical centers match and nothing overlaps.
  expect(title.y + title.height / 2).toBeCloseTo(menu.y + menu.height / 2, 0);
  expect(title.x + title.width).toBeLessThanOrEqual(menu.x);

  await actions.tap();
  await expect(
    page.getByRole("menuitem", { name: "Move column right" }),
  ).toBeDisabled();
  await page.getByRole("menuitem", { name: "Edit column name" }).tap();
  await expect(dialog.getByRole("textbox")).toBeFocused();
  await dialog.getByRole("textbox").fill("Work");
  await dialog.getByRole("button", { name: "Confirm" }).tap();
  await expect(
    column.getByRole("button", { name: "Work", exact: true }),
  ).toBeVisible();

  await actions.tap();
  await page.getByRole("menuitem", { name: "Delete column" }).tap();
  await expect(page.locator("[data-all-tasks-column]")).toHaveCount(1);
});
