import { createJSONStorage, persist } from "zustand/middleware";
import { create } from "zustand";

const DEFAULT_WIDTH = 288;
const MIN_WIDTH = 240;
const MAX_WIDTH = 380;

export const useItemDetailsOpen = create<{
  isOpen: boolean;
  toggle: () => void;
  setOpen: (v: boolean) => void;
}>()(
  persist(
    (set) => ({
      isOpen: false,
      toggle: () => set((s) => ({ isOpen: !s.isOpen })),
      setOpen: (v: boolean) => set({ isOpen: v }),
    }),
    {
      name: "item-details-open",
      storage: createJSONStorage(() => localStorage),
    },
  ),
);

/**
 * Where the details open:
 * - side: a resizable panel at the right edge of the window.
 * - anchored: a floating card next to the selected task.
 * - center: a dialog in the middle of the window.
 */
export const itemDetailsLayouts = ["side", "anchored", "center"] as const;
export type ItemDetailsLayout = (typeof itemDetailsLayouts)[number];

export const itemDetailsLayoutLabels: Record<ItemDetailsLayout, string> = {
  side: "Side panel",
  anchored: "Next to task",
  center: "Center",
};

export const useItemDetailsLayout = create<{
  layout: ItemDetailsLayout;
  setLayout: (layout: ItemDetailsLayout) => void;
}>()(
  persist(
    (set) => ({
      layout: "anchored",
      setLayout: (layout) => set({ layout }),
    }),
    {
      name: "item-details-layout",
      storage: createJSONStorage(() => localStorage),
      // Version 0 was a test build with a switch in the details header.
      // Version 1 makes "Next to task" the default for everyone once.
      version: 1,
      migrate: () => ({ layout: "anchored" as const }),
    },
  ),
);

export const useItemDetailsSize = create<{
  width: number;
  setWidth: (value: number) => void;
}>()(
  persist(
    (set) => ({
      width: DEFAULT_WIDTH,
      setWidth: (value: number) => {
        set({
          width: Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, value)),
        });
      },
    }),
    {
      name: "item-details-size",
      storage: createJSONStorage(() => localStorage),
    },
  ),
);

export const useItemDetailsEditRequest = create<{
  request: {
    itemId: string;
    field: "description" | "time";
    nonce: number;
  } | null;
  editDescription: (itemId: string) => void;
  editTime: (itemId: string) => void;
  clearRequest: () => void;
}>()((set) => ({
  request: null,
  editDescription: (itemId: string) =>
    set({
      request: {
        itemId,
        field: "description",
        nonce: Date.now(),
      },
    }),
  editTime: (itemId: string) =>
    set({ request: { itemId, field: "time", nonce: Date.now() } }),
  clearRequest: () => set({ request: null }),
}));
