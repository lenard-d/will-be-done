import { expect, test } from "bun:test";
import { emptyTaskFilters } from "@will-be-done/slices/space";
import {
  createAllTasksColumn,
  deleteAllTasksColumn,
  listAllTasksColumns,
  moveAllTasksColumn,
  updateAllTasksColumn,
} from "../generated/v1-client";
import {
  createAuthorization,
  createSpaceFixture,
  expectResponseStatus,
} from "./harness";
import { coverOperation } from "./operationCoverage";

const filtersJson = JSON.stringify(emptyTaskFilters);

test("creates, renames, reorders, and deletes saved All tasks columns", async () => {
  const { space, options } = await createSpaceFixture(
    await createAuthorization(),
  );

  const first = (
    await coverOperation(
      "createAllTasksColumn",
      createAllTasksColumn(space.id, { title: "First", filtersJson }, options),
      201,
    )
  ).data.column;
  const second = expectResponseStatus(
    await createAllTasksColumn(
      space.id,
      { title: "Second", filtersJson },
      options,
    ),
    201,
  ).data.column;

  const renamed = (
    await coverOperation(
      "updateAllTasksColumn",
      updateAllTasksColumn(
        space.id,
        second.id,
        {
          title: "Renamed",
          filtersJson: JSON.stringify({ ...emptyTaskFilters, query: "match" }),
        },
        options,
      ),
      200,
    )
  ).data.column;
  expect(renamed.title).toBe("Renamed");

  await coverOperation(
    "moveAllTasksColumn",
    moveAllTasksColumn(space.id, second.id, { direction: "left" }, options),
    200,
  );
  const listed = (
    await coverOperation(
      "listAllTasksColumns",
      listAllTasksColumns(space.id, options),
      200,
    )
  ).data.columns;
  expect(listed.map(({ id }) => id)).toEqual([second.id, first.id]);

  await coverOperation(
    "deleteAllTasksColumn",
    deleteAllTasksColumn(space.id, second.id, options),
    204,
  );
  // The last column stays, so the view always has one.
  expectResponseStatus(
    await deleteAllTasksColumn(space.id, first.id, options),
    409,
  );
  expectResponseStatus(
    await updateAllTasksColumn(
      space.id,
      "missing",
      { title: "Missing" },
      options,
    ),
    404,
  );
});
