import {
  normalizeRichTextMarkdown,
  richTextMarkdownToPlainText,
} from "@will-be-done/slices/common";
import { parseQuickEntry, type QuickEntry } from "@will-be-done/slices/space";

/** A checkbox line of the note. Equal lines count as one item. */
export type NoteItem = {
  text: string;
  /** Finished only when every copy of the line is ticked. */
  open: boolean;
  /** Byte offsets of the spaces inside the open "[ ]" copies. */
  openMarks: number[];
};

/** What the last run knew about a line. Kept outside the note. */
export type NoteLink = {
  text: string;
  /** The start of the text, without day, time and length. */
  title: string;
  open: boolean;
  taskId: string;
  /** When the line left the note. It does nothing to the task. */
  goneAt?: number;
};

export type NoteState = { content: string; links: NoteLink[] };

export type KnownTask = { id: string; title: string; state: "todo" | "done" };

export type NotePlan = {
  create: { taskId: string; entry: QuickEntry }[];
  change: { taskId: string; entry: QuickEntry }[];
  finish: { taskId: string; title: string }[];
  reopen: { taskId: string; title: string }[];
  /** Links to save after the plan is done, in the order of the note. */
  links: NoteLink[];
};

const checkboxLine = /^( ?)(?:[-*+]|\d+[.)]) \[(.)\] +(.*\S)/u;
const codeFence = /^ {0,3}(?:```|~~~)/;
const hour = 60 * 60 * 1000;
const forgetAfter = 90 * 24 * hour;

/** Reads top-level checkboxes. Indented lines and code blocks are skipped. */
export function parseNote(content: string): {
  items: NoteItem[];
  indented: number;
} {
  const items = new Map<string, NoteItem>();
  let indented = 0;
  let inCode = false;
  let offset = 0;

  for (const line of content.split("\n")) {
    const start = offset;
    offset += Buffer.byteLength(line) + 1;
    if (codeFence.test(line)) inCode = !inCode;
    if (inCode) continue;

    const match = checkboxLine.exec(line.replace(/^\uFEFF/, ""));
    if (!match) {
      if (/^\s+[-*+] \[ \]/.test(line)) indented += 1;
      continue;
    }
    const [, , mark, text] = match;
    // Other marks, such as [-] for "cancelled", say neither open nor done.
    if (mark !== " " && mark !== "x" && mark !== "X") continue;

    const item = items.get(text) ?? { text, open: false, openMarks: [] };
    if (mark === " ") {
      item.open = true;
      item.openMarks.push(
        start + Buffer.byteLength(line.slice(0, line.indexOf("[") + 1)),
      );
    }
    items.set(text, item);
  }
  return { items: [...items.values()], indented };
}

const plainTitle = (title: string) =>
  richTextMarkdownToPlainText(title, "title").trim();

const readEntry = (text: string, writtenAt: Date): QuickEntry =>
  parseQuickEntry(text, writtenAt) ?? { title: text };

const storedTitle = (title: string) =>
  normalizeRichTextMarkdown(title, "title");

/** 1 for equal titles, 0 for titles that share nothing. */
export function similarity(a: string, b: string): number {
  const [short, long] = [a.toLowerCase(), b.toLowerCase()].sort(
    (x, y) => x.length - y.length,
  );
  if (short === long) return 1;
  if (short.length >= 4 && long.includes(short)) return 0.9;

  const pairs = (text: string) =>
    Array.from({ length: text.length - 1 }, (_, i) => text.slice(i, i + 2));
  const rest = pairs(long);
  const total = rest.length + pairs(short).length;
  let shared = 0;
  for (const pair of pairs(short)) {
    const index = rest.indexOf(pair);
    if (index === -1) continue;
    rest.splice(index, 1);
    shared += 1;
  }
  return total === 0 ? 0 : (2 * shared) / total;
}

/**
 * Finds the old link of each edited line. A line at the same place needs less
 * similarity than a line that also moved.
 */
function matchEditedLines(
  items: NoteItem[],
  links: NoteLink[],
  writtenAt: Date,
): Map<NoteItem, NoteLink> {
  const itemTexts = new Set(items.map((item) => item.text));
  const linkTexts = new Set(links.map((link) => link.text));

  // The place of a line is the nearest unchanged line above it.
  const placesOf = (rows: { text: string }[], known: Set<string>) => {
    let above = "";
    return new Map(
      rows.map(({ text }) => {
        const place = above;
        if (known.has(text)) above = text;
        return [text, place];
      }),
    );
  };
  const itemPlaces = placesOf(items, linkTexts);
  const linkPlaces = placesOf(links, itemTexts);

  const candidates = items
    .filter((item) => !linkTexts.has(item.text))
    .flatMap((item) => {
      const title = plainTitle(readEntry(item.text, writtenAt).title);
      return links
        .filter((link) => !itemTexts.has(link.text))
        .map((link) => {
          const samePlace =
            itemPlaces.get(item.text) === linkPlaces.get(link.text);
          const score = similarity(title, plainTitle(link.title));
          return { item, link, score, samePlace };
        });
    })
    .filter(({ score, samePlace }) => score >= (samePlace ? 0.5 : 0.8))
    .sort(
      (a, b) => Number(b.samePlace) - Number(a.samePlace) || b.score - a.score,
    );

  const matches = new Map<NoteItem, NoteLink>();
  const used = new Set<NoteLink>();
  for (const { item, link } of candidates) {
    if (matches.has(item) || used.has(link)) continue;
    matches.set(item, link);
    used.add(link);
  }
  return matches;
}

/**
 * Compares the note with the last run and says what must change in the app.
 * Only a change in the note counts, so edits in the app are never reverted.
 */
export function planNoteSync({
  items,
  links,
  tasks,
  inboxTasks,
  writtenAt,
  now,
  newId,
}: {
  items: NoteItem[];
  links: NoteLink[];
  /** Tasks of the links that still exist. */
  tasks: ReadonlyMap<string, KnownTask>;
  /** Open Inbox tasks. A new line with the same title takes one of them. */
  inboxTasks: KnownTask[];
  /** "Tomorrow" counts from the day the note was written. */
  writtenAt: Date;
  now: Date;
  newId: () => string;
}): NotePlan {
  const plan: NotePlan = {
    create: [],
    change: [],
    finish: [],
    reopen: [],
    links: [],
  };
  const live = links.filter((link) => link.goneAt === undefined);
  const gone = links.filter((link) => link.goneAt !== undefined);
  const liveByText = new Map(live.map((link) => [link.text, link]));
  const edited = matchEditedLines(items, live, writtenAt);
  const seen = new Set<NoteLink>();
  const linkedTaskIds = new Set(live.map((link) => link.taskId));

  // A line that comes back keeps its task, unless the task was finished long
  // before. Then "buy milk" is a new task.
  const returned = (text: string) =>
    gone.findLast(
      (link) =>
        link.text === text &&
        (tasks.get(link.taskId)?.state === "todo" ||
          now.getTime() - (link.goneAt ?? 0) < hour),
    );

  for (const item of items) {
    const { text, open } = item;
    const link = liveByText.get(text) ?? edited.get(item) ?? returned(text);

    if (!link) {
      if (!open) continue;
      const entry = readEntry(text, writtenAt);
      const title = plainTitle(entry.title);
      const existing = inboxTasks.find(
        (task) =>
          !linkedTaskIds.has(task.id) && plainTitle(task.title) === title,
      );
      const taskId = existing?.id ?? newId();
      if (!existing) {
        plan.create.push({
          taskId,
          entry: { ...entry, title: storedTitle(entry.title) },
        });
      }
      linkedTaskIds.add(taskId);
      plan.links.push({ text, title: entry.title, open, taskId });
      continue;
    }

    seen.add(link);
    const { taskId } = link;
    const task = tasks.get(taskId);
    let title = link.title;
    if (link.text !== text) {
      const entry = readEntry(text, writtenAt);
      title = entry.title;
      // An unchanged "tomorrow" was said on another day, so it stays as it is.
      const sameWhen =
        text.slice(title.length) === link.text.slice(link.title.length);
      if (task) {
        plan.change.push({
          taskId,
          entry: {
            ...(sameWhen ? {} : entry),
            // Keep a title that was edited in the app only.
            title: title === link.title ? task.title : storedTitle(title),
          },
        });
      }
    }
    if (task && link.open !== open) {
      if (!open && task.state === "todo") plan.finish.push({ taskId, title });
      if (open && task.state === "done") plan.reopen.push({ taskId, title });
    }
    plan.links.push({ text, title, open, taskId });
  }

  for (const link of links) {
    if (seen.has(link)) continue;
    const goneAt = link.goneAt ?? now.getTime();
    if (now.getTime() - goneAt < forgetAfter) {
      plan.links.push({ ...link, goneAt });
    }
  }
  return plan;
}
