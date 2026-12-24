import { expect, test, type Locator } from "playwright/test";

import {
  createSpace,
  createTodayTask,
  openDetailsPanel,
  openSpace,
  setDetailsLayout,
  signupUser,
  taskItem,
  uniqueE2EName,
} from "./helpers";

/** Double-clicks empty card space below the title, away from controls. */
async function doubleClickCardBody(card: Locator) {
  const box = await card.boundingBox();
  if (!box) throw new Error("Task card is not visible");
  await card.dblclick({ position: { x: box.width / 2, y: box.height - 5 } });
}

test("a double-click on the card opens details and on the title edits it", async ({
  page,
}) => {
  const space = uniqueE2EName("Details double-click");
  await signupUser(page);
  await createSpace(page, space);
  await openSpace(page, space);
  const card = await createTodayTask(page, "Double-click task");

  await doubleClickCardBody(card);
  const panel = openDetailsPanel(page);
  await expect(panel.getByLabel("Edit task description")).toBeVisible();
  await expect(card.getByLabel("Edit task title")).toHaveCount(0);

  await card.locator("[data-task-title]").dblclick();
  await expect(card.getByLabel("Edit task title")).toBeFocused();
});

test("details open next to the task by default, and settings change the layout", async ({
  page,
}) => {
  const space = uniqueE2EName("Details layouts");
  await signupUser(page);
  await createSpace(page, space);
  await openSpace(page, space);
  const card = await createTodayTask(page, "Layout task");

  await doubleClickCardBody(card);
  const floating = page.getByRole("dialog", { name: "Task details" });
  await expect(floating.getByLabel("Edit task description")).toBeVisible();
  // The card beside it already shows the title.
  await expect(floating).not.toContainText("Layout task");

  // The details open beside, below or above the task, never over it.
  const cardBox = (await card.boundingBox())!;
  const floatingBox = (await floating.boundingBox())!;
  const overlaps =
    floatingBox.x < cardBox.x + cardBox.width &&
    floatingBox.x + floatingBox.width > cardBox.x &&
    floatingBox.y < cardBox.y + cardBox.height &&
    floatingBox.y + floatingBox.height > cardBox.y;
  expect(overlaps).toBe(false);

  await page.keyboard.press("Escape");
  await expect(floating).toHaveCount(0);
  await expect(card).toBeFocused();

  await setDetailsLayout(page, "Center");
  await doubleClickCardBody(card);
  await expect(floating).toContainText("Layout task");
  await floating.getByRole("button", { name: "Close details" }).click();
  await expect(floating).toHaveCount(0);

  // The choice is kept for the next visit.
  await page.reload();
  await doubleClickCardBody(taskItem(page, "Layout task"));
  await expect(floating).toBeVisible();
  await floating.getByRole("button", { name: "Close details" }).click();

  await setDetailsLayout(page, "Side panel");
  await doubleClickCardBody(taskItem(page, "Layout task"));
  await expect(floating).toHaveCount(0);
  await expect(page.getByTestId("item-details-panel")).toHaveAttribute(
    "aria-hidden",
    "false",
  );
});
