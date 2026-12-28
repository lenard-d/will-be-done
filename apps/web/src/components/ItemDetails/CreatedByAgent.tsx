import { useAsyncSelector } from "@will-be-done/hyperdb/react";
import { agentProfileById } from "@will-be-done/slices/space";

/** Names the AI assistant next to the creation date. */
export function CreatedByAgent({ agentId }: { agentId: string }) {
  const { data: agent } = useAsyncSelector({
    selector: agentProfileById,
    args: { agentId },
  });
  return (
    <span className="min-w-0 break-words text-content-tinted">
      {/* The API uses the same words for an agent it cannot name. */}
      by {agent?.name ?? "an AI assistant"}
    </span>
  );
}
