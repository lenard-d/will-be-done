export type RegisteredSpace = { id: string };

export function resolveSpaceId(
  requestedSpaceId: string | undefined,
  spaces: readonly RegisteredSpace[],
): string {
  if (requestedSpaceId !== undefined) {
    if (!spaces.some((space) => space.id === requestedSpaceId)) {
      throw new Error(`Space not found: ${requestedSpaceId}`);
    }
    return requestedSpaceId;
  }

  if (spaces.length === 0) throw new Error("No will-be-done space found");
  if (spaces.length > 1) {
    throw new Error("Multiple spaces found; pass --space ID explicitly");
  }
  return spaces[0].id;
}

type CommandSpec = {
  options: readonly string[];
  /** The most positional arguments the command takes. */
  maxPositionals: number;
};

const commands = new Map<string, CommandSpec>([
  ["status", { options: [], maxPositionals: 0 }],
  ["users", { options: [], maxPositionals: 0 }],
  ["spaces", { options: [], maxPositionals: 0 }],
  ["projects list", { options: ["--space"], maxPositionals: 0 }],
  ["projects create", { options: ["--space"], maxPositionals: Infinity }],
  [
    "projects update",
    { options: ["--space", "--title", "--icon"], maxPositionals: 1 },
  ],
  ["categories list", { options: ["--space", "--project"], maxPositionals: 0 }],
  ["categories create", { options: ["--space"], maxPositionals: Infinity }],
  [
    "tasks list",
    {
      options: ["--space", "--state", "--project", "--search"],
      maxPositionals: 0,
    },
  ],
  [
    "tasks create",
    {
      options: ["--space", "--project", "--category", "--content"],
      maxPositionals: Infinity,
    },
  ],
  [
    "tasks update",
    {
      options: [
        "--space",
        "--title",
        "--content",
        "--state",
        "--category",
        "--project",
      ],
      maxPositionals: 1,
    },
  ],
  ["tasks toggle", { options: ["--space"], maxPositionals: 1 }],
  ["tasks delete", { options: ["--space"], maxPositionals: 1 }],
]);

export type ParsedCommand = {
  name: string;
  options: ReadonlyMap<string, string>;
  positionals: readonly string[];
};

/**
 * Parses a command line, or returns undefined for an unknown command.
 * Throws on anything the command would not use, so a typo never runs a
 * different command than the caller meant.
 */
export function parseCommand(
  argv: readonly string[],
): ParsedCommand | undefined {
  const [group = "", command = ""] = argv;
  const name = commands.has(group) ? group : `${group} ${command}`;
  const spec = commands.get(name);
  if (!spec) return undefined;

  const args = argv.slice(name === group ? 1 : 2);
  const options = new Map<string, string>();
  const positionals: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]!;
    if (arg === "--") {
      positionals.push(...args.slice(index + 1));
      break;
    }
    // A dash before a space is text, such as the title "- call back".
    if (!/^-\S/.test(arg)) {
      positionals.push(arg);
      continue;
    }

    const equals = arg.indexOf("=");
    const option = equals < 0 ? arg : arg.slice(0, equals);
    if (!spec.options.includes(option)) {
      const allowed = spec.options.join(", ") || "none";
      throw new Error(
        `Unknown option for "${name}": ${option} (allowed: ${allowed}; put -- before text that starts with a dash)`,
      );
    }
    if (options.has(option)) throw new Error(`${option} is given twice`);
    if (equals >= 0) {
      options.set(option, arg.slice(equals + 1));
      continue;
    }
    index += 1;
    const value = args[index];
    if (value === undefined || value.startsWith("--")) {
      throw new Error(
        `${option} needs a value (use ${option}=VALUE if it starts with --)`,
      );
    }
    options.set(option, value);
  }

  if (positionals.length > spec.maxPositionals) {
    throw new Error(
      `Unexpected argument for "${name}": ${positionals[spec.maxPositionals]}`,
    );
  }
  return { name, options, positionals };
}

const umlautSpellings: Record<string, string> = { ä: "ae", ö: "oe", ü: "ue" };

/** Lowercase text with umlauts as "u" and as "ue": people type both. */
const searchForms = (text: string) => {
  const lower = text.normalize("NFKC").toLowerCase().replaceAll("ß", "ss");
  const stripAccents = (value: string) =>
    value.normalize("NFD").replace(/(\p{Script=Latin})\p{Mn}+/gu, "$1");
  return [
    stripAccents(lower),
    stripAccents(lower.replace(/[äöü]/g, (char) => umlautSpellings[char]!)),
  ];
};

/**
 * Tasks whose title or content contains every word of the search, in any
 * order. Words match inside longer words, because German compounds them.
 */
export function filterTasksBySearch<
  T extends { title: string; content?: string | null },
>(tasks: readonly T[], search: string): T[] {
  const words = search.normalize("NFKC").match(/[\p{L}\p{M}\p{N}]+/gu);
  if (!words) throw new Error("--search needs at least one letter or digit");
  const wordForms = words.map(searchForms);
  return tasks.filter((task) => {
    const textForms = searchForms(`${task.title}\n${task.content ?? ""}`);
    return wordForms.every((forms) =>
      forms.some((form, index) => textForms[index]!.includes(form)),
    );
  });
}
