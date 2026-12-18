import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { placeBeside } from "./placeBeside.ts";

const overlayCardClassName =
  "overflow-y-auto rounded-xl border border-ring bg-surface-sidebar text-content shadow-2xl";

// Clicks here belong to the details or to popovers they open, so they must
// not close the floating card. Clicks on a task move the card to that task.
const keepOpenSelector = [
  "[data-item-details-overlay]",
  "[data-focusable-key]",
  "[data-radix-popper-content-wrapper]",
  "[role='dialog']",
  "[role='menu']",
  "[role='listbox']",
].join(",");

function findAnchor(focusKey: string) {
  return document.querySelector(
    `[data-focusable-key="${CSS.escape(focusKey)}"]`,
  );
}

/** Floating details card that stays next to the selected task. */
export function AnchoredItemDetails({
  focusKey,
  onClose,
  children,
}: {
  focusKey: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number }>();

  const updatePosition = useCallback(() => {
    const anchor = findAnchor(focusKey);
    const card = cardRef.current;
    if (!anchor || !card) return;

    setPosition(
      placeBeside(
        anchor.getBoundingClientRect(),
        { width: card.offsetWidth, height: card.offsetHeight },
        { width: window.innerWidth, height: window.innerHeight },
        // Keep the app sidebar uncovered.
        document.getElementById("main-content")?.getBoundingClientRect().left ??
          0,
      ),
    );
  }, [focusKey]);

  useLayoutEffect(() => {
    updatePosition();

    let frame = 0;
    const scheduleUpdate = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(updatePosition);
    };

    const resizeObserver = new ResizeObserver(scheduleUpdate);
    if (cardRef.current) resizeObserver.observe(cardRef.current);
    const anchor = findAnchor(focusKey);
    if (anchor) resizeObserver.observe(anchor);

    // Tasks move with scrolling, resizing, drags and keyboard moves.
    window.addEventListener("scroll", scheduleUpdate, true);
    window.addEventListener("resize", scheduleUpdate);
    window.addEventListener("pointerup", scheduleUpdate);
    window.addEventListener("keyup", scheduleUpdate);

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      window.removeEventListener("scroll", scheduleUpdate, true);
      window.removeEventListener("resize", scheduleUpdate);
      window.removeEventListener("pointerup", scheduleUpdate);
      window.removeEventListener("keyup", scheduleUpdate);
    };
  }, [focusKey, updatePosition]);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Element) {
        if (event.target.closest(keepOpenSelector)) return;
      }
      onClose();
    };

    document.addEventListener("pointerdown", handlePointerDown, true);
    return () =>
      document.removeEventListener("pointerdown", handlePointerDown, true);
  }, [onClose]);

  return createPortal(
    <div
      ref={cardRef}
      data-item-details-overlay
      data-testid="item-details-panel"
      role="dialog"
      aria-label="Task details"
      className={cn(
        overlayCardClassName,
        "fixed z-[55] max-h-[calc(100dvh-16px)] w-[340px]",
        // Not "invisible": fields inside must take focus on the first render.
        !position && "pointer-events-none opacity-0",
      )}
      style={position}
    >
      {children}
    </div>,
    document.body,
  );
}

/** Details dialog in the middle of the window, over a dimmed page. */
export function CenteredItemDetails({
  onClose,
  children,
}: {
  onClose: () => void;
  children: ReactNode;
}) {
  return createPortal(
    <div
      data-item-details-overlay
      className="fixed inset-0 z-[55] flex items-start justify-center px-4 pt-[10vh]"
    >
      {/* Mouse-only backdrop; keyboard users close with Esc or the X. */}
      <div
        aria-hidden
        className="absolute inset-0 bg-black/40"
        onClick={onClose}
      />
      <div
        data-testid="item-details-panel"
        role="dialog"
        aria-label="Task details"
        className={cn(
          overlayCardClassName,
          "relative max-h-[80vh] w-full max-w-[560px]",
        )}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
