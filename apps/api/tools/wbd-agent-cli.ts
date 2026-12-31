#!/usr/bin/env bun
import {
  filterTasksBySearch,
  parseCommand,
  resolveSpaceId,
  type ParsedCommand,
} from "./wbd-agent-cli-utils.ts";

const originalLog = console.log.bind(console);
const originalError = console.error.bind(console);
console.log = () => {};

const pretty = process.argv.includes("--json");
const argv = process.argv.slice(2).filter((value) => value !== "--json");

function output(value: unknown) {
  originalLog(JSON.stringify(value, null, pretty ? 2 : 0));
}

function fail(message: string): never {
  originalError(message);
  process.exit(1);
}

function usage(): never {
  originalError(`will-be-done agent CLI
Usage:
  wbd status|users|spaces [--json]
  wbd projects list [--space ID] [--json]
  wbd projects create TITLE [--space ID] [--json]
  wbd projects update PROJECT_ID [--title TEXT] [--icon TEXT] [--space ID] [--json]
  wbd categories list [--project ID] [--space ID] [--json]
  wbd categories create PROJECT_ID TITLE [--space ID] [--json]
  wbd tasks list [--search TEXT] [--state todo|done|all] [--project ID] [--space ID] [--json]
  wbd tasks create TITLE [--content TEXT] [--project ID] [--category ID] [--space ID] [--json]
  wbd tasks update TASK_ID [--title TEXT] [--content TEXT] [--state todo|done] [--project ID] [--category ID] [--space ID] [--json]
  wbd tasks toggle|delete TASK_ID [--space ID] [--json]

--search finds tasks that contain every word in the title or content. It ignores
case and word order, and ü also matches u and ue. Only open tasks are searched
unless --state is done or all.`);
  process.exit(2);
}

function parseArguments(): ParsedCommand {
  try {
    return parseCommand(argv) ?? usage();
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }
}

async function main() {
  // Parse first, so a mistyped command never opens the database.
  const { name, options, positionals } = parseArguments();
  const option = (key: string) => options.get(key);
  const { createSelector, selectFrom, selectAsync, asyncDispatch } =
    await import("@will-be-done/hyperdb");
  const { getHyperDB, getMainHyperDB } = await import("../src/db/db.ts");
  const { spaceDBConfig } = await import("../src/db/configs.ts");
  const { usersTable } = await import("../src/slices/authSlice.ts");
  const { dbsTable } = await import("../src/slices/dbSlice.ts");
  const space = await import("@will-be-done/slices/space");
  const selector = createSelector();
  const allUsers = selector({
    name: "agentCliAllUsers",
    args: {},
    handler: function* allUsers() {
      return yield* selectFrom(usersTable, "byIds");
    },
  });
  const allDbs = selector({
    name: "agentCliAllDbs",
    args: {},
    handler: function* allDbs() {
      return yield* selectFrom(dbsTable, "byIdTypes");
    },
  });
  const mainDb = await getMainHyperDB();
  const users = async () =>
    (await selectAsync(mainDb, { selector: allUsers, args: {} })).map(
      ({ password: _password, ...user }) => user,
    );
  const spaces = async () =>
    (await selectAsync(mainDb, { selector: allDbs, args: {} })).filter(
      (row) => row.type === "space",
    );
  const spaceContext = async () => {
    let spaceId: string;
    try {
      spaceId = resolveSpaceId(option("--space"), await spaces());
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error));
    }
    return { spaceId, db: (await getHyperDB(spaceDBConfig(spaceId))).db };
  };
  type SpaceDb = Awaited<ReturnType<typeof spaceContext>>["db"];
  const projects = (db: SpaceDb) =>
    selectAsync(db, { selector: space.allProjects, args: {} });
  const categories = (db: SpaceDb) =>
    selectAsync(db, { selector: space.allProjectSections, args: {} });
  const tasks = (db: SpaceDb) =>
    selectAsync(db, { selector: space.allTasks, args: {} });
  const requireProject = async (db: SpaceDb, projectId: string) =>
    (await projects(db)).find((project) => project.id === projectId) ??
    fail(`Project not found: ${projectId}`);
  const requireCategory = async (db: SpaceDb, categoryId: string) =>
    (await categories(db)).find((category) => category.id === categoryId) ??
    fail(`Category not found: ${categoryId}`);
  const requireTask = async (db: SpaceDb, taskId: string) =>
    (await tasks(db)).find((task) => task.id === taskId) ??
    fail(`Task not found: ${taskId}`);
  const chooseCategory = async (db: SpaceDb) => {
    const explicitCategory = option("--category");
    const explicitProject = option("--project");
    if (explicitCategory) {
      const category = await requireCategory(db, explicitCategory);
      if (explicitProject) {
        await requireProject(db, explicitProject);
        if (category.projectId !== explicitProject) {
          fail(
            `Category ${explicitCategory} does not belong to project ${explicitProject}`,
          );
        }
      }
      return category.id;
    }
    const rows = await projects(db);
    const projectId =
      explicitProject ?? rows.find((row) => row.isInbox)?.id ?? rows[0]?.id;
    if (!projectId) fail("No project found");
    await requireProject(db, projectId);
    return (
      (await categories(db)).find((row) => row.projectId === projectId)?.id ??
      fail(`Project has no category: ${projectId}`)
    );
  };
  const taskById = (db: SpaceDb, id: string) =>
    selectAsync(db, { selector: space.taskById, args: { id } });

  if (name === "status") {
    output({
      ok: true,
      users: (await users()).length,
      spaces: (await spaces()).length,
    });
  } else if (name === "users") {
    output(await users());
  } else if (name === "spaces") {
    output(await spaces());
  } else if (name === "projects list") {
    const { spaceId, db } = await spaceContext();
    output({ spaceId, projects: await projects(db) });
  } else if (name === "projects create") {
    const title = positionals.join(" ") || fail("Missing project title");
    const { spaceId, db } = await spaceContext();
    const project = await asyncDispatch(
      db,
      space.createProject({ project: { title }, position: "append" }),
    );
    output({ spaceId, project });
  } else if (name === "projects update") {
    const projectId = positionals[0] || fail("Missing project-id");
    const { spaceId, db } = await spaceContext();
    const project: { title?: string; icon?: string } = {};
    if (option("--title")) project.title = option("--title");
    if (option("--icon")) project.icon = option("--icon");
    if (Object.keys(project).length === 0) fail("Nothing to update");
    await asyncDispatch(db, space.updateProject({ id: projectId, project }));
    output({
      spaceId,
      project: await selectAsync(db, {
        selector: space.projectById,
        args: { id: projectId },
      }),
    });
  } else if (name === "categories list") {
    const { spaceId, db } = await spaceContext();
    const projectId = option("--project");
    output({
      spaceId,
      categories: (await categories(db)).filter(
        (row) => !projectId || row.projectId === projectId,
      ),
    });
  } else if (name === "categories create") {
    const projectId = positionals[0] || fail("Missing project-id");
    const title =
      positionals.slice(1).join(" ") || fail("Missing category title");
    const { spaceId, db } = await spaceContext();
    await requireProject(db, projectId);
    const category = await asyncDispatch(
      db,
      space.createProjectSection({
        sectionDraft: { projectId, title },
        position: "append",
      }),
    );
    output({ spaceId, category });
  } else if (name === "tasks list") {
    const { spaceId, db } = await spaceContext();
    const state = option("--state") ?? "todo";
    if (!new Set(["todo", "done", "all"]).has(state)) {
      fail("--state must be todo, done, or all");
    }
    let rows = (await tasks(db)).filter(
      (task) => state === "all" || task.state === state,
    );
    const projectId = option("--project");
    if (projectId !== undefined) {
      await requireProject(db, projectId);
      const categoryIds = new Set(
        (await categories(db))
          .filter((category) => category.projectId === projectId)
          .map((category) => category.id),
      );
      rows = rows.filter((task) => categoryIds.has(task.projectSectionId));
    }
    const search = option("--search");
    if (search !== undefined) rows = filterTasksBySearch(rows, search);
    output({ spaceId, tasks: rows });
  } else if (name === "tasks create") {
    const title = positionals.join(" ") || fail("Missing task title");
    const { spaceId, db } = await spaceContext();
    const task = await asyncDispatch(
      db,
      space.createTaskInSection({
        projectSectionId: await chooseCategory(db),
        position: "append",
        taskAttrs: { title, content: option("--content") },
      }),
    );
    output({ spaceId, task });
  } else if (name === "tasks update") {
    const taskId = positionals[0] || fail("Missing task-id");
    const { spaceId, db } = await spaceContext();
    const task: {
      title?: string;
      content?: string;
      state?: "todo" | "done";
      projectSectionId?: string;
    } = {};
    if (option("--title")) task.title = option("--title");
    if (option("--content")) task.content = option("--content");
    const state = option("--state");
    if (state) {
      if (state !== "todo" && state !== "done") fail("Invalid task state");
      task.state = state;
    }
    if (option("--category") || option("--project")) {
      task.projectSectionId = await chooseCategory(db);
    }
    if (Object.keys(task).length === 0) fail("Nothing to update");
    await asyncDispatch(db, space.updateTask({ id: taskId, task }));
    output({ spaceId, task: await taskById(db, taskId) });
  } else if (name === "tasks toggle") {
    const taskId = positionals[0] || fail("Missing task-id");
    const { spaceId, db } = await spaceContext();
    await asyncDispatch(db, space.toggleTaskState({ taskId }));
    output({ spaceId, task: await taskById(db, taskId) });
  } else if (name === "tasks delete") {
    const taskId = positionals[0] || fail("Missing task-id");
    const { spaceId, db } = await spaceContext();
    await requireTask(db, taskId);
    await asyncDispatch(db, space.deleteTasks({ ids: [taskId] }));
    output({ spaceId, deleted: taskId });
  } else {
    usage();
  }
}

void main().catch((error: unknown) => {
  originalError(
    error instanceof Error ? (error.stack ?? error.message) : String(error),
  );
  process.exit(1);
});
