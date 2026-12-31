import { describe, expect, test } from "bun:test";
import {
  filterTasksBySearch,
  parseCommand,
  resolveSpaceId,
} from "./wbd-agent-cli-utils";

describe("resolveSpaceId", () => {
  const spaces = [{ id: "space-one" }, { id: "space-two" }];

  test("accepts only explicitly registered space IDs", () => {
    expect(resolveSpaceId("space-two", spaces)).toBe("space-two");
    expect(() => resolveSpaceId("space-typo", spaces)).toThrow(
      "Space not found: space-typo",
    );
  });

  test("uses the only registered space when --space is omitted", () => {
    expect(resolveSpaceId(undefined, [{ id: "space-one" }])).toBe("space-one");
    expect(() => resolveSpaceId(undefined, [])).toThrow(
      "No will-be-done space found",
    );
    expect(() => resolveSpaceId(undefined, spaces)).toThrow(
      "Multiple spaces found; pass --space ID explicitly",
    );
  });
});

describe("filterTasksBySearch", () => {
  const handover = { title: "Übergabe Büro", content: "Brief für JANNES" };
  const documents = { title: "Bewerbungsunterlagen: Straße 5", content: null };
  const tasks = [handover, documents, { title: "Neuer Einkauf" }];

  test.each([
    ["case", "üBERGABE", [handover]],
    ["umlaut typed as u", "ubergabe", [handover]],
    ["umlaut typed as ue", "Uebergabe", [handover]],
    ["decomposed umlaut", "u\u0308bergabe", [handover]],
    ["ß typed as ss", "strasse", [documents]],
    ["words in any order across title and content", "jannes büro", [handover]],
    ["part of a compound word", "unterlagen", [documents]],
    ["punctuation", "unterlagen, (5)", [documents]],
    ["only some words", "büro einkauf", []],
    ["nothing", "xqzvwk", []],
  ])("matches by %s", (_name, search, expected) => {
    expect(filterTasksBySearch(tasks, search)).toEqual(expected);
  });

  test("finds a task written with ue by its umlaut", () => {
    const task = { title: "Uebergabe" };
    expect(filterTasksBySearch([task], "Übergabe")).toEqual([task]);
  });

  test("rejects a search without words instead of matching every task", () => {
    expect(() => filterTasksBySearch(tasks, "  ")).toThrow("--search needs");
    expect(() => filterTasksBySearch(tasks, "?!")).toThrow("--search needs");
  });
});

describe("parseCommand", () => {
  test("separates options from positional arguments", () => {
    const parsed = parseCommand([
      "tasks",
      "create",
      "Buy",
      "--content",
      "- milk",
      "- now",
      "--project=p",
    ]);
    expect(parsed?.name).toBe("tasks create");
    expect(parsed?.positionals).toEqual(["Buy", "- now"]);
    expect([...parsed!.options]).toEqual([
      ["--content", "- milk"],
      ["--project", "p"],
    ]);
    expect(
      parseCommand(["tasks", "create", "--", "--dashed"])?.positionals,
    ).toEqual(["--dashed"]);
  });

  test("returns undefined for an unknown command", () => {
    expect(parseCommand([])).toBeUndefined();
    expect(parseCommand(["tasks", "serach"])).toBeUndefined();
  });

  test.each([
    ["misspelled option", ["tasks", "list", "--serach", "x"], "--serach"],
    ["misspelled option with =", ["tasks", "list", "--serach=x"], "--serach"],
    ["short option", ["tasks", "list", "-s", "x"], "-s"],
    ["option of another command", ["tasks", "list", "--title", "x"], "--title"],
    ["option on a simple command", ["status", "--space", "x"], "--space"],
    ["missing value", ["tasks", "list", "--search"], "needs a value"],
    [
      "option in place of a value",
      ["tasks", "list", "--search", "--state", "all"],
      "--search needs a value",
    ],
    [
      "repeated option",
      ["tasks", "list", "--search", "a", "--search", "b"],
      "given twice",
    ],
    ["search text without --search", ["tasks", "list", "milk"], "milk"],
    ["second id", ["tasks", "delete", "id-1", "id-2"], "id-2"],
  ])("rejects a %s", (_name, argv, message) => {
    expect(() => parseCommand(argv)).toThrow(message);
  });
});
