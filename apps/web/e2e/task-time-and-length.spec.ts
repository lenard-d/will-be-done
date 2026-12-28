import { expect, test, type Page } from "playwright/test";
import {
  createSpace,
  createTodayTask,
  dailyTaskItem,
  openDetailsPanel,
  openSpace,
  openTaskDetails,
  signInUser,
  signupUser,
  uniqueE2EName,
} from "./helpers.ts";

const cardTime = (page: Page, title: string) =>
  dailyTaskItem(page, title).getByTestId("task-time");
const pageMeta = (page: Page) =>
  page.locator("header[data-command-palette-swipe-region]").getByRole("status");

test("sets time and length with the keyboard, as one undo step each", async ({
  page,
}) => {
  await signupUser(page);
  const space = uniqueE2EName("Time keyboard");
  await createSpace(page, space);
  await openSpace(page, space);
  const card = await createTodayTask(page, "Exercise sheet");
  await createTodayTask(page, "Laundry");
  await card.click();

  await page.keyboard.press("KeyW");
  const time = openDetailsPanel(page).getByLabel("Time", { exact: true });
  await expect(time).toBeFocused();
  // The digits also are task shortcuts (1, 2 and 3 color the card).
  await page.keyboard.type("0213PM");
  await expect(cardTime(page, "Exercise sheet")).toHaveText("14:13");

  await openDetailsPanel(page)
    .getByLabel("Length", { exact: true })
    .selectOption("90");
  await expect(cardTime(page, "Exercise sheet")).toHaveText("14:13·1 h 30 min");
  await expect(pageMeta(page)).toContainText(
    "1 h 30 min to do + 1 without length",
  );

  await page.keyboard.press("Escape");
  await expect(card).toBeFocused();
  await page.keyboard.press("ControlOrMeta+KeyZ");
  await expect(cardTime(page, "Exercise sheet")).toHaveText("14:13");
  await page.keyboard.press("ControlOrMeta+KeyZ");
  await expect(cardTime(page, "Exercise sheet")).toHaveCount(0);
});

test("keeps the saved time when the field is left half filled", async ({
  page,
}) => {
  await signupUser(page);
  const space = uniqueE2EName("Time half filled");
  await createSpace(page, space);
  await openSpace(page, space);
  const card = await createTodayTask(page, "Tutorial");
  await card.click();
  await page.keyboard.press("KeyW");
  const panel = openDetailsPanel(page);
  const time = panel.getByLabel("Time", { exact: true });
  await time.fill("16:15");
  await expect(cardTime(page, "Tutorial")).toHaveText("16:15");

  await panel.getByLabel("Length", { exact: true }).focus();
  await time.focus();
  await page.keyboard.press("Backspace");
  await panel.getByLabel("Length", { exact: true }).focus();
  await expect(time).toHaveValue("16:15");
  await page.reload();
  await expect(cardTime(page, "Tutorial")).toHaveText("16:15");

  await dailyTaskItem(page, "Tutorial").click();
  await panel.getByRole("button", { name: "Remove time" }).click();
  await expect(cardTime(page, "Tutorial")).toHaveCount(0);
});

test("shows what an agent planned and syncs an offline phone edit", async ({
  browser,
  request,
}) => {
  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await phone.newPage();
  const user = await signupUser(page);
  const space = uniqueE2EName("Time agent");
  await createSpace(page, space);
  await openSpace(page, space);
  await createTodayTask(page, "Review pull request");

  // An agent writes through the public API, with a length the list lacks.
  const token = await page.evaluate(() => localStorage.getItem("auth_token"));
  const spaceId = page.url().match(/spaces\/([^/]+)/)?.[1];
  const date = page.url().match(/dates\/([\d-]+)/)?.[1];
  const headers = { authorization: `Bearer ${token}` };
  const apiPort = process.env.PLAYWRIGHT_API_PORT ?? "3200";
  const tasksUrl = `http://127.0.0.1:${apiPort}/api/v1/spaces/${spaceId}/tasks`;
  let taskId: string | undefined;
  await expect
    .poll(async () => {
      const response = await request.get(tasksUrl, { headers });
      const { tasks } = (await response.json()) as { tasks: { id: string }[] };
      taskId = tasks[0]?.id;
      return taskId;
    })
    .toBeTruthy();
  const patched = await request.patch(`${tasksUrl}/${taskId}`, {
    headers,
    data: { durationMinutes: 50 },
  });
  expect(patched.ok()).toBe(true);
  const planned = await request.post(`${tasksUrl}/${taskId}/schedule`, {
    headers,
    data: { date, time: "09:30" },
  });
  expect(planned.ok()).toBe(true);
  await expect(cardTime(page, "Review pull request")).toHaveText(
    "09:30·50 min",
  );
  await expect(pageMeta(page)).toContainText("50 min to do");
  // A long day still shows its whole length on a narrow phone.
  await page.setViewportSize({ width: 360, height: 780 });
  const longDay = await request.patch(`${tasksUrl}/${taskId}`, {
    headers,
    data: { durationMinutes: 635 },
  });
  expect(longDay.ok()).toBe(true);
  await expect(pageMeta(page)).toContainText("10 h 35 min to do");
  expect(
    await pageMeta(page).evaluate(
      (meta) => meta.scrollWidth <= meta.clientWidth,
    ),
  ).toBe(true);
  await request.patch(`${tasksUrl}/${taskId}`, {
    headers,
    data: { durationMinutes: 50 },
  });
  await expect(pageMeta(page)).toContainText("50 min to do");

  const laptop = await browser.newContext();
  const second = await laptop.newPage();
  await signInUser(second, user);
  await openSpace(second, space);
  await expect(cardTime(second, "Review pull request")).toHaveText(
    "09:30·50 min",
  );

  await openTaskDetails(page, "Review pull request");
  const length = page.getByLabel("Length", { exact: true });
  await expect(length).toHaveValue("50");
  await phone.setOffline(true);
  await length.selectOption("30");
  await page.getByLabel("Time", { exact: true }).fill("18:00");
  await page.getByRole("button", { name: "Back" }).tap();
  await expect(cardTime(page, "Review pull request")).toHaveText(
    "18:00·30 min",
  );

  await phone.setOffline(false);
  await expect(cardTime(second, "Review pull request")).toHaveText(
    "18:00·30 min",
    { timeout: 20_000 },
  );
  await phone.close();
  await laptop.close();
});
