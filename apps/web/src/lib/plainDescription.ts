import { normalizeRichTextMarkdown } from "@will-be-done/slices/common";

// Descriptions are stored as rich-text Markdown, and the details edit that
// Markdown source as plain text. The writer now keeps only the escapes it
// needs, but older saves still hold extra ones, such as "snake\_case".

/** Stored description Markdown in the form the writer saves today. */
export const descriptionText = (markdown: string): string =>
  markdown.includes("\\")
    ? normalizeRichTextMarkdown(markdown, "content")
    : markdown;

/** True when both texts store as the same Markdown. */
export const sameDescription = (left: string, right: string): boolean =>
  left === right ||
  normalizeRichTextMarkdown(left, "content") ===
    normalizeRichTextMarkdown(right, "content");
