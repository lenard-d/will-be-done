import { selectFrom, upsert, v } from "@will-be-done/hyperdb";
import { action } from "../builders";
import { alignChecklistItemRichText, alignItemRichText } from "./richTextItems";
import { checklistItemsTable, tasksTable, taskTemplatesTable } from "./tables";

const alignableTable = v.union(
  v.literal("tasks"),
  v.literal("task_templates"),
  v.literal("checklist_items"),
);
const alignableTableNames: readonly string[] = [
  "tasks",
  "task_templates",
  "checklist_items",
];

/** True for tables whose rows keep plain text next to a Yjs doc. */
export const isAlignableTextTable = (
  tableName: string,
): tableName is "tasks" | "task_templates" | "checklist_items" =>
  alignableTableNames.includes(tableName);

/**
 * After undo or redo, edit each row's Yjs docs forward to match its restored
 * text. Run it outside history (withoutUndo), so it is not its own step.
 */
export const alignTextDocs = action({
  name: "alignTextDocs",
  args: { rows: v.array(v.object({ table: alignableTable, id: v.string() })) },
  handler: function* ({ rows }) {
    for (const { table, id } of rows) {
      if (table === "checklist_items") {
        const row = yield* selectFrom(checklistItemsTable, "byId")
          .where((q) => q.eq("id", id))
          .first();
        if (!row) continue;
        const next = alignChecklistItemRichText(row);
        if (next !== row) yield* upsert(checklistItemsTable, [next]);
      } else if (table === "tasks") {
        const row = yield* selectFrom(tasksTable, "byId")
          .where((q) => q.eq("id", id))
          .first();
        if (!row) continue;
        const next = alignItemRichText(row);
        if (next !== row) yield* upsert(tasksTable, [next]);
      } else {
        const row = yield* selectFrom(taskTemplatesTable, "byId")
          .where((q) => q.eq("id", id))
          .first();
        if (!row) continue;
        const next = alignItemRichText(row);
        if (next !== row) yield* upsert(taskTemplatesTable, [next]);
      }
    }
  },
});
