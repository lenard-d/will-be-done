import { expect, test, type Locator } from "playwright/test";

import {
  createSpace,
  createTodayTask,
  openSpace,
  signupUser,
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
  const panel = page.getByTestId("item-details-panel");
  await expect(panel).toHaveAttribute("aria-hidden", "false");
  await expect(panel).toContainText("Double-click task");
  await expect(card.getByLabel("Edit task title")).toHaveCount(0);

  await card.locator("[data-task-title]").dblclick();
  await expect(card.getByLabel("Edit task title")).toBeFocused();
});

test("details can float next to the task or in the center", async ({
  page,
}) => {
  const space = uniqueE2EName("Details layouts");
  await signupUser(page);
  await createSpace(page, space);
  await openSpace(page, space);
  const card = await createTodayTask(page, "Layout task");

  await doubleClickCardBody(card);
  await page.getByRole("radio", { name: "Next to task" }).click();
  const floating = page.getByRole("dialog", { name: "Task details" });
  await expect(floating).toContainText("Layout task");

  // The details open beside the task, so both stay in view.
  const cardBox = (await card.boundingBox())!;
  const floatingBox = (await floating.boundingBox())!;
  const isBeside =
    floatingBox.x >= cardBox.x + cardBox.width ||
    floatingBox.x + floatingBox.width <= cardBox.x;
  expect(isBeside).toBe(true);

  await page.keyboard.press("Escape");
  await expect(floating).toHaveCount(0);
  await expect(card).toBeFocused();

  await doubleClickCardBody(card);
  await page.getByRole("radio", { name: "Center" }).click();
  await expect(floating).toContainText("Layout task");
  await floating.getByRole("button", { name: "Close details" }).click();
  await expect(floating).toHaveCount(0);

  // The choice is kept for the next visit.
  await page.reload();
  await doubleClickCardBody(
    page.locator("[data-focusable-key]", {
      hasText: "Layout task",
    }),
  );
  await expect(floating).toBeVisible();
  await floating.getByRole("radio", { name: "Side panel" }).click();
  await expect(floating).toHaveCount(0);
  await expect(page.getByTestId("item-details-panel")).toHaveAttribute(
    "aria-hidden",
    "false",
  );
});
