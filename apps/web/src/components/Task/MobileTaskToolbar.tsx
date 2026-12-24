import { useAsyncDispatch, useSelectAsync } from "@will-be-done/hyperdb/react";
import { Trash2, Info } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { useFocusStore, parseColumnKey } from "@/store/focusSlice.ts";
import { getDOMSiblings } from "@/components/Focus/domNavigation.ts";
import {
  appDeleteModel,
  dailyEntryType,
  itemByListItemId,
} from "@will-be-done/slices/space";
import { useIsMobile } from "@/hooks/use-mobile.ts";
import { cn } from "@/lib/utils";
import { Route as SpaceRoute } from "@/routes/spaces.$spaceId.tsx";

const ITEM_TYPES = new Set(["task", "template", dailyEntryType]);

export const MobileTaskToolbar = () => {
  const isMobile = useIsMobile();
  const dispatch = useAsyncDispatch();
  const select = useSelectAsync();
  const navigate = useNavigate();
  const { spaceId } = SpaceRoute.useParams();
  const focusKey = useFocusStore((s) => s.focusItemKey);

  const parsed = focusKey ? parseColumnKey(focusKey) : null;
  const isItemFocused = parsed != null && ITEM_TYPES.has(parsed.type);
  const visible = isMobile && isItemFocused;

  const handleDelete = () => {
    if (!focusKey || !parsed) return;
    if (!confirm("Delete this task?")) return;
    const [upKey, downKey] = getDOMSiblings(focusKey as string);
    void dispatch(appDeleteModel({ id: parsed.id, modelType: parsed.type }));
    if (downKey) {
      useFocusStore.getState().focusByKey(downKey);
    } else if (upKey) {
      useFocusStore.getState().focusByKey(upKey);
    } else {
      useFocusStore.getState().resetFocus();
    }
  };

  const handleDetails = () => {
    if (!parsed) return;
    const { id, type } = parsed;
    if (type !== "task" && type !== "template" && type !== dailyEntryType) {
      return;
    }

    void (async () => {
      // A day entry has its own ID; the details page shows its task.
      const item = await select({
        selector: itemByListItemId,
        args: { id, modelType: type },
      });
      if (!item) return;
      await navigate({
        to: "/spaces/$spaceId/item-details/$itemId",
        params: { spaceId, itemId: item.id },
      });
    })();
  };

  return (
    <div
      className={cn(
        "fixed bottom-0 inset-x-0 z-50 transition-transform duration-200 ease-out",
        visible ? "translate-y-0" : "translate-y-full",
      )}
    >
      {/* The home indicator only needs the lower part of the safe area. */}
      <div className="flex items-center border-t border-border bg-surface-raised pb-[max(0px,calc(env(safe-area-inset-bottom)-12px))]">
        <ToolbarButton
          icon={<Trash2 size={18} />}
          label="Delete"
          onPress={handleDelete}
          destructive
        />
        <Divider />
        <ToolbarButton
          icon={<Info size={18} />}
          label="Task details"
          onPress={handleDetails}
        />
      </div>
    </div>
  );
};

const Divider = () => <div className="h-5 w-px shrink-0 bg-border" />;

const ToolbarButton = ({
  icon,
  label,
  onPress,
  destructive = false,
}: {
  icon: React.ReactNode;
  label: string;
  onPress: () => void;
  destructive?: boolean;
}) => (
  <button
    type="button"
    onPointerDown={(e) => {
      e.preventDefault();
      onPress();
    }}
    className={cn(
      "flex h-12 flex-1 cursor-pointer items-center justify-center gap-2 text-[14px] text-content transition-colors duration-100 active:bg-surface-elevated",
      destructive ? "active:text-red-400" : "active:text-accent-text",
    )}
  >
    {icon}
    {label}
  </button>
);
