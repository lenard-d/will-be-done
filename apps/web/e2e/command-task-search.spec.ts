import { expect, test, type Page } from "playwright/test";
import {
  createProject,
  createProjectTask,
  createSpace,
  createTodayTask,
  openSpace,
  openTaskActions,
  projectSidebarLink,
  signupUser,
  uniqueE2EName,
} from "./helpers";

async function openPalette(page: Page, query: string) {
  await page.keyboard.press("Control+KeyK");
  const palette = page.getByRole("dialog", { name: "Command bar" });
  await expect(palette).toBeVisible();
  await palette.getByRole("combobox").fill(query);
  return palette;
}

test("selects scheduled, completed, and unscheduled search results in their project", async ({
  page,
}) => {
  const spaceName = uniqueE2EName("Command search");
  await signupUser(page);
  await createSpace(page, spaceName);
  await openSpace(page, spaceName);
  await createTodayTask(page, "Scheduled search target");
  const completed = await createTodayTask(page, "Completed search target");
  await completed.getByRole("checkbox").first().click();
  await createProject(page, "Research");
  await projectSidebarLink(page, "Research").click();
  await createProjectTask(page, "Unscheduled search target");
  await page.getByRole("link", { name: "Stats", exact: true }).click();
  await expect(page).toHaveURL(/\/stats$/);

  for (const title of [
    "Scheduled search target",
    "Completed search target",
    "Unscheduled search target",
  ]) {
    const palette = await openPalette(page, title);
    await palette.getByRole("option", { name: new RegExp(title) }).click();
    const projectName = title.startsWith("Unscheduled") ? "Research" : "Inbox";
    const projectUrl = await projectSidebarLink(page, projectName).getAttribute(
      "href",
    );
    if (!projectUrl) throw new Error("Search result project link is missing");
    await expect(page).toHaveURL(new URL(projectUrl, page.url()).href);
    const task = page
      .locator(
        '[data-task-sort-view^="project:"] [data-focusable-key^="task^^"]',
      )
      .filter({ hasText: title });
    await expect(task).toBeFocused();
    await expect(task).toBeInViewport();
    await expect(palette).toBeHidden();
    const shortcutsPalette = await openPalette(page, "Keyboard shortcuts");
    await shortcutsPalette
      .getByRole("option", { name: "Keyboard shortcuts", exact: true })
      .click();
    const settings = page.getByRole("dialog");
    await expect(
      settings.getByRole("tab", { name: "Shortcuts", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    await settings.getByRole("button", { name: "Close settings" }).click();
    await page.getByRole("link", { name: "Stats", exact: true }).click();
    await expect(page).toHaveURL(/\/stats$/);
  }
  const palette = await openPalette(page, "no task with this title");
  await expect(
    palette.getByText("No matching tasks or commands."),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Switch space", exact: true }).click();
  const otherSpace = uniqueE2EName("Other search space");
  await createSpace(page, otherSpace);
  await openSpace(page, otherSpace);
  const otherPalette = await openPalette(page, "Scheduled search target");
  await expect(
    otherPalette.getByText("No matching tasks or commands."),
  ).toBeVisible();
});

test("shows project emojis and status pills in task search on desktop and mobile", async ({
  page,
}) => {
  await signupUser(page);
  const spaceName = uniqueE2EName("Search result status");
  await createSpace(page, spaceName);
  await openSpace(page, spaceName);
  await createTodayTask(page, "Status preview stashed task");
  await openTaskActions(page, "Status preview stashed task");
  await page.getByRole("menuitem", { name: /stash task/i }).click();
  await createProject(page, "Search preview");
  await projectSidebarLink(page, "Search preview").click();
  await page.getByRole("button", { name: "Change project icon" }).click();
  await page.locator('[data-slot="emoji-picker-search"]').fill("test tube");
  await page
    .locator('[data-slot="emoji-picker-emoji"]')
    .filter({ hasText: "🧪" })
    .click();
  await page.keyboard.press("Escape");
  await createProjectTask(page, "Status preview open task");
  const completed = await createProjectTask(
    page,
    "Status preview completed task",
  );
  await completed.getByRole("checkbox").first().click();
  await page.getByRole("button", { name: "Week", exact: true }).click();
  // The collapsed column can slide the empty Month column under the pointer,
  // which shows Month's actions too.
  await page
    .locator("[data-focus-column]")
    .filter({ hasText: "Week" })
    .getByRole("button", { name: "Edit column name" })
    .click();
  const renameDialog = page.getByRole("dialog");
  await renameDialog.getByRole("textbox").fill("Blocked");
  await renameDialog.getByRole("button", { name: "Confirm" }).click();
  await createProjectTask(page, "Status preview blocked task");
  const columns = page.locator(
    '[data-task-sort-view^="project:"] [data-focus-column]',
  );
  await columns.nth(1).locator("[data-focus-placeholder]").focus();
  await page.keyboard.press("KeyO");
  await page.getByLabel("Edit task title").fill("Status preview ordinary task");
  await page.keyboard.press("Enter");
  await columns.last().locator("[data-focus-placeholder]").focus();
  await page.keyboard.press("KeyO");
  await page
    .getByLabel("Edit task title")
    .fill(
      "Status preview idea task with a very long title to check that its pill stays visible",
    );
  await page.keyboard.press("Enter");

  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const palette = await openPalette(page, "Status preview");
    const taskResults = palette.getByRole("group", {
      name: "Tasks",
      exact: true,
    });
    for (const [title, status] of [
      ["Status preview open task", "BLOCKED"],
      ["Status preview completed task", "DONE"],
      ["Status preview blocked task", "BLOCKED"],
      ["Status preview ordinary task", "TO DO"],
      ["Status preview idea task", "IDEAS"],
      ["Status preview stashed task", "STASH"],
    ]) {
      const result = taskResults.getByRole("option", {
        name: new RegExp(title),
      });
      await result.scrollIntoViewIfNeeded();
      await expect(result.getByText(status, { exact: true })).toBeVisible();
      await expect(result).toContainText(
        title.includes("stashed") ? "🟡" : "🧪",
      );
    }
    await page.keyboard.press("Escape");
  }
});

test("runs focused creation and sort commands after closing the command bar", async ({
  page,
}) => {
  const spaceName = uniqueE2EName("Command shortcuts");
  await signupUser(page);
  await createSpace(page, spaceName);
  await openSpace(page, spaceName);
  await createTodayTask(page, "Alpha command task");
  await createTodayTask(page, "Bravo command task");
  await page.getByRole("link", { name: "All tasks", exact: true }).click();
  const rows = page.locator(
    '[data-task-sort-view="all-tasks"] [data-focusable-key^="task^^"]',
  );
  await expect(rows).toHaveText([/Bravo command task/, /Alpha command task/]);
  const sortPalette = await openPalette(page, "Cycle task sort");
  const sortCommand = sortPalette.getByRole("option", {
    name: /Cycle task sort/,
  });
  await expect(sortCommand).toContainText("Q");
  await sortCommand.click();
  await expect(rows).toHaveText([/Alpha command task/, /Bravo command task/]);

  const inputPalette = await openPalette(page, "");
  await inputPalette.getByRole("combobox").pressSequentially("oq");
  await page.keyboard.press("Escape");
  await expect(rows).toHaveText([/Alpha command task/, /Bravo command task/]);

  for (const position of ["before", "after"]) {
    await rows.filter({ hasText: "Alpha command task" }).click();
    const palette = await openPalette(page, `Add task ${position}`);
    const command = palette.getByRole("option", {
      name: new RegExp(`Add task ${position}`),
    });
    await expect(command).toContainText(
      position === "before" ? "Shift + O" : "O",
    );
    await command.click();
    const titleInput = page.getByLabel("Edit task title");
    await expect(titleInput).toBeFocused();
    await titleInput.fill(`Created ${position}`);
    await page.keyboard.press("Enter");
    await expect(rows.filter({ hasText: `Created ${position}` })).toBeVisible();
  }
  await rows.filter({ hasText: "Alpha command task" }).click();
  const detailsPalette = await openPalette(page, "Edit task description");
  const editDescription = detailsPalette.getByRole("option", {
    name: /Edit task description/,
  });
  await expect(editDescription).toContainText("E");
  await editDescription.click();
  await expect(page.getByLabel("Edit task description")).toBeFocused();
});

test("opens the shortcut reference in one click and from the command bar on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const spaceName = uniqueE2EName("Mobile shortcut access");
  await signupUser(page);
  await createSpace(page, spaceName);
  await openSpace(page, spaceName);
  await page.locator('[data-sidebar="trigger"]').click();
  await page
    .getByRole("button", { name: "Keyboard shortcuts", exact: true })
    .click();
  const settings = page.getByRole("dialog");
  await expect(
    settings.getByRole("tab", { name: "Shortcuts", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(
    settings.getByRole("heading", { name: "Navigation", exact: true }),
  ).toBeVisible();
  await settings.getByRole("button", { name: "Close settings" }).click();
  const palette = await openPalette(page, "Keyboard shortcuts");
  await palette
    .getByRole("option", { name: "Keyboard shortcuts", exact: true })
    .click();
  await expect(
    settings.getByRole("tab", { name: "Shortcuts", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(
    settings.getByRole("heading", { name: "Navigation", exact: true }),
  ).toBeVisible();
});

for (const width of [1280, 390]) {
  test(`reveals an older completed search result and selects it again at ${width} px`, async ({
    page,
  }) => {
    await signupUser(page);
    const spaceName = uniqueE2EName("Hidden search result");
    await createSpace(page, spaceName);
    await openSpace(page, spaceName);
    await createProject(page, "Search archive");
    await projectSidebarLink(page, "Search archive").click();
    const targetTitle = "Older completed search target";
    for (const title of [
      targetTitle,
      ...Array.from(
        { length: 8 },
        (_, index) => `Newer completed task ${index}`,
      ),
    ]) {
      const task = await createProjectTask(page, title);
      await task.getByRole("checkbox").first().click();
    }
    await page.getByRole("button", { name: "Sort tasks", exact: true }).click();
    await page
      .getByRole("menuitemradio", { name: "Manual", exact: true })
      .click();
    await page.setViewportSize({ width, height: 600 });
    const view = page.locator('[data-task-sort-view^="project:"]');
    const target = view
      .locator('[data-focusable-key^="task^^"]')
      .filter({ hasText: targetTitle });
    await expect(target).toHaveCount(0);
    if (width === 1280)
      await view.getByRole("button", { name: "Week", exact: true }).click();
    const projectUrl = page.url();
    for (let attempt = 0; attempt < 2; attempt++) {
      const palette = await openPalette(page, targetTitle);
      await palette
        .getByRole("option", { name: new RegExp(targetTitle) })
        .click();
      await expect(page).toHaveURL(projectUrl);
      await expect(target).toBeFocused();
      await expect(target).toBeInViewport();
      await expect(palette).toBeHidden();
      await target.evaluate((element) => {
        for (
          let parent = element.parentElement;
          parent;
          parent = parent.parentElement
        )
          parent.scrollTop = 0;
      });
      await expect(target).not.toBeInViewport();
    }
  });
}

test("scrolls a task search result into a project column outside the viewport", async ({
  page,
}) => {
  await signupUser(page);
  await page.setViewportSize({ width: 900, height: 800 });
  const spaceName = uniqueE2EName("Wide search project");
  await createSpace(page, spaceName);
  await openSpace(page, spaceName);
  await createProject(page, "Wide project");
  await projectSidebarLink(page, "Wide project").click();
  const columns = page.locator(
    '[data-task-sort-view^="project:"] [data-focus-column]',
  );
  for (const [index, title] of [
    "First column task",
    "Second column task",
    "Last column search target",
  ].entries()) {
    await columns.nth(index).locator("[data-focus-placeholder]").focus();
    await page.keyboard.press("KeyO");
    await page.getByLabel("Edit task title").fill(title);
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Edit task title")).toHaveCount(0);
  }
  const target = columns
    .last()
    .locator('[data-focusable-key^="task^^"]')
    .filter({ hasText: "Last column search target" });
  await columns.first().locator('[data-focusable-key^="task^^"]').click();
  await page.locator("#main-scrollable-area > div").evaluate((element) => {
    element.scrollLeft = 0;
  });
  await expect(target).not.toBeInViewport();
  const palette = await openPalette(page, "Last column search target");
  await page.keyboard.press("Enter");
  await expect(palette).toBeHidden();
  await expect(target).toBeFocused();
  await expect(target).toBeInViewport();
});
