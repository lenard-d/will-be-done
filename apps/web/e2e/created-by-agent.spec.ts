import { expect, test, type Page } from "playwright/test";
import {
  createSpace,
  createTodayTask,
  dailyTaskItem,
  openDetailsPanel,
  openSpace,
  openTaskDetails,
  signupUser,
  uniqueE2EName,
} from "./helpers.ts";

/** Connects an AI assistant to the account and returns its token. */
async function connectAgent(page: Page, name: string) {
  const userToken = await page.evaluate(() =>
    localStorage.getItem("auth_token"),
  );
  const response = await page.request.post("/api/trpc/createAgent", {
    headers: { Authorization: `Bearer ${userToken}` },
    data: { name },
  });
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as {
    result: { data: { token: string } };
  };
  return body.result.data.token;
}

/** Writes a task for today the way an assistant does it: through MCP. */
async function createTaskAsAgent(page: Page, token: string, title: string) {
  const date = page.url().slice(-10);
  const response = await page.request.post("/api/mcp", {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json, text/event-stream",
    },
    data: {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "create_tasks",
        arguments: { tasks: [{ title, date }] },
      },
    },
  });
  const body = (await response.json()) as {
    result?: { isError?: boolean };
  };
  expect(body.result, JSON.stringify(body)).toBeDefined();
  expect(body.result?.isError, JSON.stringify(body)).not.toBe(true);
}

test("names the assistant that created a task in the details, also offline", async ({
  page,
  context,
}) => {
  await signupUser(page);
  const space = uniqueE2EName("Created by agent");
  await createSpace(page, space);
  await openSpace(page, space);
  await createTodayTask(page, "Written by me");
  await createTaskAsAgent(
    page,
    await connectAgent(page, "Claude"),
    "Written by an agent",
  );
  await expect(dailyTaskItem(page, "Written by an agent")).toBeVisible();

  await context.setOffline(true);
  await openTaskDetails(page, "Written by an agent");
  await expect(openDetailsPanel(page)).toContainText("by Claude");
  await page.keyboard.press("Escape");
  await openTaskDetails(page, "Written by me");
  await expect(openDetailsPanel(page)).not.toContainText("by Claude");
});
