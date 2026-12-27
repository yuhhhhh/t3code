import { workspacePage, type WorkspacePage } from "@t3tools/client-runtime/state/agent-workspace";
import { createFileRoute } from "@tanstack/react-router";
import { AgentWorkspace } from "../components/AgentWorkspace";
import { HostedEmptyState } from "../components/HostedEmptyState";
import { useEnvironments } from "../state/environments";

function ChatIndexRouteView() {
  const { authGateState } = Route.useRouteContext();
  const { environments, isReady } = useEnvironments();
  const { section, project } = Route.useSearch();

  if (authGateState.status === "hosted-static") {
    if (!isReady) return null;
    if (environments.length === 0) return <HostedEmptyState />;
  }
  return <AgentWorkspace section={section ?? "global"} projectKey={project} />;
}

export const Route = createFileRoute("/_chat/")({
  validateSearch: (raw: Record<string, unknown>): { section?: WorkspacePage; project?: string } => {
    const section = workspacePage(raw.section);
    return {
      ...(section === "global" ? {} : { section }),
      ...(section === "projects" && typeof raw.project === "string"
        ? { project: raw.project }
        : {}),
    };
  },
  component: ChatIndexRouteView,
});
