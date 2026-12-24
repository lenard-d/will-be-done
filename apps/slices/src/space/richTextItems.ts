import {
  mergeRichTextDocs,
  normalizeRichTextMarkdown,
  replaceRichTextDocMarkdown,
  richTextDocToMarkdown,
  seedRichTextDoc,
  type RichTextKind,
} from "../common/richText";

type RichTextItem = {
  title: string;
  content?: string;
  titleDoc?: string;
  contentDoc?: string;
};

const syncField = (
  currentText: string | undefined,
  currentDoc: string | undefined,
  nextText: string | undefined,
  nextDoc: string | undefined,
  kind: RichTextKind,
): { text: string; doc: string } | undefined => {
  if (nextDoc !== undefined && nextDoc !== currentDoc) {
    // An editor may save before a synced edit reaches it.
    const doc = currentDoc ? mergeRichTextDocs(currentDoc, nextDoc) : nextDoc;
    return { doc, text: richTextDocToMarkdown(doc, kind) };
  }
  if ((nextText ?? "") === (currentText ?? "")) return undefined;
  // A text write edits the doc (seeded like every other replica would) so it
  // merges with concurrent editor changes instead of being overwritten.
  const doc = replaceRichTextDocMarkdown(
    currentDoc ?? seedRichTextDoc(currentText ?? "", kind),
    nextText ?? "",
    kind,
  );
  return { doc, text: richTextDocToMarkdown(doc, kind) };
};

// Keeps each Yjs doc and its markdown text in step for a whole-row write.
export const syncItemRichText = <T extends RichTextItem>(
  current: T,
  next: T,
): T => {
  const title = syncField(
    current.title,
    current.titleDoc,
    next.title,
    next.titleDoc,
    "title",
  );
  const content = syncField(
    current.content,
    current.contentDoc,
    next.content,
    next.contentDoc,
    "content",
  );
  const result: T = {
    ...next,
    ...(title ? { title: title.text, titleDoc: title.doc } : {}),
    ...(content ? { content: content.text, contentDoc: content.doc } : {}),
  };
  // Clearing content omits the field, as it did before docs existed.
  if (next.content === undefined && result.content === "")
    delete result.content;
  return result;
};

const syncContentRichText = <
  T extends { content: string; contentDoc?: string },
>(
  current: T,
  next: T,
  kind: RichTextKind,
): T => {
  const content = syncField(
    current.content,
    current.contentDoc,
    next.content,
    next.contentDoc,
    kind,
  );
  return content
    ? { ...next, content: content.text, contentDoc: content.doc }
    : next;
};

// Checklist items are single-line, so their content follows title rules.
export const syncChecklistItemRichText = <
  T extends { content: string; contentDoc?: string },
>(
  current: T,
  next: T,
): T => syncContentRichText(current, next, "title");

export const syncCommentRichText = <
  T extends { content: string; contentDoc?: string },
>(
  current: T,
  next: T,
): T => syncContentRichText(current, next, "content");

// Undo restores plain text but keeps the doc, because docs only merge forward.
// This edits the doc forward to match the text, so a concurrent edit from
// another device merges with the undone text instead of bringing back the old.
const alignDoc = (
  text: string | undefined,
  doc: string | undefined,
  kind: RichTextKind,
): string | undefined =>
  doc === undefined ||
  richTextDocToMarkdown(doc, kind) ===
    normalizeRichTextMarkdown(text ?? "", kind)
    ? doc
    : replaceRichTextDocMarkdown(doc, text ?? "", kind);

export const alignItemRichText = <T extends RichTextItem>(row: T): T => {
  const titleDoc = alignDoc(row.title, row.titleDoc, "title");
  const contentDoc = alignDoc(row.content, row.contentDoc, "content");
  if (titleDoc === row.titleDoc && contentDoc === row.contentDoc) return row;
  // A missing doc stays an omitted key: undefined is not a storable value.
  return {
    ...row,
    ...(titleDoc === undefined ? {} : { titleDoc }),
    ...(contentDoc === undefined ? {} : { contentDoc }),
  };
};

export const alignChecklistItemRichText = <
  T extends { content: string; contentDoc?: string },
>(
  row: T,
): T => {
  const contentDoc = alignDoc(row.content, row.contentDoc, "title");
  return contentDoc === row.contentDoc ? row : { ...row, contentDoc };
};
