import { AgentStatus } from "./AgentStatus";
import { MemoryButton, MemoryControls } from "./AgentMemory";
import { PullRequestGlyph } from "./pullRequest/pullRequestIcons";
import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  workspaceLabels,
  workspaceRunTitle,
  workspaceRunStatus,
  workspaceScheduleStatus,
  taskLabels,
  taskMemberState,
  matchingProjects,
  sortedProcesses,
  type ActivityFilter,
  type ProcessSort,
  type WorkspaceRun,
  type WorkspaceSchedule,
  attentionReason,
  type WorkspacePage,
  processTitle,
  processMessage,
  agentProjectModel,
  agentResultLabel,
  type SessionNode,
  type AgentProject,
} from "@t3tools/client-runtime/state/agent-workspace";
import { Link, useNavigate } from "@tanstack/react-router";
import { T, useGT, useMessages } from "gt-react";
import {
  ActivityIcon,
  ArrowUpIcon,
  MessageSquareIcon,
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
  XIcon,
  FolderIcon,
  ArrowRightIcon,
  CircleHelpIcon,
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
import { FeishuButton, ProjectRoles, useNewChat } from "./ProjectAgents";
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
import { Menu, MenuTrigger, MenuPopup, MenuItem } from "./ui/menu";
import { Dialog, DialogPopup, DialogHeader, DialogPanel, DialogTitle } from "./ui/dialog";
import { Input } from "./ui/input";
import { RelativeTime } from "./RelativeTime";

function SessionRow({
  node,
  owner,
  nested = false,
}: {
  node: SessionNode;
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
            {nested ? (
              <WorkflowIcon className="size-3.5" />
            ) : (
              <MessageSquareIcon className="size-4" />
            )}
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
        <AgentStatus state={taskMemberState(owner, node)} />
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
            <SessionRow key={child.key} node={child} owner={owner} nested />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function ProjectPanel({ entry }: { entry: AgentProject }) {
  const gt = useGT();
  const m = useMessages();
  const start = useNewChat(entry);
  const [all, setAll] = useState(false);
  const { project, key, host, writable } = entry;
  const navigate = useNavigate();
  const sessions = entry.sessions;
  const open = () => void navigate({ to: "/", search: { section: "projects", project: key } });
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border bg-card shadow-xs/5">
      <div className="flex items-center gap-3 border-b bg-muted/30 px-4 py-3">
        <button
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-start disabled:cursor-default"
          type="button"
          onClick={open}
        >
          <FolderGit2Icon className="size-5 shrink-0 text-muted-foreground" />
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
          <>
            {writable ? <FeishuButton entry={entry} /> : null}
            <MemoryButton
              target={{ environmentId: project.environmentId, projectId: project.id }}
              title={project.title}
            />
          </>
        ) : null}
        <Button
          size="icon-xs"
          variant="ghost-muted"
          aria-label={gt`New chat in ${{ project: project.title }}`}
          onClick={() => void start()}
          disabled={!writable}
        >
          <PlusIcon />
        </Button>
      </div>
      <p className="px-4 pt-3 text-xs font-medium text-muted-foreground">
        {gt`Chats`} · {sessions.length}
      </p>
      {sessions.length ? (
        <ul className="space-y-0.5 p-2">
          {(all ? sessions : sessions.slice(0, 4)).map((node) => (
            <SessionRow key={node.key} node={node} owner={entry} />
          ))}
        </ul>
      ) : (
        <div className="flex items-center gap-2 px-5 py-5 text-sm text-muted-foreground">
          <MessageSquareIcon className="size-4" />
          {gt`No chats yet`}
        </div>
      )}
      {sessions.length > 4 ? (
        <div className="px-3 pb-2">
          <Button variant="ghost-muted" size="xs" onClick={() => setAll(!all)}>
            {all ? gt`Show less` : gt`Show all ${{ count: sessions.length }} chats`}
          </Button>
        </div>
      ) : null}
      {entry.canManageMemory && !project.isScratch ? <ProjectRoles entry={entry} /> : null}
    </section>
  );
}

function ProjectPicker() {
  const m = useMessages();
  const gt = useGT();
  const t = taskLabels(m);
  const { entries } = useAtomValue(desk.groups);
  const { chosen, showHost } = useAtomValue(desk.selection);
  const busy = useAtomValue(desk.busy);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rows = matchingProjects(entries, query);
  return (
    <>
      <div className="flex max-h-32 flex-wrap items-center gap-1.5 overflow-auto">
        {chosen.map(({ key, entry }) => {
          const name = entry ? entry.project.title + (showHost ? ` · ${entry.host}` : "") : key;
          return (
            <button
              key={key}
              type="button"
              disabled={busy}
              onClick={() => desk.toggle(key)}
              className={cn(
                "inline-flex h-7 max-w-full cursor-pointer items-center gap-1.5 rounded-md border px-2 text-xs disabled:opacity-50",
                entry?.writable
                  ? "border-primary/15 bg-primary/7 text-primary hover:bg-primary/12"
                  : "border-destructive/20 text-destructive-foreground",
              )}
            >
              <FolderIcon className="size-3.5 shrink-0" />
              <bdi className="truncate">{name}</bdi>
              <XIcon className="size-3 shrink-0" />
            </button>
          );
        })}
        <Button
          size="xs"
          variant="outline"
          disabled={busy}
          aria-label={t.pick}
          onClick={() => {
            setQuery("");
            setOpen(true);
          }}
        >
          <PlusIcon />
          {t.projects}
        </Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogPopup>
          <DialogHeader>
            <DialogTitle>{t.pick}</DialogTitle>
          </DialogHeader>
          <DialogPanel>
            <Input
              value={query}
              onChange={(e) => setQuery(e.currentTarget.value)}
              placeholder={t.search}
              aria-label={t.search}
            />
            <div className="my-3 max-h-[45dvh] overflow-auto">
              {rows.map((entry) => {
                const checked = chosen.some((item) => item.key === entry.key);
                return (
                  <label
                    key={entry.key}
                    className="flex cursor-pointer items-center gap-3 rounded-lg p-2 hover:bg-muted has-disabled:cursor-default has-disabled:opacity-60"
                  >
                    <Checkbox
                      checked={checked}
                      disabled={busy || (!entry.writable && !checked)}
                      aria-label={gt`Select ${{ project: entry.project.title }}`}
                      onCheckedChange={() => desk.toggle(entry.key)}
                    />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <bdi className="truncate text-sm font-medium">{entry.project.title}</bdi>
                      <span className="truncate text-xs text-muted-foreground">
                        {entry.host} · {agentProjectModel(entry, m)}
                      </span>
                    </span>
                  </label>
                );
              })}
              {!rows.length ? (
                <p className="py-5 text-center text-sm text-muted-foreground">{gt`No projects found`}</p>
              ) : null}
            </div>
            <div className="flex items-center justify-between border-t pt-3">
              <Button size="sm" variant="ghost-muted" disabled={busy} onClick={desk.selectAll}>
                {chosen.length ? gt`Clear selection` : gt`Select all`}
              </Button>
              <Button size="sm" onClick={() => setOpen(false)}>
                {gt`Done`} {chosen.length}
              </Button>
            </div>
          </DialogPanel>
        </DialogPopup>
      </Dialog>
    </>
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

  const { count } = useAtomValue(desk.selection);
  const t = taskLabels(m);
  const navigate = useNavigate();
  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold tracking-tight @xl:text-2xl">{t.create}</h2>
        <Button
          variant="ghost-muted"
          size="sm"
          onClick={() => void navigate({ to: "/", search: { section: "history" } })}
        >
          <Clock3Icon />
          {workspaceLabels(m).history}
        </Button>
      </div>
      <div className="rounded-2xl border border-primary/25 bg-card px-3 pt-3 pb-2.5 shadow-xs transition-colors focus-within:border-primary/55 @xl:px-4 @xl:pt-4 @xl:pb-3">
        <ProjectPicker />
        <Textarea
          className="my-2 -mx-2 block [&_textarea]:resize-none"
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
        <div className="flex flex-wrap items-center gap-x-1 gap-y-2 @xl:gap-x-2">
          <Menu>
            <MenuTrigger
              render={
                <Button
                  variant="ghost-muted"
                  size="task-control"
                  disabled={busy}
                  aria-description={gt`Execution mode`}
                />
              }
            >
              {coordinated ? <OrbitIcon /> : <LayersIcon />}
              {t[form.mode]}
              <ChevronDownIcon className="@max-xl:hidden" />
            </MenuTrigger>
            <MenuPopup align="start">
              <MenuItem onClick={() => desk.update({ mode: "parallel" })}>
                <LayersIcon />
                {t.parallel}
              </MenuItem>
              <MenuItem onClick={() => desk.update({ mode: "coordinate" })}>
                <OrbitIcon />
                {t.coordinate}
              </MenuItem>
            </MenuPopup>
          </Menu>
          <span className="mx-1 hidden h-4 w-px bg-border @xl:block" />
          <MemoryControls />
          <div className="ms-auto flex items-center gap-3">
            <kbd className="hidden font-sans text-xs text-muted-foreground @2xl:block">
              {/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl"} ↵
            </kbd>
            <Button size="task-launch" disabled={!canSend} onClick={() => void desk.send()}>
              {busy ? gt`Starting…` : t.launch(coordinated, count)}
              <ArrowUpIcon />
            </Button>
          </div>
        </div>
      </div>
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
  const [sort, setSort] = useState<ProcessSort>("cpu");
  if (!hosts.length)
    return <p className="text-sm text-muted-foreground">{processMessage("Failure", m)}</p>;
  return (
    <div className="space-y-4">
      {hosts.map(({ host, environmentId, status, rows }) => (
        <section key={environmentId} className="min-w-0 overflow-hidden rounded-xl border bg-card">
          <h3 className="flex items-center gap-2 bg-muted/50 px-4 py-3 text-sm font-semibold">
            <ActivityIcon className="size-4 text-primary" />
            <bdi className="truncate">{host}</bdi>
            <span className="rounded-md bg-background px-2 text-xs tabular-nums">
              {rows.length || null}
            </span>
          </h3>
          {rows.length ? (
            <div className="max-h-80 overflow-auto">
              <table className="w-full table-fixed text-end text-xs tabular-nums @xl:text-sm">
                <thead className="sticky top-0 z-10 bg-card text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-start font-medium">{processTitle(m)}</th>
                    <th className="w-16 px-2 font-medium @xl:w-24">PID</th>
                    {(["cpu", "ram"] as const).map((key) => (
                      <th
                        key={key}
                        aria-sort={sort === key ? "descending" : "none"}
                        className="w-20 px-2 text-end font-medium @xl:w-36"
                      >
                        <button
                          type="button"
                          className={cn(
                            "inline-flex cursor-pointer items-center justify-end gap-1 hover:text-primary",
                            key === sort && "text-primary",
                          )}
                          onClick={() => setSort(key)}
                        >
                          {key.toUpperCase()}
                          {sort === key ? <ChevronDownIcon className="size-3" /> : null}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {sortedProcesses(rows, sort).map((row) => (
                    <tr key={row.key} className="hover:bg-muted/40">
                      <td className="truncate px-3 py-2 text-start">
                        <bdi>{row.name}</bdi>
                      </td>
                      <td className="px-2 text-muted-foreground">{row.pid}</td>
                      <td className="px-2">
                        <div className="relative isolate rounded px-1 py-0.5">
                          <span
                            aria-hidden
                            className="absolute inset-y-0 end-0 -z-10 rounded bg-primary/12"
                            style={{ width: `${Math.min(100, row.cpu)}%` }}
                          />
                          {row.cpu.toFixed(1)}%
                        </div>
                      </td>
                      <td className="px-2" dir="ltr">
                        {Math.round(row.ram / 1048576)} MiB
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="p-4 text-sm text-muted-foreground">{processMessage(status, m)}</p>
          )}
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

function PendingAgents({ preview = false }: { preview?: boolean }) {
  const m = useMessages();
  const gt = useGT();
  const labels = taskLabels(m);
  const { attention } = useAtomValue(desk.groups);
  const total = useAtomValue(desk.attentionCount);
  const visible = preview ? attention.slice(0, 2) : attention;
  if ((!preview && !visible.length) || !total) return null;
  return (
    <section className={preview ? "mt-8" : undefined}>
      {preview ? (
        <Link
          to="/"
          search={{ section: "attention" }}
          className="mb-3 inline-flex items-center gap-2 text-base font-semibold hover:text-primary @xl:text-lg"
        >
          {labels.needs}
          <span className="rounded-md bg-warning-surface px-1.5 text-xs leading-5 text-warning-foreground">
            {total}
          </span>
        </Link>
      ) : null}
      <ul className="space-y-2">
        {visible.map(({ entry, node }) => (
          <li key={node.key}>
            <Link
              to="/$environmentId/$threadId"
              params={buildThreadRouteParams(
                scopeThreadRef(node.thread.environmentId, node.thread.id),
              )}
              className="flex items-center gap-3 rounded-xl border border-warning/35 bg-warning/5 p-3 hover:bg-warning/10 @xl:p-4"
            >
              <span className="hidden size-9 shrink-0 items-center justify-center rounded-xl bg-warning-surface text-warning-foreground @xl:flex">
                <CircleHelpIcon className="size-5" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <bdi className="truncate text-sm font-semibold @xl:text-base">
                  {node.thread.title}
                </bdi>
                <span className="truncate text-xs text-warning-foreground">
                  {attentionReason(node, m)} ·{" "}
                  <bdi>{entry.project.isScratch ? gt`Global agent` : entry.project.title}</bdi> ·{" "}
                  <bdi>{entry.host}</bdi> · <RelativeTime timestamp={node.thread.updatedAt} />
                </span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-warning/35 bg-background px-2.5 py-2 text-xs text-warning-foreground">
                {labels.review}
                <ArrowRightIcon className="size-3.5" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {preview && total > visible.length ? (
        <Link
          to="/"
          search={{ section: "attention" }}
          className="mt-2 flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-muted"
        >
          <InboxIcon className="size-4 text-warning-foreground" />
          {labels.needs} · {total - visible.length}
          <ChevronRightIcon className="ms-auto size-4" />
        </Link>
      ) : null}
    </section>
  );
}

function ActivityMember({
  entry,
  node,
  monitor,
  nested = false,
}: {
  entry: AgentProject;
  node: SessionNode;
  monitor: boolean;
  nested?: boolean;
}) {
  const gt = useGT();
  return (
    <li>
      <div className="flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-muted/50">
        <Link
          className="flex min-w-0 flex-1 flex-col gap-1 text-xs hover:text-primary @xl:flex-row @xl:items-center @xl:gap-3 @xl:text-sm"
          to="/$environmentId/$threadId"
          params={buildThreadRouteParams(scopeThreadRef(node.thread.environmentId, node.thread.id))}
        >
          {nested ? null : (
            <bdi className="truncate font-semibold @xl:w-36">
              {entry.project.isScratch ? entry.host : entry.project.title}
            </bdi>
          )}
          <bdi className="min-w-0 flex-1 truncate text-muted-foreground">{node.thread.title}</bdi>
        </Link>
        <AgentStatus state={taskMemberState(entry, node)} />
        {monitor &&
        !nested &&
        entry.writable &&
        node.thread.runtime?.activeRunId &&
        node.thread.lineage.relationshipToParent !== "subagent" ? (
          <Button
            size="xs"
            variant="ghost-destructive"
            onClick={() => void desk.stop(node.thread)}
          >{gt`Stop`}</Button>
        ) : null}
      </div>
      {node.children.length ? (
        <ul className="ms-3 border-s ps-2">
          {node.children.map((child) => (
            <ActivityMember key={child.key} entry={entry} node={child} monitor={monitor} nested />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function TaskActivity({ monitor = false }: { monitor?: boolean }) {
  const gt = useGT();
  const t = taskLabels(useMessages());
  const activity = useAtomValue(desk.activity);
  const [filter, setFilter] = useState<ActivityFilter>(monitor ? "running" : "all");
  const [limit, setLimit] = useState(10);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const rows = activity[filter];
  return (
    <section className={monitor ? undefined : "mt-8"}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold @xl:text-lg">{t.activity}</h2>
        <div
          className="flex items-center rounded-lg bg-muted p-0.5 text-xs text-muted-foreground"
          role="group"
          aria-label={t.activity}
        >
          {(["all", "running", "completed"] as const).map((key) => (
            <button
              type="button"
              key={key}
              aria-pressed={key === filter}
              onClick={() => {
                setFilter(key);
                setLimit(10);
              }}
              className="cursor-pointer rounded-md px-2 py-1.5 tabular-nums hover:text-foreground aria-pressed:bg-background aria-pressed:font-medium aria-pressed:text-foreground aria-pressed:shadow-sm @xl:px-3"
            >
              {t[key]} {activity[key].length}
            </button>
          ))}
        </div>
      </div>
      <ul className="divide-y border-y">
        {rows.slice(0, limit).map((task) => {
          const open = expanded.has(task.id);
          const multiple = task.members.length > 1;
          const Icon = multiple ? LayersIcon : BotIcon;
          const projects = task.members
            .map(({ entry }) => (entry.project.isScratch ? entry.host : entry.project.title))
            .join(" · ");
          return (
            <li key={task.id}>
              <button
                className="flex w-full cursor-pointer items-center gap-2 rounded-lg py-4 text-start hover:bg-muted/40 @xl:gap-3 @xl:px-1"
                type="button"
                aria-expanded={open}
                onClick={() =>
                  setExpanded((prev) => {
                    const next = new Set(prev);
                    if (open) next.delete(task.id);
                    else next.add(task.id);
                    return next;
                  })
                }
              >
                <span
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-xl @xl:size-9",
                    task.state === "completed"
                      ? "bg-success/10 text-success-foreground"
                      : "bg-primary/8 text-primary",
                  )}
                >
                  <Icon className="size-4 @xl:size-4.5" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <bdi className="truncate text-sm font-semibold @xl:text-base">{task.title}</bdi>
                  <span className="truncate text-xs text-muted-foreground">
                    <bdi>{projects}</bdi>
                    {multiple ? ` · ${t.agents(task.members.length)}` : null}
                  </span>
                </span>
                <AgentStatus state={task.state} />
                <span className="hidden w-24 shrink-0 truncate text-end text-xs text-muted-foreground @xl:block">
                  <RelativeTime timestamp={task.updatedAt} />
                </span>
                <ChevronRightIcon
                  className={cn("size-3.5 shrink-0 text-muted-foreground", open && "rotate-90")}
                />
              </button>
              {open ? (
                <ul className="ms-4 mb-3 border-s ps-2 @xl:ps-5">
                  {task.members.map(({ entry, node }) => (
                    <ActivityMember key={node.key} node={node} entry={entry} monitor={monitor} />
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
      {!rows.length ? (
        <div className="py-8 text-center text-sm text-muted-foreground">
          {filter === "running"
            ? gt`No agents running`
            : activity.all.length
              ? t.noMatches
              : t.empty}
        </div>
      ) : null}
      {rows.length > limit ? (
        <Button
          size="sm"
          variant="ghost-muted"
          onClick={() => setLimit(limit + 20)}
        >{gt`Show more`}</Button>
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
      <PendingAgents />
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
  const { entries } = useAtomValue(desk.groups);
  const active = entries.find((p) => p.key === projectKey);
  const shown = active ? [active] : entries;
  const primary = usePrimaryEnvironmentId();
  const scratch = useScratchProject();
  const scratchId = scratch.scratchEnvironmentId(primary);
  return (
    <>
      {overview ? entries.length ? <AgentComposer /> : null : <ProjectTools entry={active} />}
      {shown.length ? (
        overview ? null : (
          <div
            className={cn(
              "grid items-start gap-4",
              shown.length > 1 && "@3xl:grid-cols-2",
              shown.length > 2 && "@5xl:grid-cols-3",
            )}
          >
            {shown.map((entry) => (
              <ProjectPanel key={entry.key} entry={entry} />
            ))}
          </div>
        )
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed py-12 text-sm text-muted-foreground">
          <FolderGit2Icon className="size-7" />
          {gt`Add a project to start your first chat.`}
          {scratchId ? (
            <Button variant="outline" onClick={() => void scratch.startScratchThread(scratchId)}>
              <SquarePenIcon />
              <T>Start without a project</T>
            </Button>
          ) : null}
        </div>
      )}
      {overview ? (
        <>
          <PendingAgents preview />
          <TaskActivity />
        </>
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
  const online = [...new Set(entries.filter((row) => row.connected).map((row) => row.host))];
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
            onClick={() =>
              void navigate({
                to: "/",
                search: { section: section === "history" ? "global" : "projects" },
              })
            }
          >
            <ChevronLeftIcon />
          </Button>
        ) : null}
        <h1 className="flex min-w-0 flex-1 items-center gap-2 truncate text-sm font-semibold">
          {overview ? <OrbitIcon className="size-4 shrink-0 text-primary" /> : null}
          <span className="truncate">{title}</span>
        </h1>
        {overview && online.length ? (
          <span className="flex max-w-1/3 items-center gap-2 text-xs text-muted-foreground">
            <span className="size-2 shrink-0 rounded-full bg-success" />
            <bdi className="truncate">{online.join(" · ")}</bdi>
          </span>
        ) : null}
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
            <span
              className={overview && entries.length ? "max-sm:sr-only" : undefined}
            >{gt`Add project`}</span>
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
          <div
            className={cn(
              "mx-auto px-4 pt-6 pb-20 @xl:px-10 @xl:pt-10",
              overview || section === "monitor" ? "max-w-5xl" : "max-w-6xl",
            )}
          >
            {overview || section === "projects" ? (
              <ProjectGrid overview={overview} projectKey={projectKey} />
            ) : null}
            {section === "attention" ? <AttentionPage /> : null}
            {section === "automation" ? <AutomationPage /> : null}
            {section === "monitor" ? (
              <>
                <TaskActivity monitor />
                <h2 className="mt-8 mb-3 text-lg font-semibold">{processTitle(m)}</h2>
                <ProcessPanel />
              </>
            ) : null}
          </div>
        )}
      </div>
    </SidebarInset>
  );
}
