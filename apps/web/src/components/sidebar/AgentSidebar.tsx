import { useAtomValue } from "@effect/atom-react";
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  agentStatus,
  threadTaskState,
  sessionBranchActive,
  matchesSession,
  workspaceLabels,
  workspacePage,
  workspaceSections,
  type AgentProject,
  type SessionNode,
  type WorkspaceSection,
} from "@t3tools/client-runtime/state/agent-workspace";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useGT, useMessages } from "gt-react";
import {
  ActivityIcon,
  MessageSquareIcon,
  ChevronRightIcon,
  FolderClosedIcon,
  FolderOpenIcon,
  FoldersIcon,
  InboxIcon,
  OrbitIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  WorkflowIcon,
  XIcon,
} from "lucide-react";
import { useRef, useState } from "react";
import { openCommandPalette } from "../../commandPaletteBus";
import { isElectron } from "../../env";
import { ProjectRoles, useNewChat } from "../ProjectAgents";
import { useShownThreadRouteTarget } from "../../hooks/useShownThreadRouteTarget";
import { cn } from "../../lib/utils";
import { agentWorkspace as desk } from "../../state/agentWorkspace";
import { hasMcpFailuresAtom } from "../../state/presentation";
import { buildThreadRouteParams } from "../../threadRoutes";
import { Button } from "../ui/button";
import { SidebarContent, SidebarGroup, SidebarMenuButton, useSidebarMobile } from "../ui/sidebar";
import { SidebarChromeFooter, SidebarChromeHeader } from "./SidebarChrome";
import { ThreadRenameInput } from "./SidebarThreadRow";
import { useThreadRename } from "./useThreadRename";
import { isTrailingDoubleClick } from "../Sidebar.logic";
import { useThreadNavigationShortcuts } from "./useThreadNavigationShortcuts";
import { SidebarFolderDrop } from "./SidebarFolderDrop";
import { useActiveRowReveal, type SidebarRouteReveal } from "./routeReveal";

const icons = {
  global: OrbitIcon,
  projects: FoldersIcon,
  attention: InboxIcon,
  automation: WorkflowIcon,
  monitor: ActivityIcon,
  settings: SettingsIcon,
};

type TreeContext = {
  active: string | null;
  query: string;
  close: () => void;
  reveal: ReturnType<typeof useActiveRowReveal>;
  rename: ReturnType<typeof useThreadRename>;
};

function SessionBranch({
  node,
  context,
  connected,
}: {
  node: SessionNode;
  context: TreeContext;
  connected: boolean;
}) {
  const { active, query, reveal, close } = context;
  const navigate = useNavigate();
  const gt = useGT();
  const m = useMessages();
  const [folded, setFolded] = useState(false);
  const selected = active === node.key;
  const state = connected ? threadTaskState(node.thread, node.state) : "offline";
  const expanded = !folded || Boolean(query);
  const thread = node.thread;
  const threadRef = scopeThreadRef(thread.environmentId, thread.id);
  const { rename } = context;
  const startRename = () => rename.startThreadRename(threadRef, thread.title);
  const canExpand = node.children.length > 0;
  return (
    <li>
      <div
        data-sidebar-row={node.key}
        ref={selected ? (el) => reveal(el, node.key) : undefined}
        className={cn(
          "flex min-w-0 items-center gap-1 rounded-lg px-1 text-sidebar-foreground hover:bg-sidebar-row-hover",
          selected && "bg-primary/10 text-primary",
        )}
      >
        {canExpand ? (
          <Button
            variant="ghost-muted"
            size="icon-micro"
            aria-label={gt`Subagents`}
            aria-expanded={expanded}
            onClick={() => setFolded(!folded)}
          >
            <ChevronRightIcon className={cn("size-3.5", expanded && "rotate-90")} />
          </Button>
        ) : (
          <MessageSquareIcon className="mx-1 size-3.5 shrink-0 text-sidebar-muted-foreground" />
        )}
        {rename.renamingThreadKey === node.key ? (
          <ThreadRenameInput
            title={rename.renamingTitle}
            onTitleChange={rename.setRenamingTitle}
            onCommit={() => rename.commitThreadRename(threadRef, rename.renamingTitle)}
            onCancel={rename.cancelThreadRename}
          />
        ) : (
          <button
            type="button"
            data-agent-key={node.key}
            onDoubleClick={startRename}
            onKeyDown={(event) => {
              if (event.key !== "F2") return;
              event.preventDefault();
              startRename();
            }}
            aria-current={selected ? "page" : undefined}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-1.5 pr-1 text-left text-sm"
            onClick={(event) => {
              close();
              if (selected) {
                if (!isTrailingDoubleClick(event.detail)) {
                  rename.reenterThread(event, threadRef, () => thread.title);
                }
                return;
              }
              void navigate({
                to: "/$environmentId/$threadId",
                params: buildThreadRouteParams(threadRef),
              });
            }}
          >
            <span dir="auto" className="flex-1 truncate">
              {thread.title}
            </span>
            <span
              className={cn(
                "size-1.5 shrink-0 rounded-full",
                state === "running"
                  ? "bg-primary"
                  : state === "completed"
                    ? "bg-success"
                    : state === "attention"
                      ? "bg-warning"
                      : state === "failed"
                        ? "bg-destructive"
                        : "bg-muted-foreground/30",
              )}
            />
            <span className="sr-only">{agentStatus(state, m)}</span>
          </button>
        )}
      </div>
      {expanded && canExpand ? (
        <ul className="ml-3 border-l border-sidebar-border pl-1">
          {node.children.map((child) => (
            <SessionBranch key={child.key} node={child} connected={connected} context={context} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function ProjectBranch({
  entry,
  context,
  selected,
  showHost,
}: {
  entry: AgentProject;
  context: TreeContext;
  selected: boolean;
  showHost: boolean;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const start = useNewChat(entry, context.close);
  const [folded, setFolded] = useState(false);
  const [all, setAll] = useState(false);
  const { project, sessions, key } = entry;
  const { query, active, close } = context;
  const matchesProject = project.title.toLowerCase().includes(query);
  const shown = matchesProject ? sessions : sessions.filter((a) => matchesSession(a, query));
  if (!matchesProject && !shown.length) return null;
  const expanded = !folded || !!query;
  const Folder = expanded ? FolderOpenIcon : FolderClosedIcon;
  const visible =
    all || query ? shown : shown.filter((node, i) => i < 5 || sessionBranchActive(node, active));
  return (
    <li className="mb-2">
      <div
        className={cn(
          "group/project flex items-center gap-1 rounded-lg px-1 py-0.5 hover:bg-sidebar-row-hover",
          selected && "bg-primary/10 text-primary",
        )}
      >
        <Button
          variant="ghost-muted"
          size="icon-micro"
          aria-expanded={expanded}
          aria-label={project.title}
          onClick={() => setFolded(!folded)}
        >
          <ChevronRightIcon className={cn("size-3.5", expanded && "rotate-90")} />
        </Button>
        <button
          type="button"
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-1 text-start text-sm font-medium"
          onClick={() => {
            close();
            void navigate({ to: "/", search: { section: "projects", project: key } });
          }}
        >
          <Folder className="size-4 shrink-0 text-sidebar-muted-foreground" />
          <span className="min-w-0 truncate" dir="auto">
            {project.title}
            {showHost ? (
              <span className="block truncate text-xs text-sidebar-muted-foreground">
                {entry.host}
              </span>
            ) : null}
          </span>
        </button>
        {entry.writable ? (
          <Button
            size="icon-xs"
            variant="ghost-muted"
            aria-label={gt`New chat in ${{ project: project.title }}`}
            onClick={() => void start()}
          >
            <PlusIcon />
          </Button>
        ) : null}
      </div>
      {expanded && !query ? (
        <div className="mt-1 ml-6 text-xs font-medium text-muted-foreground">{gt`Chats`}</div>
      ) : null}
      {expanded && shown.length > 0 ? (
        <ul className="ml-3 border-l border-sidebar-border pl-1.5">
          {visible.map((node) => (
            <SessionBranch
              key={node.key}
              node={node}
              connected={entry.connected}
              context={context}
            />
          ))}
          {shown.length > 5 && !query && (all || visible.length < shown.length) ? (
            <li>
              <Button variant="ghost-muted" size="xs" onClick={() => setAll(!all)}>
                {all ? gt`Show less` : gt`Show more`}
              </Button>
            </li>
          ) : null}
        </ul>
      ) : null}
      {expanded && !query && entry.canManageMemory && !project.isScratch ? (
        <ProjectRoles key={entry.key} compact entry={entry} close={close} />
      ) : null}
    </li>
  );
}

function focusSearch(el: HTMLInputElement | null) {
  el?.focus();
}

export function AgentSidebar({ routeReveal }: { routeReveal: SidebarRouteReveal }) {
  const gt = useGT();
  const m = useMessages();
  const labels = workspaceLabels(m);
  const navigate = useNavigate();
  const location = useLocation();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const { entries } = useAtomValue(desk.groups);
  const attentionCount = useAtomValue(desk.attentionCount);
  const mcpFailure = useAtomValue(hasMcpFailuresAtom);
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const { shownTarget } = useShownThreadRouteTarget();
  const active = shownTarget?.kind === "server" ? scopedThreadKey(shownTarget.threadRef) : null;
  const reveal = useActiveRowReveal(routeReveal, active);
  const close = () => {
    if (isMobile) setOpenMobile(false);
  };
  const page = workspacePage(location.search.section);
  const tree = useRef<HTMLUListElement>(null);
  // Read the rendered rows on demand so traversal follows search and collapsed branches.
  const buttons = () =>
    Array.from(tree.current?.querySelectorAll<HTMLButtonElement>("button[data-agent-key]") ?? []);
  useThreadNavigationShortcuts({
    disabled: page === "history",
    panel: shownTarget?.kind === "server" ? shownTarget.threadRef : null,
    current: active,
    rows: () => buttons().map((button) => button.dataset.agentKey!),
    open: (key) =>
      buttons()
        .find((button) => button.dataset.agentKey === key)
        ?.click(),
  });
  const section: WorkspaceSection = location.pathname.startsWith("/settings")
    ? "settings"
    : location.pathname === "/usage"
      ? "monitor"
      : location.pathname === "/workflows"
        ? location.search.view === "queue"
          ? "attention"
          : "automation"
        : location.pathname !== "/" || page === "history"
          ? "projects"
          : page;
  const rename = useThreadRename();
  const context = { active, reveal, close, rename, query: search.trim().toLowerCase() };
  const showHost = new Set(entries.map((e) => e.project.environmentId)).size > 1;
  const item = (key: WorkspaceSection) => {
    const Icon = icons[key];
    return (
      <SidebarMenuButton
        key={key}
        variant="workspace"
        isActive={key === section}
        aria-current={key === section ? "page" : undefined}
        onClick={() => {
          close();
          if (key === "settings") void navigate({ to: "/settings" });
          else void navigate({ to: "/", search: key === "global" ? {} : { section: key } });
        }}
      >
        <Icon />
        <span>{labels[key]}</span>
        {key === "attention" && attentionCount > 0 ? (
          <span className="ml-auto rounded-md bg-warning-surface px-1.5 text-xs font-semibold text-warning-foreground">
            {attentionCount}
          </span>
        ) : null}
        {key === "settings" && mcpFailure ? (
          <span className="ml-auto size-2 rounded-full bg-warning" />
        ) : null}
      </SidebarMenuButton>
    );
  };
  return (
    <SidebarFolderDrop>
      <SidebarChromeHeader isElectron={isElectron} />
      <div className="border-b border-sidebar-border">
        <SidebarGroup>{workspaceSections.slice(0, 3).map(item)}</SidebarGroup>
      </div>
      <SidebarContent
        fixedHeader={
          <SidebarGroup>
            <div className="flex items-center gap-1 px-1">
              {searchOpen ? (
                <input
                  ref={focusSearch}
                  aria-label={gt`Search`}
                  className="min-w-0 flex-1 bg-transparent px-1 text-sm outline-none"
                  placeholder={gt`Search`}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      setSearch("");
                      setSearchOpen(false);
                    }
                  }}
                />
              ) : (
                <span className="flex-1 pl-1 text-xs font-medium text-sidebar-muted-foreground">
                  {gt`Project tree`} · {entries.length}
                </span>
              )}
              <Button
                variant="ghost-muted"
                size="icon-xs"
                aria-label={searchOpen ? gt`Close` : gt`Search`}
                onClick={() => {
                  setSearch("");
                  setSearchOpen(!searchOpen);
                }}
              >
                {searchOpen ? <XIcon /> : <SearchIcon />}
              </Button>
              <Button
                variant="ghost-muted"
                size="icon-xs"
                aria-label={gt`Add project`}
                onClick={() => {
                  close();
                  openCommandPalette({ open: "add-project" });
                }}
              >
                <PlusIcon />
              </Button>
            </div>
          </SidebarGroup>
        }
      >
        <SidebarGroup>
          <ul ref={tree}>
            {context.query &&
            !entries.some(
              (entry) =>
                entry.project.title.toLowerCase().includes(context.query) ||
                entry.sessions.some((node) => matchesSession(node, context.query)),
            ) ? (
              <li className="px-2 py-3 text-xs text-muted-foreground">{gt`No matching projects.`}</li>
            ) : null}
            {entries.map((entry) => (
              <ProjectBranch
                key={entry.key}
                entry={entry}
                context={context}
                selected={location.search.project === entry.key}
                showHost={showHost}
              />
            ))}
          </ul>
        </SidebarGroup>
      </SidebarContent>
      <div className="border-t border-sidebar-border">
        <SidebarGroup>{workspaceSections.slice(3).map(item)}</SidebarGroup>
      </div>
      <SidebarChromeFooter isElectron={isElectron} />
    </SidebarFolderDrop>
  );
}
