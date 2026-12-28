import { expect, test, type Page } from "playwright/test";
import {
  createProject,
  createSpace,
  createTodayTask,
  dailyTaskItem,
  openSpace,
  projectSidebarLink,
  projectTaskItem,
  signInUser,
  signupUser,
  uniqueE2EName,
} from "./helpers.ts";

const preview = (page: Page) =>
  page.getByRole("status", { name: "Quick entry" });
const titleField = (page: Page) => page.getByLabel("Edit task title");

async function openNewSpace(page: Page, name: string) {
  const user = await signupUser(page);
  const space = uniqueE2EName(name);
  await createSpace(page, space);
  await openSpace(page, space);
  return { user, space };
}

async function typeNewTask(page: Page, text: string) {
  await page.getByRole("button", { name: "Add task" }).click();
  await titleField(page).pressSequentially(text);
}

test("plans a new task from its title and undoes it in one step", async ({
  page,
  browser,
}) => {
  const { user, space } = await openNewSpace(page, "Quick entry");
  await createTodayTask(page, "Laundry");
  await typeNewTask(page, "Sheet 9 morgen 14:00 90m");

  await expect(preview(page)).toContainText("Sheet 9");
  await expect(preview(page)).toContainText("14:00");
  await expect(preview(page)).toContainText("1 h 30 min");
  await page.keyboard.press("Enter");

  // The task left today, so the keyboard goes on with the next one.
  await expect(titleField(page)).toHaveCount(0);
  await expect(dailyTaskItem(page, "Sheet 9")).toHaveCount(0);
  await expect(dailyTaskItem(page, "Laundry")).toBeFocused();

  await page.getByRole("link", { name: "Next day" }).click();
  const planned = dailyTaskItem(page, "Sheet 9");
  await expect(planned.getByTestId("task-time")).toHaveText("14:00");
  await planned.click();
  await page.keyboard.press("KeyV");
  await expect(page.getByLabel("Length", { exact: true })).toHaveValue("90");
  await page.keyboard.press("Escape");

  // The other device gets the finished task, not the typed text.
  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  await signInUser(other, user);
  await openSpace(other, space);
  await other.getByRole("link", { name: "Next day" }).click();
  await expect(
    dailyTaskItem(other, "Sheet 9").getByTestId("task-time"),
  ).toHaveText("14:00");
  await otherContext.close();

  await planned.click();
  await page.keyboard.press("ControlOrMeta+KeyZ");
  await expect(planned).toHaveCount(0);
  await page.getByRole("link", { name: "Previous day" }).click();
  await expect(dailyTaskItem(page, "Sheet 9 morgen 14:00 90m")).toBeVisible();
});

test("Escape keeps the text, and an existing title is never read", async ({
  page,
}) => {
  await openNewSpace(page, "Quick entry text");
  await typeNewTask(page, "Watch Friday 2h");
  await expect(preview(page)).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(preview(page)).toHaveCount(0);
  await expect(titleField(page)).toBeFocused();
  // More text in the same edit stays text too.
  await titleField(page).pressSequentially(" tomorrow");
  await expect(preview(page)).toHaveCount(0);
  await page.keyboard.press("Enter");

  const card = dailyTaskItem(page, "Watch Friday 2h tomorrow");
  await expect(card).toBeVisible();
  await expect(card.getByTestId("task-time")).toHaveCount(0);

  await card.getByText("Watch Friday 2h tomorrow").dblclick();
  await titleField(page).pressSequentially(" 90m");
  await expect(preview(page)).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(
    dailyTaskItem(page, "Watch Friday 2h tomorrow 90m"),
  ).toBeVisible();
});

test("leaving the field saves the typed text only", async ({ page }) => {
  await openNewSpace(page, "Quick entry blur");
  await typeNewTask(page, "Groceries tomorrow");
  await expect(preview(page)).toBeVisible();
  await page.getByRole("heading", { name: "Today", level: 1 }).click();

  await expect(titleField(page)).toHaveCount(0);
  await expect(dailyTaskItem(page, "Groceries tomorrow")).toBeVisible();
});

test("a time without a day means today for an unplanned task, also offline", async ({
  page,
  context,
}) => {
  await openNewSpace(page, "Quick entry project");
  const todayUrl = page.url();
  await createProject(page, "Course");
  await projectSidebarLink(page, "Course").click();
  await expect(page.locator("[data-focus-placeholder]").first()).toBeAttached();
  await context.setOffline(true);
  await page.locator("[data-focus-placeholder]").first().focus();
  await page.keyboard.press("KeyO");
  await titleField(page).pressSequentially("Tutorial um 16 Uhr");
  await expect(preview(page)).toContainText("Today");
  await page.keyboard.press("Enter");

  const card = projectTaskItem(page, "Tutorial");
  await expect(card).toBeFocused();
  await expect(card).not.toContainText("Uhr");

  await context.setOffline(false);
  await page.goto(todayUrl);
  await expect(
    dailyTaskItem(page, "Tutorial").getByTestId("task-time"),
  ).toHaveText("16:00");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true });

  test("the button keeps the text without closing the field", async ({
    page,
  }) => {
    await openNewSpace(page, "Quick entry phone");
    await typeNewTask(page, "Exercise sheet for algorithms übermorgen 9:30 2h");
    await expect(preview(page)).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);

    await page.getByRole("button", { name: "Keep as text" }).tap();
    await expect(preview(page)).toHaveCount(0);
    await expect(titleField(page)).toBeFocused();
  });
});
