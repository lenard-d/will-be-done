import { normalizeRichTextMarkdown } from "@will-be-done/slices/common";

// Descriptions are stored as rich-text Markdown. Its writer escapes
// punctuation it cannot prove safe, so "snake_case" is saved as
// "snake\_case", and it drops spaces at the edges. The details edit the
// Markdown source as plain text, so they hide those escapes and compare
// texts by their stored form.
const writerEscape = /\\([\\`*_{}[\]()#+\-.!|~<>&])/g;

/** Stored description Markdown without the writer's escapes. */
export const descriptionText = (markdown: string): string =>
  markdown.includes("\\") ? markdown.replace(writerEscape, "$1") : markdown;

/** True when both texts store as the same Markdown. */
export const sameDescription = (left: string, right: string): boolean =>
  left === right ||
  normalizeRichTextMarkdown(left, "content") ===
    normalizeRichTextMarkdown(right, "content");
