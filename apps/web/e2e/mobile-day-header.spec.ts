import { addDays, format } from "date-fns";
import { expect, test } from "playwright/test";
import {
  createSpace,
  openSpace,
  signupUser,
  uniqueE2EName,
} from "./helpers.ts";

test.use({ viewport: { width: 320, height: 640 }, hasTouch: true });

test("the mobile day header stays on one row and navigates by calendar", async ({
  page,
}) => {
  const space = uniqueE2EName("Mobile day header");
  await signupUser(page);
  await createSpace(page, space);
  await openSpace(page, space);

  const header = page.locator("header[data-command-palette-swipe-region]");
  const title = header.getByRole("heading").getByRole("button");
  await expect(title).toHaveText("Today");

  // A wrapped second row would make the header about twice this tall.
  const bounds = await header.boundingBox();
  expect(bounds?.height).toBeLessThanOrEqual(56);
  const options = await header
    .getByRole("button", { name: "Filters and sorting" })
    .boundingBox();
  if (!options) throw new Error("Options button is missing");
  expect(options.x + options.width).toBeLessThanOrEqual(320);

  const jumpToToday = page.getByRole("link", { name: "Jump to today" });
  // Tapping the date line opens the calendar as well as tapping the title.
  await header.getByRole("status").tap({ force: true });
  await expect(page.getByRole("grid")).toBeVisible();
  await expect(jumpToToday).toHaveCount(0);
  await page.keyboard.press("Escape");

  const today = new Date();
  await header.getByRole("link", { name: "Next day" }).tap();
  await expect(title).toHaveText("Tomorrow");
  await expect(header.getByRole("status")).toContainText(
    format(addDays(today, 1), "EEE, MMM d"),
  );

  await title.tap();
  await jumpToToday.tap();
  await expect(title).toHaveText("Today");
  await expect(page.getByRole("grid")).toHaveCount(0);

  await title.tap();
  await page.getByRole("button", { name: "Go to the Next Month" }).tap();
  await page
    .getByRole("grid")
    .getByRole("button", { name: /\b15th\b/ })
    .tap();
  await expect(page).toHaveURL(/\/dates\/\d{4}-\d{2}-15$/);
  await expect(page.getByRole("grid")).toHaveCount(0);

  await header.getByRole("button", { name: "Filters and sorting" }).tap();
  await page.getByRole("button", { name: "Sort tasks" }).tap();
  await page.getByRole("menuitemradio", { name: "Alphabetical" }).tap();
  await expect(
    header.getByRole("button", { name: "Filters and sorting" }),
  ).toHaveAttribute("title", "Sort: Alphabetical");
});
