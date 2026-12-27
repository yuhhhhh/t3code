import { MemoryButton, MemoryControls } from "./AgentMemory";
import { PullRequestGlyph } from "./pullRequest/pullRequestIcons";
import { useAtomValue } from "@effect/atom-react";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  workspaceLabels,
  workspaceRunTitle,
  workspaceRunStatus,
  workspaceScheduleStatus,
  type AgentBatch,
  type WorkspaceRun,
  type WorkspaceSchedule,
  attentionReason,
  type WorkspacePage,
  agentStatus,
  agentBranchActive,
  processTitle,
  processMessage,
  agentProjectModel,
  agentResultLabel,
  type AgentNode,
  type AgentProject,
  type AgentState,
} from "@t3tools/client-runtime/state/agent-workspace";
import { Link, useNavigate } from "@tanstack/react-router";
import { T, useGT, useMessages } from "gt-react";
import {
  ActivityIcon,
  ArrowUpIcon,
  BotIcon,
  CalendarClockIcon,
  CheckCircle2Icon,
  Clock3Icon,
  ChartNoAxesColumnIcon,
  InboxIcon,
  SettingsIcon,
  ChevronLeftIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CircleDotIcon,
  FolderGit2Icon,
  LayersIcon,
  OrbitIcon,
  PlusIcon,
  SquareIcon,
  SquarePenIcon,
  WorkflowIcon,
} from "lucide-react";
import { useState } from "react";
import SidebarHistory from "./Sidebar";
import { scheduleLabel } from "./settings/scheduledTasksSettings.logic";
import { useClientSettings } from "../hooks/useSettings";
import { useIssuesSupported, usePullRequestsSupported } from "../state/environments";
import { readPullRequestListPreferences } from "./pullRequest/pullRequestListPreferences";
import { readIssueListPreferences } from "./issue/issueListPreferences";
import { useEnvironmentLookups, useSortedProjectGroups } from "./CommandPaletteLookups";
import { openCommandPalette } from "../commandPaletteBus";
import { isElectron } from "../env";
import { useNewThreadHandler } from "../hooks/useHandleNewThread";
import { useScratchProject } from "../hooks/useScratchProject";
import { cn } from "../lib/utils";
import { workspaceAreaProps } from "../lib/workspaceFocus";
import { agentWorkspace as desk } from "../state/agentWorkspace";
import { usePrimaryEnvironmentId } from "../state/environments";
import { textDirection } from "../textDirection";
import { buildThreadRouteParams } from "../threadRoutes";
import { WorkspacePageHeader } from "./WorkspacePageHeader";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";
import { SidebarInset } from "./ui/sidebar";
import { Textarea } from "./ui/textarea";
import { Toggle, ToggleGroup } from "./ui/toggle-group";

function AgentStatus({ state }: { state: AgentState }) {
  const m = useMessages();
  return (
    <span
      className={cn(
        "flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground",
        state === "running" && "text-success-foreground",
        state === "attention" && "text-warning-foreground",
        state === "failed" && "text-destructive-foreground",
      )}
    >
      <span className={cn("size-1.5 rounded-full bg-current", state === "idle" && "opacity-40")} />
      {agentStatus(state, m)}
    </span>
  );
}

function AgentRow({
  node,
  owner,
  nested = false,
}: {
  node: AgentNode;
  owner: AgentProject;
  nested?: boolean;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(true);
  const { thread, children } = node;
  const canStop = !nested && owner.writable && thread.runtime?.activeRunId;
  const ChildToggle = expanded ? ChevronDownIcon : ChevronRightIcon;
  return (
    <li>
      <div className="flex min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-muted/60">
        {children.length > 0 ? (
          <Button
            size="icon-micro"
            variant="ghost-muted"
            aria-expanded={expanded}
            aria-label={gt`Subagents`}
            onClick={() => setExpanded(!expanded)}
          >
            <ChildToggle />
          </Button>
        ) : (
          <span className="flex size-5 shrink-0 items-center justify-center text-muted-foreground">
            {nested ? <WorkflowIcon className="size-3.5" /> : <BotIcon className="size-4" />}
          </span>
        )}
        <button
          type="button"
          className="flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-0.5 text-start outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          onClick={() =>
            void navigate({
              to: "/$environmentId/$threadId",
              params: buildThreadRouteParams(scopeThreadRef(thread.environmentId, thread.id)),
            })
          }
        >
          <span
            dir={textDirection(thread.title)}
            className="max-w-full truncate text-sm font-medium"
          >
            {thread.title}
          </span>
        </button>
        <AgentStatus state={owner.connected ? node.state : "offline"} />
        {canStop ? (
          <Button
            size="icon-xs"
            variant="ghost-destructive"
            aria-label={gt`Stop ${{ title: thread.title }}`}
            onClick={() => void desk.stop(thread)}
          >
            <SquareIcon className="size-2.5 fill-current text-destructive-foreground" />
          </Button>
        ) : null}
      </div>
      {expanded && children.length > 0 ? (
        <ul className="ml-4 border-l border-border pl-1">
          {children.map((child) => (
            <AgentRow key={child.key} node={child} owner={owner} nested />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function ProjectPanel({
  entry,
  selected,
  busy,
  overview,
}: {
  entry: AgentProject;
  selected: boolean;
  overview: boolean;
  busy: boolean;
}) {
  const gt = useGT();
  const m = useMessages();
  const start = useNewThreadHandler();
  const [all, setAll] = useState(false);
  const { project, key, host, writable } = entry;
  const navigate = useNavigate();
  const agents = overview ? entry.agents.filter((node) => agentBranchActive(node)) : entry.agents;
  const open = () => void navigate({ to: "/", search: { section: "projects", project: key } });
  return (
    <section
      className={cn(
        "min-w-0 overflow-hidden rounded-2xl border bg-card shadow-xs/5",
        selected ? "border-primary/60 ring-1 ring-primary/15" : "border-border",
      )}
    >
      <div
        className={cn(
          "flex items-center gap-3 border-b px-4 py-3",
          selected ? "bg-primary/6" : "bg-muted/30",
        )}
      >
        {overview ? (
          <Checkbox
            checked={selected}
            disabled={busy || (!writable && !selected)}
            aria-label={gt`Select ${{ project: project.title }}`}
            onCheckedChange={() => desk.toggle(key)}
          />
        ) : null}
        <button
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-start disabled:cursor-default"
          type="button"
          aria-pressed={overview ? selected : undefined}
          disabled={overview && (busy || (!writable && !selected))}
          onClick={overview ? () => desk.toggle(key) : open}
        >
          <FolderGit2Icon
            className={cn("size-5 shrink-0", selected ? "text-primary" : "text-muted-foreground")}
          />
          <span className="flex min-w-0 flex-col">
            <span dir="auto" className="truncate text-sm font-semibold">
              {project.title}
            </span>
            <span dir="ltr" className="truncate text-xs text-muted-foreground">
              <bdi>{host}</bdi> · {agentProjectModel(entry, m)}
            </span>
          </span>
        </button>
        {entry.canManageMemory && !project.isScratch ? (
          <MemoryButton
            target={{ environmentId: project.environmentId, projectId: project.id }}
            title={project.title}
          />
        ) : null}
        {overview ? (
          <Button size="icon-xs" variant="ghost-muted" aria-label={gt`Open project`} onClick={open}>
            <ChevronRightIcon />
          </Button>
        ) : (
          <Button
            size="icon-xs"
            variant="ghost-muted"
            aria-label={gt`New agent in ${{ project: project.title }}`}
            onClick={() => void start(scopeProjectRef(project.environmentId, project.id))}
            disabled={!writable}
          >
            <PlusIcon />
          </Button>
        )}
      </div>
      {agents.length ? (
        <ul className="space-y-0.5 p-2">
          {(all ? agents : agents.slice(0, 4)).map((node) => (
            <AgentRow key={node.key} node={node} owner={entry} />
          ))}
        </ul>
      ) : (
        <div className="flex items-center gap-2 px-5 py-5 text-sm text-muted-foreground">
          <BotIcon className="size-4" />
          {overview && entry.agents.length ? gt`Idle` : gt`No agents yet`}
        </div>
      )}
      {agents.length > 4 ? (
        <div className="px-3 pb-2">
          <Button variant="ghost-muted" size="xs" onClick={() => setAll(!all)}>
            {all ? gt`Show less` : gt`Show all ${{ count: agents.length }} agents`}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

function AgentComposer() {
  const gt = useGT();
  const m = useMessages();
  const form = useAtomValue(desk.draft);
  const busy = useAtomValue(desk.busy);
  const canSend = useAtomValue(desk.canSend);
  const results = useAtomValue(desk.results);
  const unavailable = useAtomValue(desk.unavailable);
  const coordinated = form.mode === "coordinate";
  const showHost = new Set(results.map((row) => row.host)).size > 1;

  return (
    <>
      <div className="rounded-2xl border border-border bg-background p-2 shadow-md/5 focus-within:border-primary/60">
        <Textarea
          className="[&_textarea]:resize-none"
          unstyled
          rows={3}
          value={form.prompt}
          disabled={busy}
          aria-label={gt`Task`}
          placeholder={
            coordinated
              ? gt`Describe a goal for the global agent to plan and delegate…`
              : gt`What should each selected project work on?`
          }
          onChange={(e) => desk.update({ prompt: e.currentTarget.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void desk.send();
            }
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-0.5">
          <ToggleGroup
            aria-label={gt`Execution mode`}
            value={[form.mode]}
            disabled={busy}
            onValueChange={([mode]) => {
              if (mode === "coordinate" || mode === "parallel") desk.update({ mode });
            }}
          >
            <Toggle value="parallel">
              <LayersIcon />
              <T>Parallel</T>
            </Toggle>
            <Toggle value="coordinate">
              <OrbitIcon />
              <T>Coordinate</T>
            </Toggle>
          </ToggleGroup>
          <Button disabled={!canSend} onClick={() => void desk.send()}>
            {busy ? gt`Starting…` : gt`Run`}
            {form.selected.length > 0 ? (
              <span className="tabular-nums">{form.selected.length}</span>
            ) : null}
            <ArrowUpIcon />
          </Button>
        </div>
      </div>
      <MemoryControls />
      {coordinated ? (
        <p className="mt-3 text-xs text-muted-foreground">
          <T>One coordinator per machine uses T3 tools to assign work and collect results.</T>
        </p>
      ) : null}
      {unavailable ? (
        <p className="mt-3 text-sm text-destructive-foreground" role="alert">
          <T>
            Some targets are unavailable. Check access and provider settings or clear the selection.
          </T>
        </p>
      ) : null}
      {results.length > 0 ? (
        <div role="status" className="mt-3 flex flex-wrap gap-2 text-xs">
          {results.map((r) => {
            const key = JSON.stringify(r.keys);
            const label = (
              <>
                <bdi>{r.title}</bdi> · {agentResultLabel(r, m)}
                {r.host && showHost ? (
                  <span className="ml-1.5 text-muted-foreground">· {r.host}</span>
                ) : null}
              </>
            );
            return r.threadRef ? (
              <Link
                key={key}
                to="/$environmentId/$threadId"
                params={buildThreadRouteParams(r.threadRef)}
                className="inline-flex max-w-full items-center gap-1 rounded-lg bg-success/10 px-3 py-2 text-success-foreground hover:underline"
              >
                <span className="truncate">{label}</span>
                <ChevronRightIcon className="size-3.5 shrink-0" />
              </Link>
            ) : (
              <span
                key={key}
                className={cn(
                  "rounded-lg bg-muted px-3 py-2",
                  "error" in r && "text-destructive-foreground",
                )}
              >
                {label}
              </span>
            );
          })}
        </div>
      ) : null}
    </>
  );
}

function ProcessPanel() {
  const m = useMessages();
  const hosts = useAtomValue(desk.processes);
  if (!hosts.length)
    return <p className="text-sm text-muted-foreground">{processMessage("Failure", m)}</p>;
  return (
    <div className={cn("mb-5 grid gap-3", hosts.length > 1 && "@3xl:grid-cols-2")}>
      {hosts.map(({ host, environmentId, status, rows }) => (
        <section key={environmentId} className="min-w-0 rounded-xl border bg-card p-3 text-xs">
          <h3 className="mb-2 flex items-center gap-2 font-medium">
            <ActivityIcon className="size-4 text-primary" />
            {host} · {processTitle(m)} {rows.length || null}
          </h3>
          <div className="max-h-96 overflow-auto">
            {rows.length
              ? rows.map((row) => (
                  <div
                    key={row.key}
                    className="flex flex-wrap justify-between gap-x-2 border-t py-1.5 tabular-nums"
                  >
                    <span dir="auto" className="truncate">
                      {row.name}
                    </span>
                    <span dir="ltr" className="text-muted-foreground">
                      {row.usage}
                    </span>
                  </div>
                ))
              : processMessage(status, m)}
          </div>
        </section>
      ))}
    </div>
  );
}

function HistoryPage() {
  const [reveal] = useState(() => ({ observedKey: null, pendingKey: null }));
  return (
    <div className="mx-auto flex h-full max-w-3xl flex-col overflow-hidden [&_[data-sidebar=content]]:min-h-0">
      <SidebarHistory routeReveal={reveal} />
    </div>
  );
}

function ProjectTools({ entry }: { entry: AgentProject | undefined }) {
  const gt = useGT();
  const navigate = useNavigate();
  const { environmentLabelById } = useEnvironmentLookups();
  const groups = useSortedProjectGroups(environmentLabelById);
  const current =
    entry &&
    groups.find((group) =>
      group.memberProjectRefs.some(
        (ref) =>
          ref.environmentId === entry.project.environmentId && ref.projectId === entry.project.id,
      ),
    );
  const prs = usePullRequestsSupported();
  const issues = useIssuesSupported();
  return (
    <div className="mb-5 flex flex-wrap items-center gap-2">
      {current ? (
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            void navigate({
              to: "/projects/$projectKey",
              params: { projectKey: current.projectKey },
            })
          }
        >
          <SettingsIcon />
          {gt`Project settings`}
        </Button>
      ) : null}
      {prs || issues ? (
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-muted p-1">
          <span className="flex items-center gap-1.5 px-2 text-xs text-muted-foreground">
            <PullRequestGlyph.pullRequest className="size-3.5" />
            {gt`Git workspace`}
          </span>
          {issues ? (
            <Button
              size="xs"
              variant="ghost"
              onClick={() => void navigate({ to: "/issues", search: readIssueListPreferences() })}
            >{gt`Issues`}</Button>
          ) : null}
          {prs ? (
            <Button
              size="xs"
              variant="ghost"
              onClick={() =>
                void navigate({ to: "/pull-requests", search: readPullRequestListPreferences() })
              }
            >{gt`Pull requests`}</Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function WorkspaceList({
  kind,
  batch,
}: {
  kind: "attention" | "monitor" | "history";
  batch?: AgentBatch;
}) {
  const { attention, running, history } = useAtomValue(desk.groups);
  const items =
    batch?.members ??
    (kind === "attention" ? attention : kind === "monitor" ? running : history.slice(0, 5));
  const gt = useGT();
  const m = useMessages();
  if (items.length === 0)
    return kind !== "monitor" ? null : (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed py-12 text-sm text-muted-foreground">
        <CheckCircle2Icon className="size-6 text-success-foreground" />
        {gt`No agents running`}
      </div>
    );
  return (
    <ul className="divide-y rounded-xl border bg-card">
      {items.map(({ entry, node }) => {
        const projectName = entry.project.isScratch ? gt`Global agent` : entry.project.title;
        return (
          <li key={node.key} className="flex items-center gap-2 px-4 py-3">
            <BotIcon className="size-4 shrink-0 text-muted-foreground" />
            <Link
              className="flex min-w-0 flex-1 flex-col gap-0.5 text-start hover:text-primary"
              to="/$environmentId/$threadId"
              params={buildThreadRouteParams(
                scopeThreadRef(node.thread.environmentId, node.thread.id),
              )}
            >
              <span dir="auto" className="max-w-full truncate text-sm font-medium">
                {batch ? projectName : node.thread.title}
              </span>
              <span dir="auto" className="max-w-full truncate text-xs text-muted-foreground">
                {batch ? node.thread.title : projectName} · {entry.host}
              </span>
            </Link>
            {kind === "attention" ? (
              <span className="text-xs text-warning-foreground">{attentionReason(node, m)}</span>
            ) : (
              <AgentStatus state={entry.connected ? node.state : "offline"} />
            )}
            {kind === "monitor" &&
            entry.writable &&
            node.thread.runtime?.activeRunId &&
            node.thread.lineage.relationshipToParent !== "subagent" ? (
              <Button
                size="xs"
                variant="ghost-destructive"
                onClick={() => void desk.stop(node.thread)}
              >{gt`Stop`}</Button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function BatchHistory() {
  const gt = useGT();
  const batches = useAtomValue(desk.batches);
  const [all, setAll] = useState(false);
  if (!batches.length) return null;
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-sm font-semibold">{gt`Recent activity`}</h2>
      <div className="divide-y rounded-xl border bg-card">
        {(all ? batches : batches.slice(0, 5)).map((batch) => (
          <details key={batch.group.id} className="group/batch">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm hover:bg-muted/50">
              <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground group-open/batch:rotate-90" />
              <span className="min-w-0 flex-1 truncate font-medium" dir="auto">
                {batch.group.name}
              </span>
              <span className="max-w-1/3 truncate text-xs text-muted-foreground">
                {batch.members
                  .map(({ entry }) => (entry.project.isScratch ? entry.host : entry.project.title))
                  .join(" · ")}
              </span>
            </summary>
            <div className="px-3 pb-3">
              <WorkspaceList kind="monitor" batch={batch} />
            </div>
          </details>
        ))}
      </div>
      {batches.length > 5 ? (
        <Button variant="ghost-muted" size="sm" onClick={() => setAll(!all)}>
          {all ? gt`Show less` : gt`Show more`}
        </Button>
      ) : null}
    </section>
  );
}

function LoadStatus({
  loading,
  unavailable,
  empty,
}: {
  loading: boolean;
  unavailable: readonly { host: string; environmentId: string }[];
  empty: string | null;
}) {
  const gt = useGT();
  if (!loading && unavailable.length === 0 && !empty) return null;
  return (
    <div role="status" className="flex flex-col gap-1 p-4 text-sm text-muted-foreground">
      {loading ? gt`Loading…` : null}
      {unavailable.map(({ host, environmentId }) => (
        <span key={environmentId}>
          {host} · {gt`Unavailable`}
        </span>
      ))}
      {!loading && !unavailable.length ? empty : null}
    </div>
  );
}

const automationLink =
  "flex items-center gap-3 px-4 py-3 hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

function RunLink({ row }: { row: WorkspaceRun }) {
  const m = useMessages();
  const { environmentId, host, node, question } = row;
  const run = node.run;
  const pending = question || node.questions.length || run.status === "paused";
  return (
    <li>
      <Link
        to="/workflows"
        search={{
          env: environmentId,
          run: run.runId,
          ...(question ? { view: "queue" as const, question: question.name } : {}),
        }}
        className={automationLink}
      >
        <WorkflowIcon className="size-4 shrink-0 text-muted-foreground" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span dir="auto" className="truncate text-sm font-medium">
            {workspaceRunTitle(row)}
          </span>
          <span className="truncate text-xs text-muted-foreground">
            {question ? run.title : run.workflow} · {host}
          </span>
        </span>
        <span
          className={cn(
            "text-xs text-muted-foreground",
            pending && "text-warning-foreground",
            run.status === "completed" && "text-success-foreground",
          )}
        >
          {workspaceRunStatus(row, m)}
        </span>
        <ChevronRightIcon className="size-3.5 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}

function ScheduleLink({ row }: { row: WorkspaceSchedule }) {
  const m = useMessages();
  const timestampFormat = useClientSettings((settings) => settings.timestampFormat);
  const { environmentId, task, host, timeZone } = row;
  return (
    <li>
      <Link
        to="/settings/scheduled-tasks"
        search={{ environmentId, taskId: task.id }}
        className={automationLink}
      >
        <CalendarClockIcon className="size-4 shrink-0 text-muted-foreground" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span dir="auto" className="truncate text-sm font-medium">
            {task.title}
          </span>
          <span className="truncate text-xs text-muted-foreground">
            {scheduleLabel(task.schedule, timestampFormat, timeZone, task.nextRunAt, m)} · {host}
          </span>
        </span>
        <span
          className={cn(
            "max-w-1/3 truncate text-xs text-muted-foreground",
            task.enabled && task.lastRunStatus === "failed" && "text-destructive-foreground",
          )}
        >
          {workspaceScheduleStatus(task, m)}
        </span>
        <ChevronRightIcon className="size-3.5 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}

function AttentionPage() {
  const gt = useGT();
  const { attention: agents } = useAtomValue(desk.groups);
  const { attention, loading, unavailable } = useAtomValue(desk.automation.workflows);
  if (!agents.length && !attention.length && !loading && !unavailable.length) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed py-12 text-sm text-muted-foreground">
        <CheckCircle2Icon className="size-6 text-success-foreground" />
        {gt`Nothing needs your attention`}
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <WorkspaceList kind="attention" />
      {attention.length ? (
        <section>
          <h2 className="mb-3 text-sm font-semibold">
            {gt`Workflows`}{" "}
            <span className="ml-1 text-xs font-normal text-muted-foreground">
              {attention.length}
            </span>
          </h2>
          <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            {attention.map((row) => (
              <RunLink key={row.key} row={row} />
            ))}
          </ul>
        </section>
      ) : null}
      <LoadStatus loading={loading} unavailable={unavailable} empty={null} />
    </div>
  );
}

function AutomationPage() {
  const gt = useGT();
  const workflows = useAtomValue(desk.automation.workflows);
  const schedules = useAtomValue(desk.automation.schedules);
  const [allRuns, setAllRuns] = useState(false);
  const [allTasks, setAllTasks] = useState(false);
  const { runs } = workflows;
  const { tasks } = schedules;
  return (
    <div className="grid items-start gap-5 @4xl:grid-cols-2">
      <section className="min-w-0 overflow-hidden rounded-xl border bg-card shadow-xs">
        <h2>
          <Link
            to="/workflows"
            className="flex items-center gap-2 border-b bg-muted/30 px-4 py-3.5 text-sm font-semibold hover:bg-muted/60"
          >
            <WorkflowIcon className="size-4 text-primary" />
            {gt`Workflows`}
            <span className="text-xs font-normal text-muted-foreground">{runs.length}</span>
            <ChevronRightIcon className="ml-auto size-4 text-muted-foreground" />
          </Link>
        </h2>
        <ul className="divide-y">
          {(allRuns ? runs : runs.slice(0, 6)).map((row) => (
            <RunLink key={row.key} row={row} />
          ))}
        </ul>
        {runs.length > 6 ? (
          <Button
            className="w-full"
            size="sm"
            variant="ghost-muted"
            onClick={() => setAllRuns(!allRuns)}
          >
            {allRuns ? gt`Show less` : gt`Show more`}
          </Button>
        ) : null}
        {workflows.enabled ? (
          <LoadStatus
            loading={workflows.loading}
            unavailable={workflows.unavailable}
            empty={runs.length ? null : gt`No workflow runs yet`}
          />
        ) : (
          <div className="flex items-center gap-3 p-4 text-sm text-muted-foreground">
            {gt`Workflows are off`}
            <Link
              to="/settings/labs"
              className="ml-auto text-primary hover:underline"
            >{gt`Labs`}</Link>
          </div>
        )}
      </section>
      <section className="min-w-0 overflow-hidden rounded-xl border bg-card shadow-xs">
        <h2>
          <Link
            to="/settings/scheduled-tasks"
            className="flex items-center gap-2 border-b bg-muted/30 px-4 py-3.5 text-sm font-semibold hover:bg-muted/60"
          >
            <CalendarClockIcon className="size-4 text-primary" />
            {gt`Scheduled tasks`}
            <span className="text-xs font-normal text-muted-foreground">{tasks.length}</span>
            <ChevronRightIcon className="ml-auto size-4 text-muted-foreground" />
          </Link>
        </h2>
        <ul className="divide-y">
          {(allTasks ? tasks : tasks.slice(0, 6)).map((row) => (
            <ScheduleLink key={row.key} row={row} />
          ))}
        </ul>
        {tasks.length > 6 ? (
          <Button
            className="w-full"
            size="sm"
            variant="ghost-muted"
            onClick={() => setAllTasks(!allTasks)}
          >
            {allTasks ? gt`Show less` : gt`Show more`}
          </Button>
        ) : null}
        <LoadStatus
          loading={schedules.loading}
          unavailable={schedules.unavailable}
          empty={tasks.length ? null : gt`No scheduled tasks yet`}
        />
      </section>
    </div>
  );
}

function ProjectGrid({
  overview,
  projectKey,
}: {
  overview: boolean;
  projectKey: string | undefined;
}) {
  const gt = useGT();
  const m = useMessages();
  const navigate = useNavigate();
  const { entries, global, history, running } = useAtomValue(desk.groups);
  const attentionCount = useAtomValue(desk.attentionCount);
  const active = entries.find((p) => p.key === projectKey);
  const shown = active ? [active] : entries;
  const form = useAtomValue(desk.draft);
  const busy = useAtomValue(desk.busy);
  const primary = usePrimaryEnvironmentId();
  const scratch = useScratchProject();
  const scratchId = scratch.scratchEnvironmentId(primary);
  const labels = workspaceLabels(m);
  return (
    <>
      {overview && entries.length ? <AgentComposer /> : null}
      {!overview ? <ProjectTools entry={active} /> : null}
      {overview ? (
        <>
          <div className="mt-5 mb-5 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="ghost-muted"
              onClick={() => void navigate({ to: "/", search: { section: "monitor" } })}
            >
              <CircleDotIcon className="text-success-foreground" />
              {gt`Running`} {running.length}
            </Button>
            <Button
              size="sm"
              variant="ghost-muted"
              onClick={() => void navigate({ to: "/", search: { section: "attention" } })}
            >
              <InboxIcon className="text-warning-foreground" />
              {labels.attention} {attentionCount}
            </Button>
          </div>
          {global.map((group) => {
            const live = group.agents.filter((node) => agentBranchActive(node));
            return live.length ? (
              <ul key={group.key} className="mb-5 rounded-xl border bg-card p-2">
                {live.map((node) => (
                  <AgentRow key={node.key} node={node} owner={group} />
                ))}
              </ul>
            ) : null;
          })}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">
              {labels.projects}{" "}
              <span className="ml-1 text-xs font-normal text-muted-foreground">
                {entries.length}
              </span>
            </h2>
            {entries.length || form.selected.length ? (
              <Button variant="ghost-muted" size="xs" disabled={busy} onClick={desk.selectAll}>
                {form.selected.length ? gt`Clear selection` : gt`Select all`}
              </Button>
            ) : null}
          </div>
        </>
      ) : null}
      {shown.length ? (
        <div
          className={cn(
            "grid items-start gap-4",
            shown.length > 1 && "@3xl:grid-cols-2",
            shown.length > 2 && "@5xl:grid-cols-3",
          )}
        >
          {shown.map((entry) => (
            <ProjectPanel
              key={entry.key}
              entry={entry}
              overview={overview}
              selected={overview && form.selected.includes(entry.key)}
              busy={busy}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed py-12 text-sm text-muted-foreground">
          <FolderGit2Icon className="size-7" />
          {gt`Add a project to start your first agent.`}
          {scratchId ? (
            <Button variant="outline" onClick={() => void scratch.startScratchThread(scratchId)}>
              <SquarePenIcon />
              <T>Start without a project</T>
            </Button>
          ) : null}
        </div>
      )}
      {overview && history.length > 0 ? (
        <section className="mt-8">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">{gt`Recent activity`}</h2>
            <Button
              size="xs"
              variant="ghost-muted"
              onClick={() => void navigate({ to: "/", search: { section: "history" } })}
            >
              {labels.history}
              <ChevronRightIcon />
            </Button>
          </div>
          <WorkspaceList kind="history" />
        </section>
      ) : null}
    </>
  );
}

export function AgentWorkspace({
  section,
  projectKey,
}: {
  section: WorkspacePage;
  projectKey: string | undefined;
}) {
  const m = useMessages();
  const gt = useGT();
  const labels = workspaceLabels(m);
  const navigate = useNavigate();
  const entries = useAtomValue(desk.projects);
  const active = entries.find((p) => p.key === projectKey);
  const stopError = useAtomValue(desk.stopError);
  const overview = section === "global";
  const back = section === "history" || Boolean(active);
  const title = active?.project.title ?? labels[section];
  return (
    <SidebarInset
      {...workspaceAreaProps("home", 1, title)}
      className="h-dvh min-h-0 overflow-hidden"
    >
      <WorkspacePageHeader electron={isElectron} className="border-b">
        {back ? (
          <Button
            size="icon-xs"
            variant="ghost-muted"
            aria-label={gt`Back`}
            onClick={() => void navigate({ to: "/", search: { section: "projects" } })}
          >
            <ChevronLeftIcon />
          </Button>
        ) : null}
        <h1 className="flex min-w-0 flex-1 items-center gap-2 truncate text-sm font-semibold">
          {overview ? <OrbitIcon className="size-4 shrink-0 text-primary" /> : null}
          <span className="truncate">{title}</span>
        </h1>
        {section === "projects" ? (
          <Button
            variant="ghost-muted"
            size="sm"
            onClick={() => void navigate({ to: "/", search: { section: "history" } })}
          >
            <Clock3Icon />
            {labels.history}
          </Button>
        ) : null}
        {overview || section === "projects" ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => openCommandPalette({ open: "add-project" })}
          >
            <PlusIcon />
            {gt`Add project`}
          </Button>
        ) : null}
        {section === "history" ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => void navigate({ to: "/settings/archived" })}
          >{gt`Archived threads`}</Button>
        ) : null}
        {section === "monitor" ? (
          <>
            <Button variant="outline" size="sm" onClick={() => void navigate({ to: "/usage" })}>
              <ChartNoAxesColumnIcon />
              {gt`Usage`}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void navigate({ to: "/settings/diagnostics" })}
            >{gt`Diagnostics`}</Button>
          </>
        ) : null}
      </WorkspacePageHeader>
      {stopError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 px-4 py-2 text-sm text-destructive-foreground"
        >
          <span>
            {stopError.title} · {agentResultLabel(stopError, m)}
          </span>
          <Button size="xs" variant="ghost" onClick={desk.dismissStopError}>{gt`Dismiss`}</Button>
        </div>
      ) : null}
      <div className="@container scrollbar-gutter-both min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {section === "history" ? (
          <HistoryPage />
        ) : (
          <div className="mx-auto max-w-6xl px-4 pt-6 pb-20 @xl:px-10 @xl:pt-10">
            {overview || section === "projects" ? (
              <ProjectGrid overview={overview} projectKey={projectKey} />
            ) : null}
            {section === "attention" ? <AttentionPage /> : null}
            {section === "automation" ? <AutomationPage /> : null}
            {section === "monitor" ? (
              <>
                <h2 className="mb-3 text-sm font-semibold">{gt`Running`}</h2>
                <WorkspaceList kind="monitor" />
                <h2 className="mt-8 mb-3 text-sm font-semibold">{processTitle(m)}</h2>
                <ProcessPanel />
                <BatchHistory />
              </>
            ) : null}
          </div>
        )}
      </div>
    </SidebarInset>
  );
}
