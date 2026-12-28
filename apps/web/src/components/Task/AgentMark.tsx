import { Bot } from "lucide-react";
import { useAsyncSelector } from "@will-be-done/hyperdb/react";
import { agentProfileById } from "@will-be-done/slices/space";

function useAgentName(agentId: string) {
  const { data: agent } = useAsyncSelector({
    selector: agentProfileById,
    args: { agentId },
  });
  // The API uses the same words for an agent it cannot name.
  return agent?.name ?? "an AI assistant";
}

/** Quiet icon on a card for a task that an AI assistant created. */
export function AgentMark({ agentId }: { agentId: string }) {
  const label = `Created by ${useAgentName(agentId)}`;
  return (
    <span role="img" aria-label={label} title={label} className="shrink-0">
      <Bot className="size-3" aria-hidden />
    </span>
  );
}

/** Names the assistant next to the creation date in the details. */
export function CreatedByAgent({ agentId }: { agentId: string }) {
  return (
    <span className="min-w-0 break-words text-content-tinted">
      by {useAgentName(agentId)}
    </span>
  );
}
