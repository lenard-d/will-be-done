import { expect, test, type Page } from "playwright/test";
import {
  createSpace,
  createTodayTask,
  dailyTaskItem,
  openSpace,
  signInUser,
  signupUser,
  stashTaskItem,
  uniqueE2EName,
} from "./helpers.ts";

const earlierDays = (page: Page) =>
  page.getByRole("region", { name: "Earlier days" });
const earlierRow = (page: Page, title: string) =>
  earlierDays(page).getByRole("listitem", { name: title });
const summary = (page: Page) =>
  earlierDays(page).getByRole("button", { name: /open from earlier days/ });

/** Plans the titles for yesterday, first title on top, and returns to today. */
async function planYesterday(page: Page, titles: string[]) {
  const todayUrl = page.url();
  await page.getByRole("link", { name: "Previous day" }).click();
  await expect(
    page.getByRole("heading", { name: "Yesterday", level: 1 }),
  ).toBeVisible();
  // A yesterday page shows its own tasks, not the ones before it.
  await expect(earlierDays(page)).toHaveCount(0);
  for (const title of [...titles].reverse()) await createTodayTask(page, title);
  await page.goto(todayUrl);
}

test("plans yesterday's open tasks with the keyboard and undoes the last step", async ({
  page,
}) => {
  await signupUser(page);
  const space = uniqueE2EName("Earlier keyboard");
  await createSpace(page, space);
  await openSpace(page, space);
  await createTodayTask(page, "Today only");
  await planYesterday(page, ["Read chapter", "Pay rent", "Book dentist"]);

  await expect(summary(page)).toHaveText("3 open from earlier days");
  // The selected card must not react to keys pressed in the earlier list.
  await dailyTaskItem(page, "Today only").click();
  await summary(page).focus();
  await page.keyboard.press("Enter");

  const todayButton = (title: string) =>
    earlierRow(page, title).getByRole("button", { name: "Today" });
  await todayButton("Read chapter").focus();
  await page.keyboard.press("Enter");
  await expect(dailyTaskItem(page, "Read chapter")).toBeVisible();
  // Focus goes to the next task, so a run of decisions needs no mouse.
  await expect(todayButton("Pay rent")).toBeFocused();

  await earlierRow(page, "Pay rent")
    .getByRole("button", { name: "Done" })
    .focus();
  await page.keyboard.press("KeyD");
  await expect(dailyTaskItem(page, "Today only")).toBeVisible();
  await page.keyboard.press("Space");
  await expect(earlierRow(page, "Pay rent")).toHaveCount(0);
  await expect(earlierDays(page).getByRole("status")).toHaveText(
    "Marked as done",
  );
  await expect(
    dailyTaskItem(page, "Today only").getByRole("checkbox"),
  ).not.toBeChecked();

  await earlierDays(page).getByRole("button", { name: "Undo" }).click();
  await expect(earlierRow(page, "Pay rent")).toBeVisible();
  await expect(
    earlierDays(page).getByRole("button", { name: "Undo" }),
  ).toHaveCount(0);

  await earlierRow(page, "Book dentist")
    .getByRole("button", { name: "Stash" })
    .click();
  await expect(earlierRow(page, "Book dentist")).toHaveCount(0);
  await expect(stashTaskItem(page, "Book dentist")).toHaveCount(1);
});

test("a double click or a held key acts on one task only", async ({ page }) => {
  await signupUser(page);
  const space = uniqueE2EName("Earlier double click");
  await createSpace(page, space);
  await openSpace(page, space);
  await planYesterday(page, ["Read chapter", "Pay rent", "Book dentist"]);
  await summary(page).click();

  await earlierRow(page, "Read chapter")
    .getByRole("button", { name: "Done" })
    .dblclick({ delay: 30 });
  await expect(earlierRow(page, "Read chapter")).toHaveCount(0);

  await earlierRow(page, "Pay rent")
    .getByRole("button", { name: "Today" })
    .focus();
  await page.keyboard.down("Enter");
  await expect(
    earlierRow(page, "Book dentist").getByRole("button", { name: "Today" }),
  ).toBeFocused();
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");

  await expect(dailyTaskItem(page, "Pay rent")).toBeVisible();
  await page.reload();
  await expect(summary(page)).toHaveText("1 open from earlier days");
});

test("shows the actions of a row on hover and on keyboard focus only", async ({
  page,
}) => {
  await signupUser(page);
  const space = uniqueE2EName("Earlier quiet rows");
  await createSpace(page, space);
  await openSpace(page, space);
  await planYesterday(page, ["Read chapter", "Pay rent"]);
  await expect(earlierRow(page, "Read chapter")).toHaveCount(0);
  await summary(page).click();

  const actions = (title: string) =>
    earlierRow(page, title).getByRole("button", { name: "Done" }).locator("..");
  await expect(actions("Read chapter")).toHaveCSS("opacity", "0");
  await earlierRow(page, "Read chapter").hover();
  await expect(actions("Read chapter")).toHaveCSS("opacity", "1");
  await earlierRow(page, "Pay rent")
    .getByRole("button", { name: "Done" })
    .focus();
  await expect(actions("Pay rent")).toHaveCSS("opacity", "1");
});

test("withdraws the undo offer after another change", async ({ page }) => {
  await signupUser(page);
  const space = uniqueE2EName("Earlier undo");
  await createSpace(page, space);
  await openSpace(page, space);
  await planYesterday(page, ["Read chapter"]);

  await summary(page).click();
  await earlierRow(page, "Read chapter")
    .getByRole("button", { name: "Today" })
    .click();
  await expect(
    earlierDays(page).getByRole("button", { name: "Undo" }),
  ).toBeVisible();

  await dailyTaskItem(page, "Read chapter").getByRole("checkbox").click();
  await expect(earlierDays(page)).toHaveCount(0);
});

test("moves everything to today on an offline phone and syncs it to a second device", async ({
  browser,
}) => {
  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await phone.newPage();
  const user = await signupUser(page);
  const space = uniqueE2EName("Earlier offline");
  await createSpace(page, space);
  await openSpace(page, space);
  await planYesterday(page, ["Read chapter", "Pay rent"]);

  const laptop = await browser.newContext();
  const second = await laptop.newPage();
  await signInUser(second, user);
  await openSpace(second, space);
  await expect(summary(second)).toHaveText("2 open from earlier days");

  await phone.setOffline(true);
  await summary(page).tap();
  await earlierDays(page)
    .getByRole("button", { name: "Move all 2 to today" })
    .tap();
  await expect(dailyTaskItem(page, "Pay rent")).toBeVisible();
  await expect(summary(page)).toHaveCount(0);
  await expect(summary(second)).toHaveText("2 open from earlier days");

  await phone.setOffline(false);
  await expect(dailyTaskItem(second, "Read chapter")).toBeVisible({
    timeout: 20_000,
  });
  await expect(dailyTaskItem(second, "Pay rent")).toBeVisible();
  await expect(earlierDays(second)).toHaveCount(0);
  await phone.close();
  await laptop.close();
});
