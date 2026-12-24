type Rect = { top: number; bottom: number; left: number; right: number };
type Size = { width: number; height: number };

const GAP = 8;
const MARGIN = 8;

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(value, max));

/**
 * Places a floating card next to an anchor element, inside the viewport.
 * Order: right of the anchor, then left of it, then below it (or above it
 * when there is no room below). The left side must stay right of
 * `minLeft`, so the card does not cover the app sidebar.
 */
export function placeBeside(
  anchor: Rect,
  card: Size,
  viewport: Size,
  minLeft = 0,
) {
  const maxLeft = viewport.width - card.width - MARGIN;
  const maxTop = Math.max(MARGIN, viewport.height - card.height - MARGIN);

  const rightLeft = anchor.right + GAP;
  if (rightLeft <= maxLeft) {
    return { top: clamp(anchor.top, MARGIN, maxTop), left: rightLeft };
  }

  const leftLeft = anchor.left - GAP - card.width;
  if (leftLeft >= minLeft + MARGIN) {
    return { top: clamp(anchor.top, MARGIN, maxTop), left: leftLeft };
  }

  // Wide anchors, such as a task in the Today list: open as a drop-down.
  const left = clamp(anchor.left, minLeft + MARGIN, maxLeft);
  const below = anchor.bottom + GAP;
  const above = anchor.top - GAP - card.height;
  const top =
    below <= maxTop
      ? below
      : above >= MARGIN
        ? above
        : clamp(below, MARGIN, maxTop);

  return { top, left };
}
