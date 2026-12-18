type Rect = { top: number; left: number; right: number };
type Size = { width: number; height: number };

const GAP = 8;
const MARGIN = 8;

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(value, max));

/**
 * Places a floating card next to an anchor element. It prefers the right
 * side, then the left side, and covers the anchor only when neither side
 * has room. The card stays inside the viewport.
 */
export function placeBeside(anchor: Rect, card: Size, viewport: Size) {
  const maxLeft = viewport.width - card.width - MARGIN;
  const rightLeft = anchor.right + GAP;
  const leftLeft = anchor.left - GAP - card.width;

  const left =
    rightLeft <= maxLeft
      ? rightLeft
      : leftLeft >= MARGIN
        ? leftLeft
        : clamp(anchor.left, MARGIN, maxLeft);
  const top = clamp(
    anchor.top,
    MARGIN,
    Math.max(MARGIN, viewport.height - card.height - MARGIN),
  );

  return { top, left };
}
