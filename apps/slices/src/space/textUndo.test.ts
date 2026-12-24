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
import {
  mergeRichTextDocs,
  replaceRichTextDocMarkdown,
  richTextDocToMarkdown,
} from "../common/richText";
import { alignTextDocs } from "./alignTextDocs";
import { alignItemRichText } from "./richTextItems";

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

  // Yjs docs only merge forward, so undo keeps the doc. alignTextDocs then
  // edits the doc forward to the restored text.
  test("aligns the Yjs doc to the undone text", () => {
    const { db, history, read } = setup();

    syncDispatch(db, updateTask({ id: "t1", task: { title: "New title" } }));
    const editedDoc = read()!.titleDoc!;

    execSync(history.undo());
    expect(read()?.titleDoc).toBe(editedDoc);
    syncDispatch(db, alignTextDocs({ rows: [{ table: "tasks", id: "t1" }] }));

    expect(read()?.title).toBe("Old title");
    expect(richTextDocToMarkdown(read()!.titleDoc!, "title")).toBe("Old title");
    // Aligning is not a history step, so redo still works.
    execSync(history.redo());
    expect(read()?.title).toBe("New title");
  });

  // Undefined is not a storable value, so a missing doc must stay omitted.
  test("aligns a task that has a title doc but no description doc", () => {
    const { db, history, read } = setup();

    syncDispatch(db, updateTask({ id: "t1", task: { title: "New title" } }));
    execSync(history.undo());
    const aligned = alignItemRichText(read()!);

    expect(Object.keys(aligned)).not.toContain("contentDoc");
    expect(richTextDocToMarkdown(aligned.titleDoc!, "title")).toBe("Old title");
  });

  test("keeps the undone text when another device edited the same doc", () => {
    const { db, history, read } = setup();
    syncDispatch(
      db,
      updateTask({ id: "t1", task: { content: "Shared notes" } }),
    );
    const sharedDoc = read()!.contentDoc!;
    syncDispatch(
      db,
      updateTask({ id: "t1", task: { content: "Shared notes typo" } }),
    );

    execSync(history.undo());
    syncDispatch(db, alignTextDocs({ rows: [{ table: "tasks", id: "t1" }] }));
    // Another device appends a line to the doc it had before the typo.
    const remoteDoc = replaceRichTextDocMarkdown(
      sharedDoc,
      "Shared notes\n\nRemote line",
      "content",
    );
    const merged = mergeRichTextDocs(read()!.contentDoc!, remoteDoc);

    expect(richTextDocToMarkdown(merged, "content")).toBe(
      "Shared notes\n\nRemote line",
    );
  });
});
