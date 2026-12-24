import { describe, expect, it } from "vitest";
import {
  replaceRichTextDocMarkdown,
  richTextDocToMarkdown,
  seedRichTextDoc,
} from "@will-be-done/slices/common";
import { descriptionText, sameDescription } from "./plainDescription";

// What the store keeps when the details save `text`.
const stored = (text: string) =>
  richTextDocToMarkdown(
    replaceRichTextDocMarkdown(seedRichTextDoc("", "content"), text, "content"),
    "content",
  );

describe("plain description", () => {
  it.each(["snake_case note", "a*b and [x]", "- item\n- two", "**bold** text"])(
    "shows %j as typed after a save",
    (typed) => {
      expect(descriptionText(stored(typed))).toBe(typed);
    },
  );

  it("drops extra escapes from older saves", () => {
    expect(descriptionText("Use snake\\_case")).toBe("Use snake_case");
  });

  it("keeps escapes that protect literal text", () => {
    expect(descriptionText(stored("\\*not bold\\*"))).toBe("\\*not bold*");
    expect(descriptionText(stored("\\# not a heading"))).toBe(
      "\\# not a heading",
    );
  });

  it("treats a typed text and its stored form as the same", () => {
    expect(sameDescription("snake_case note", stored("snake_case note"))).toBe(
      true,
    );
    expect(sameDescription("note ", "note")).toBe(true);
    expect(sameDescription("note", "other")).toBe(false);
  });
});
