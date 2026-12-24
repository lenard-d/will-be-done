import { describe, expect, test } from "vitest";
import {
  DB,
  SubscribableDB,
  execSync,
  insert,
  createAction,
  selectFrom,
  selectSync,
  createSelector,
  syncDispatch,
  v,
} from "@will-be-done/hyperdb";
import { BptreeInmemDriver } from "@will-be-done/hyperdb/drivers/inmemory";
import { undoMiddleware } from "@will-be-done/hyperdb/undo";
import { dbIdTrait } from "../traits";
import { registeredSpaceSyncableTables } from "./syncMap";
import { tasksTable, taskType, type Task } from "./tables";
import { updateTask } from "./tasks";
import { richTextDocToMarkdown } from "../common/richText";

const action = createAction();
const selector = createSelector();

const seed = action({
  name: "seedTextUndoTest",
  args: {},
  handler: function* () {
    const task: Task = {
      type: taskType,
      id: "t1",
      title: "Old title",
      content: "Old notes",
      state: "todo",
      projectSectionId: "section",
      orderToken: "a1",
      lastToggledAt: 0,
      createdAt: 0,
      templateId: null,
      templateDate: null,
    };
    yield* insert(tasksTable, [task]);
  },
});

const taskRow = selector({
  name: "textUndoTask",
  args: { id: v.string() },
  handler: function* ({ id }) {
    return yield* selectFrom(tasksTable, "byId")
      .where((q) => q.eq("id", id))
      .first();
  },
});

function setup() {
  const db = new SubscribableDB(
    new DB(new BptreeInmemDriver(), {
      traits: [dbIdTrait("space", "a0000000-0000-4000-8000-000000000001")],
    }),
  );
  execSync(db.loadTables([...registeredSpaceSyncableTables]));
  syncDispatch(db, seed({}));
  const history = undoMiddleware(db, { tables: registeredSpaceSyncableTables });
  const read = () => selectSync(db, { selector: taskRow, args: { id: "t1" } });
  return { db, history, read };
}

// The web app edits plain text, so Cmd+Z must restore a saved title or note.
describe("plain-text undo", () => {
  test("restores a saved title and description", () => {
    const { db, history, read } = setup();

    syncDispatch(db, updateTask({ id: "t1", task: { title: "New title" } }));
    syncDispatch(db, updateTask({ id: "t1", task: { content: "New notes" } }));

    execSync(history.undo());
    expect(read()?.content).toBe("Old notes");
    execSync(history.undo());
    expect(read()?.title).toBe("Old title");
    execSync(history.redo());
    expect(read()?.title).toBe("New title");
  });

  // Yjs docs only merge forward, so undo keeps the doc and the undone text
  // syncs as a text-only edit. The next edit brings both in step again.
  test("keeps the Yjs doc, and the next edit realigns it", () => {
    const { db, history, read } = setup();

    syncDispatch(db, updateTask({ id: "t1", task: { title: "New title" } }));
    const editedDoc = read()?.titleDoc;
    expect(editedDoc).toBeDefined();

    execSync(history.undo());
    expect(read()?.title).toBe("Old title");
    expect(read()?.titleDoc).toBe(editedDoc);

    syncDispatch(db, updateTask({ id: "t1", task: { title: "Third" } }));
    expect(richTextDocToMarkdown(read()!.titleDoc!, "title")).toBe("Third");
  });
});
