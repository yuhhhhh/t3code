import { agentStatus, type TaskState } from "@t3tools/client-runtime/state/agent-workspace";
import { useMessages } from "gt-react";
import { CheckCircle2Icon, LoaderCircleIcon } from "lucide-react";
import { cn } from "../lib/utils";

export function AgentStatus({ state }: { state: TaskState }) {
  const m = useMessages();
  return (
    <span
      className={cn(
        "flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground",
        state === "running" && "text-primary",
        state === "completed" && "text-success-foreground",
        state === "attention" && "text-warning-foreground",
        state === "failed" && "text-destructive-foreground",
      )}
    >
      {state === "completed" ? (
        <CheckCircle2Icon className="size-3.5" />
      ) : state === "running" ? (
        <LoaderCircleIcon className="size-3.5" />
      ) : (
        <span
          className={cn("size-1.5 rounded-full bg-current", state === "idle" && "opacity-40")}
        />
      )}
      <span className="@max-sm/chat-header:sr-only">{agentStatus(state, m)}</span>
    </span>
  );
}
