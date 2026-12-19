import { asyncDispatch, selectAsync } from "@will-be-done/hyperdb";
import {
  allTasksColumnById,
  allTasksColumns,
  createAllTasksColumn as createColumn,
  updateAllTasksColumn as updateColumn,
  deleteAllTasksColumn as deleteColumn,
  moveAllTasksColumn as moveColumn,
  type AllTasksColumn,
} from "@will-be-done/slices/space";
import { getSpaceDatabase } from "./databaseAccess";
import { ConflictError, ResourceNotFoundError } from "./errors";

type Access = { spaceId: string; userId: string };
type ColumnAccess = Access & { columnId: string };

function publicColumn({ id, title, createdAt, filtersJson }: AllTasksColumn) {
  return { id, title, createdAt, filtersJson };
}

type SpaceDatabase = Awaited<ReturnType<typeof getSpaceDatabase>>;

async function requireColumn(db: SpaceDatabase, id: string) {
  const column = await selectAsync(db, {
    selector: allTasksColumnById,
    args: { id },
  });
  if (!column) throw new ResourceNotFoundError("All tasks column");
  return column;
}

export async function listAllTasksColumns({ spaceId, userId }: Access) {
  const db = await getSpaceDatabase(spaceId, userId);
  const columns = await selectAsync(db, {
    selector: allTasksColumns,
    args: {},
  });
  return columns.map(publicColumn);
}

export async function createAllTasksColumn({
  spaceId,
  userId,
  ...draft
}: Access & {
  title: string;
  filtersJson: string;
  afterId?: string;
}) {
  const db = await getSpaceDatabase(spaceId, userId);
  if (draft.afterId !== undefined) await requireColumn(db, draft.afterId);
  return publicColumn(await asyncDispatch(db, createColumn(draft)));
}

export async function updateAllTasksColumn({
  spaceId,
  userId,
  columnId,
  ...updates
}: ColumnAccess & {
  title?: string;
  filtersJson?: string;
}) {
  const db = await getSpaceDatabase(spaceId, userId);
  await requireColumn(db, columnId);
  return publicColumn(
    await asyncDispatch(db, updateColumn({ id: columnId, ...updates })),
  );
}

export async function moveAllTasksColumn({
  spaceId,
  userId,
  columnId,
  direction,
}: ColumnAccess & {
  direction: "left" | "right";
}) {
  const db = await getSpaceDatabase(spaceId, userId);
  await requireColumn(db, columnId);
  return publicColumn(
    await asyncDispatch(db, moveColumn({ id: columnId, direction })),
  );
}

export async function deleteAllTasksColumn({
  spaceId,
  userId,
  columnId,
}: ColumnAccess) {
  const db = await getSpaceDatabase(spaceId, userId);
  await requireColumn(db, columnId);
  const columns = await selectAsync(db, {
    selector: allTasksColumns,
    args: {},
  });
  if (columns.length <= 1) {
    throw new ConflictError("The final All tasks column cannot be deleted");
  }
  await asyncDispatch(db, deleteColumn({ id: columnId }));
}
