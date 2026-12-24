import {
  plainTextToRichTextMarkdown,
  richTextMarkdownToPlainText,
} from "@will-be-done/slices/common";

// Task, template and checklist titles are stored as rich-text Markdown, so
// "a_b" is saved as "a\_b". These views edit plain text, so they convert at
// the edges. Text without Markdown syntax is the same in both forms and skips
// the parser.
const markdownSyntax = /[\\`*_~[\]<>&!]|^\s*(?:[#>+-]|\d+[.)])|\s$|https?:/;

/** Stored title Markdown as the text the user sees and edits. */
export const titleText = (markdown: string): string =>
  markdownSyntax.test(markdown)
    ? richTextMarkdownToPlainText(markdown, "title")
    : markdown;

/** Text the user typed as title Markdown that reads back as the same text. */
export const titleMarkdown = (text: string): string =>
  markdownSyntax.test(text) ? plainTextToRichTextMarkdown(text, "title") : text;
