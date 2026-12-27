import {
  AuthOrchestrationReadScope,
  sessionGrantsScope,
  type AuthSessionState,
} from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { reportedScheduledRunStatus, type ScheduledTask } from "@t3tools/contracts/scheduledTask";
import type { WorkflowQuestion } from "@t3tools/contracts/workflow";
import * as Atom from "effect/reactivity/Atom";
import { msg, type M } from "gt-i18n";
import type { EnvironmentPresentation } from "../connection/presentation.ts";
import {
  allWorkflowRunNodes,
  groupWorkflowRuns,
  listedWorkflowRuns,
  readWorkflowQuestion,
  workflowRunLists,
  workflowRunState,
  type WorkflowRunNode,
} from "../workflows.ts";
import type { createServerEnvironmentAtoms } from "./server.ts";

interface Host {
  readonly environmentId: EnvironmentId;
  readonly host: string;
}

export interface WorkspaceRun extends Host {
  readonly node: WorkflowRunNode;
  readonly question?: WorkflowQuestion;
  readonly key: string;
}

export interface WorkspaceSchedule extends Host {
  readonly task: ScheduledTask;
  readonly timeZone: string | undefined;
  readonly key: string;
}

export function workspaceRunTitle(row: WorkspaceRun) {
  return row.question ? readWorkflowQuestion(row.question).title : row.node.run.title;
}

export function workspaceRunStatus(row: WorkspaceRun, m: M) {
  return row.question ? m(msg("Input required")) : workflowRunState(row.node, m).word;
}

export function workspaceScheduleStatus(task: ScheduledTask, m: M) {
  if (task.blockedByPolicy) return task.blockedByPolicy;
  if (!task.enabled) return m(msg("Paused"));
  switch (reportedScheduledRunStatus(task)) {
    case "failed":
      return m(msg("Failed"));
    case "running":
      return m(msg("Running"));
    case "queued":
      return m(msg("Queued"));
    default:
      return task.schedule.type === "webhook" ? m(msg("Listening")) : m(msg("Scheduled"));
  }
}

export function createAgentAutomation(input: {
  readonly connected: Atom.Atom<readonly EnvironmentId[]>;
  readonly session: (id: EnvironmentId) => Atom.Atom<AuthSessionState | null>;
  readonly presentation: (id: EnvironmentId) => Atom.Atom<EnvironmentPresentation | null>;
  readonly server: Pick<
    ReturnType<typeof createServerEnvironmentAtoms>,
    "workflowCounts" | "workflowsLive" | "scheduledTasksLive"
  >;
}) {
  const hosts = Atom.make((get) =>
    get(input.connected).flatMap((environmentId) => {
      const session = get(input.session(environmentId));
      if (!session || !sessionGrantsScope(session, AuthOrchestrationReadScope)) return [];
      const target = get(input.presentation(environmentId));
      if (!target?.entry.enabled || target.connection.phase !== "connected") return [];
      return [
        {
          environmentId,
          host: target.entry.target.label,
          workflows: target.serverConfig?.settings.workflowsEnabled === true,
        },
      ];
    }),
  );
  const workflowHosts = Atom.make((get) => get(hosts).filter((machine) => machine.workflows));

  // Keep the sidebar on the small counts stream. Only open a list when its page is visible.
  const pendingCount = Atom.make((get) => {
    let count = 0;
    for (const { environmentId } of get(workflowHosts)) {
      const live = get(input.server.workflowCounts({ environmentId, input: {} }));
      if (live._tag === "Success") count += live.value.needsYou;
    }
    return count;
  });

  const workflows = Atom.make((get) => {
    const attention: WorkspaceRun[] = [];
    const runs: WorkspaceRun[] = [];
    const unavailable: Host[] = [];
    let loading = false;
    const enabled = get(workflowHosts);
    for (const { environmentId, host } of enabled) {
      const live = get(input.server.workflowsLive({ environmentId, input: {} }));
      if (live._tag === "Initial") {
        loading = true;
        continue;
      }
      if (live._tag === "Failure") {
        unavailable.push({ host, environmentId });
        continue;
      }
      const snapshot = live.value;
      const grouped = groupWorkflowRuns(
        snapshot.workflows,
        listedWorkflowRuns(snapshot.runs, false).runs,
        snapshot.questions,
      );
      for (const node of workflowRunLists(grouped).all) {
        runs.push({
          environmentId,
          host,
          node,
          key: JSON.stringify([environmentId, node.run.runId]),
        });
      }
      // A child run has its own answer target. Do not attribute a child's question to its parent.
      for (const node of allWorkflowRunNodes(grouped)) {
        const key = JSON.stringify([environmentId, node.run.runId]);
        for (const question of node.questions) {
          attention.push({
            environmentId,
            host,
            node,
            question,
            key: JSON.stringify([environmentId, node.run.runId, question.name]),
          });
        }
        if (node.run.status === "paused") attention.push({ environmentId, host, node, key });
      }
    }
    attention.sort((a, b) =>
      (a.question?.askedAt ?? a.node.run.updatedAt).localeCompare(
        b.question?.askedAt ?? b.node.run.updatedAt,
      ),
    );
    runs.sort(
      (a, b) =>
        Number(a.node.run.endedAt !== null) - Number(b.node.run.endedAt !== null) ||
        b.node.run.updatedAt.localeCompare(a.node.run.updatedAt),
    );
    return { enabled: enabled.length > 0, attention, runs, unavailable, loading };
  });

  const schedules = Atom.make((get) => {
    const tasks: WorkspaceSchedule[] = [];
    const unavailable: Host[] = [];
    let loading = false;
    for (const { environmentId, host } of get(hosts)) {
      const live = get(input.server.scheduledTasksLive({ environmentId, input: {} }));
      if (live._tag === "Initial") {
        loading = true;
        continue;
      }
      if (live._tag === "Failure") {
        unavailable.push({ host, environmentId });
        continue;
      }
      for (const task of live.value.tasks) {
        tasks.push({
          environmentId,
          host,
          task,
          timeZone: live.value.timeZone,
          key: JSON.stringify([environmentId, task.id]),
        });
      }
    }
    tasks.sort(
      (a, b) =>
        Number(b.task.enabled) - Number(a.task.enabled) ||
        (a.task.nextRunAt ?? "~").localeCompare(b.task.nextRunAt ?? "~"),
    );
    return { tasks, unavailable, loading };
  });
  return { pendingCount, workflows, schedules };
}
