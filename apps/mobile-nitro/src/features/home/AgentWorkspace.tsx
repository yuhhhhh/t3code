import { FeishuPanel, MemoryEditor, RoleEditor } from "./ProjectMemory.tsx";
import { useAtomValue } from "@effect/atom-react";
import {
  attentionReason,
  workspaceLabels,
  profileLabels,
  memoryLabels,
  type MemoryTarget,
  workspaceRunTitle,
  workspaceRunStatus,
  workspaceScheduleStatus,
  workspaceSections,
  agentProjectModel,
  agentResultLabel,
  agentStatus,
  taskLabels,
  taskMemberState,
  matchingProjects,
  sortedProcesses,
  type ProcessSort,
  type ActivityFilter,
  processTitle,
  processMessage,
  type WorkspacePage,
  type SessionNode,
  type AgentProject,
} from "@t3tools/client-runtime/state/agent-workspace";
import { msg } from "gt-i18n";
import { useState } from "react";
import { Text, TextInput, View } from "nitro-ui-renderer";
import { Button } from "../../ui/Button.tsx";
import { Pressable } from "../../ui/Pressable.tsx";
import { useTheme } from "../../ui/theme.ts";
import { ScrollPage } from "../../ui/ScrollPage.tsx";
import { useMessages } from "../../i18n/messages.ts";
import { agentWorkspace as desk } from "../../state/agentWorkspace.ts";

import type { DetailRoutes } from "../../routes.ts";
import { openAppLink, openTabDetail } from "../../navigation/rootNavigation.ts";

type OpenThread = (thread: SessionNode["thread"]) => void;

function SessionRow({
  node,
  entry,
  onOpen,
  nested = false,
}: {
  node: SessionNode;
  entry: AgentProject;
  onOpen: OpenThread;
  nested?: boolean;
}) {
  const m = useMessages();
  const theme = useTheme();
  const { thread } = node;
  const [expanded, setExpanded] = useState(true);
  return (
    <View layout={{ paddingLeft: nested ? 14 : 0 }}>
      <View layout={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Pressable
          layout={{ flex: 1, gap: 3, paddingTop: 8, paddingBottom: 8 }}
          onPress={() => onOpen(thread)}
        >
          <Text fontSize={16} fontWeight="medium" color={theme.foreground}>
            {thread.title}
          </Text>
          <Text fontSize={13} color={theme.muted}>
            {agentStatus(taskMemberState(entry, node), m)} · {thread.modelSelection.model}
            {thread.branch ? ` · ${thread.branch}` : ""}
          </Text>
        </Pressable>
        {node.children.length ? (
          <Button
            compact
            tone="text"
            label={`${expanded ? "−" : "+"} ${node.children.length}`}
            onPress={() => setExpanded(!expanded)}
          />
        ) : null}
        {!nested && entry.writable && thread.runtime?.activeRunId ? (
          <Button
            compact
            tone="danger"
            label={m(msg("Stop"))}
            onPress={() => void desk.stop(thread)}
          />
        ) : null}
      </View>
      {expanded
        ? node.children.map((child) => (
            <SessionRow key={child.key} entry={entry} node={child} onOpen={onOpen} nested />
          ))
        : null}
    </View>
  );
}

function AgentCard({ entry, onOpen }: { entry: AgentProject; onOpen: OpenThread }) {
  const m = useMessages();
  const theme = useTheme();
  const [folded, setFolded] = useState(false);
  const [all, setAll] = useState(false);
  const t = profileLabels(m);
  const [roles, setRoles] = useState(false);
  const [failed, setFailed] = useState(false);
  const sessions = entry.sessions;
  if (entry.project.isScratch && !sessions.length) return null;
  return (
    <View
      layout={{ padding: 14, gap: 8 }}
      style={{ cornerRadius: 16, background: theme.subtleStrong }}
    >
      {entry.project.isScratch ? (
        <Text fontSize={16} fontWeight="medium" color={theme.foreground}>
          {m(msg("Coordinators"))}
        </Text>
      ) : (
        <Button
          fullWidth
          tone="secondary"
          label={`${folded ? "▸" : "▾"} ${entry.project.title}`}
          onPress={() => setFolded(!folded)}
        />
      )}
      <Text fontSize={13} color={theme.muted}>
        {entry.host} · {agentProjectModel(entry, m)}
      </Text>
      {!folded &&
      entry.writable &&
      entry.defaults &&
      !entry.defaults.worktree &&
      !entry.project.isScratch ? (
        <Button
          compact
          tone="secondary"
          label={"+ " + t.newSession}
          onPress={async () => {
            const ref = await desk.createChat(entry, t.newSession);
            setFailed(!ref);
            if (ref) openAppLink({ kind: "thread", ...ref });
          }}
        />
      ) : null}
      {failed ? <Text>{t.unavailable}</Text> : null}
      {!folded && entry.canManageMemory && !entry.project.isScratch ? (
        <Button
          compact
          tone="text"
          label={(roles ? "▾ " : "▸ ") + t.agents}
          onPress={() => setRoles(!roles)}
        />
      ) : null}
      {!folded && roles && entry.canManageMemory && !entry.project.isScratch ? (
        <RoleEditor
          target={{ environmentId: entry.project.environmentId, projectId: entry.project.id }}
        />
      ) : null}
      {!folded && entry.canManageMemory && !entry.project.isScratch ? (
        <>
          <MemoryPanel
            target={{ environmentId: entry.project.environmentId, projectId: entry.project.id }}
          />
          {entry.writable ? (
            <FeishuPanel
              target={{ environmentId: entry.project.environmentId, projectId: entry.project.id }}
            />
          ) : null}
        </>
      ) : null}
      {!folded &&
        (all ? sessions : sessions.slice(0, 4)).map((node) => (
          <SessionRow key={node.key} entry={entry} node={node} onOpen={onOpen} />
        ))}
      {!folded && !entry.sessions.length ? (
        <Text fontSize={13} color={theme.muted}>
          {t.empty}
        </Text>
      ) : null}
      {!folded && sessions.length > 4 ? (
        <Button
          compact
          tone="text"
          label={all ? m(msg("Show less")) : m(msg("Show more"))}
          onPress={() => setAll(!all)}
        />
      ) : null}
    </View>
  );
}

function MemoryPanel({ target, host }: { target: MemoryTarget; host?: string }) {
  const [open, setOpen] = useState(false);
  const labels = memoryLabels(useMessages());
  return (
    <>
      <Button
        compact
        tone="text"
        label={`${open ? "▾" : "▸"} ${host ? (target.projectId === null ? labels.global : labels.project) + " · " + host : labels.project}`}
        onPress={() => setOpen(!open)}
      />
      {open ? <MemoryEditor target={target} /> : null}
    </>
  );
}

function MemoryPreview() {
  const theme = useTheme();
  const labels = memoryLabels(useMessages());
  const rows = useAtomValue(desk.memoryPreview);
  return (
    <View layout={{ gap: 6 }}>
      {rows.map((row) => (
        <View key={row.key} layout={{ gap: 6 }}>
          <Text fontSize={13} color={theme.muted}>
            {row.title} · {String(row.matches.length)}
          </Text>
          {row.status !== "ready" ? (
            <Text fontSize={13} color={theme.muted}>
              {labels[row.status]}
            </Text>
          ) : row.matches.length ? (
            row.matches.map(({ item, preference }) => (
              <Text key={String(preference) + item.id} fontSize={15} color={theme.foreground}>
                {preference ? labels.global : labels.project} · v{String(item.revision)} ·{" "}
                {item.text}
              </Text>
            ))
          ) : (
            <Text fontSize={13} color={theme.muted}>
              {labels.empty}
            </Text>
          )}
        </View>
      ))}
    </View>
  );
}

function ProjectPicker() {
  const m = useMessages();
  const t = taskLabels(m);
  const { entries } = useAtomValue(desk.groups);
  const busy = useAtomValue(desk.busy);
  const { chosen, showHost } = useAtomValue(desk.selection);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  return (
    <View layout={{ gap: 6 }}>
      <View layout={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {chosen.map(({ key, entry }) => (
          <Button
            key={key}
            compact
            disabled={busy}
            label={`${entry?.project.title ?? key}${entry && showHost ? " · " + entry.host : ""} ×`}
            tone="secondary"
            onPress={() => desk.toggle(key)}
          />
        ))}
        <Button
          compact
          tone="text"
          disabled={busy}
          label={open ? m(msg("Done")) : "+ " + t.projects}
          onPress={() => {
            setQuery("");
            setOpen(!open);
          }}
        />
      </View>
      {open ? (
        <View layout={{ gap: 6 }}>
          <TextInput
            placeholder={t.search}
            onTextChanged={(change) => setQuery(change.text)}
            layout={{ minHeight: 38 }}
          />
          {matchingProjects(entries, query).map((entry) => {
            const selected = chosen.some((item) => item.key === entry.key);
            return (
              <Button
                key={entry.key}
                compact
                tone={selected ? "primary" : "secondary"}
                disabled={busy || (!entry.writable && !selected)}
                label={`${selected ? "✓ " : ""}${entry.project.title} · ${entry.host} · ${agentProjectModel(entry, m)}`}
                onPress={() => desk.toggle(entry.key)}
              />
            );
          })}
          <Button
            compact
            tone="text"
            disabled={busy}
            label={chosen.length ? m(msg("Clear selection")) : m(msg("Select all"))}
            onPress={desk.selectAll}
          />
        </View>
      ) : null}
    </View>
  );
}

function MemoryControls() {
  const m = useMessages();
  const labels = memoryLabels(m);
  const t = taskLabels(m);
  const hosts = useAtomValue(desk.memoryHosts);
  const { chosen } = useAtomValue(desk.selection);
  const count = useAtomValue(desk.memoryCount);
  const form = useAtomValue(desk.draft);
  const busy = useAtomValue(desk.busy);
  const [preview, setPreview] = useState(false);
  if (!hosts.length) return null;
  return (
    <View layout={{ gap: 6 }}>
      <Button
        compact
        tone="text"
        label={`${preview ? "▾" : "▸"} ${form.skipMemory ? t.skip : t.memory}${count === null ? "" : " " + count}`}
        onPress={() => setPreview(!preview)}
      />
      {preview ? (
        <View layout={{ gap: 6 }}>
          <Button
            compact
            tone={form.skipMemory ? "primary" : "secondary"}
            label={(form.skipMemory ? "✓ " : "") + labels.skip}
            disabled={busy}
            onPress={() => desk.update({ skipMemory: !form.skipMemory })}
          />
          {!form.skipMemory && chosen.length ? <MemoryPreview /> : null}
          {hosts.map(({ host, environmentId }) => (
            <MemoryPanel
              key={environmentId}
              host={host}
              target={{ environmentId, projectId: null }}
            />
          ))}
          {chosen.map(({ entry }) =>
            entry?.canManageMemory ? (
              <MemoryPanel
                key={entry.key}
                host={entry.project.title}
                target={{ environmentId: entry.project.environmentId, projectId: entry.project.id }}
              />
            ) : null,
          )}
        </View>
      ) : null}
    </View>
  );
}

function ProcessPanel() {
  const m = useMessages();
  const theme = useTheme();
  const hosts = useAtomValue(desk.processes);
  const [sort, setSort] = useState<ProcessSort>("cpu");
  const [all, setAll] = useState(false);
  return (
    <View layout={{ gap: 6 }}>
      <View layout={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {(["cpu", "ram"] as const).map((key) => (
          <Button
            compact
            key={key}
            tone={key === sort ? "primary" : "secondary"}
            label={key.toUpperCase() + (key === sort ? " ↓" : "")}
            onPress={() => setSort(key)}
          />
        ))}
      </View>
      {hosts.map(({ host, environmentId, status, rows }) => (
        <View key={environmentId} layout={{ gap: 6 }}>
          <Text fontSize={13} color={theme.muted}>
            {host} · {processTitle(m)} {rows.length ? String(rows.length) : ""}
          </Text>
          {rows.length ? (
            sortedProcesses(rows, sort)
              .slice(0, all ? undefined : 5)
              .map((row) => (
                <Text key={row.key} fontSize={13} color={theme.muted}>
                  {row.name} · {row.usage}
                </Text>
              ))
          ) : (
            <Text fontSize={13} color={theme.muted}>
              {processMessage(status, m)}
            </Text>
          )}
        </View>
      ))}
      {hosts.some((h) => h.rows.length > 5) ? (
        <Button
          label={all ? m(msg("Show less")) : m(msg("Show more"))}
          tone="text"
          onPress={() => setAll(!all)}
        />
      ) : null}
    </View>
  );
}

function TaskActivity({ onOpen, monitor }: { onOpen: OpenThread; monitor: boolean }) {
  const m = useMessages();
  const theme = useTheme();
  const t = taskLabels(m);
  const activity = useAtomValue(desk.activity);
  const [filter, setFilter] = useState<ActivityFilter>(monitor ? "running" : "all");
  const [expanded, setExpanded] = useState<string>();
  const [limit, setLimit] = useState(10);
  const rows = activity[filter];
  return (
    <View layout={{ gap: 6 }}>
      <Text fontSize={16} fontWeight="medium" color={theme.foreground}>
        {t.activity}
      </Text>
      <View layout={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {(["all", "running", "completed"] as const).map((key) => (
          <Button
            key={key}
            compact
            tone={filter === key ? "primary" : "secondary"}
            label={`${t[key]} ${activity[key].length}`}
            onPress={() => {
              setLimit(10);
              setFilter(key);
            }}
          />
        ))}
      </View>
      {rows.slice(0, limit).map((task) => (
        <View key={task.id} layout={{ gap: 6 }}>
          <Pressable
            layout={{ gap: 4, paddingTop: 8, paddingBottom: 8 }}
            onPress={() => setExpanded(expanded === task.id ? undefined : task.id)}
          >
            <Text
              fontSize={16}
              fontWeight="medium"
              color={theme.foreground}
            >{`${expanded === task.id ? "▾" : "▸"} ${task.title}`}</Text>
            <Text fontSize={13} color={theme.muted}>
              {agentStatus(task.state, m)} ·{" "}
              {task.members
                .map(({ entry }) => (entry.project.isScratch ? entry.host : entry.project.title))
                .join(" · ")}
            </Text>
          </Pressable>
          {expanded === task.id
            ? task.members.map(({ entry, node }) => (
                <View
                  layout={{ gap: 8, padding: 12 }}
                  style={{ background: theme.subtleStrong, cornerRadius: 16 }}
                  key={node.key}
                >
                  <Text fontSize={13} color={theme.muted}>
                    {entry.project.title} · {entry.host}
                  </Text>
                  <SessionRow
                    entry={entry}
                    node={node}
                    onOpen={onOpen}
                    nested={node.thread.lineage.relationshipToParent === "subagent"}
                  />
                </View>
              ))
            : null}
        </View>
      ))}
      {!rows.length ? (
        <Text fontSize={13} color={theme.muted}>
          {filter === "running"
            ? m(msg("No agents running"))
            : activity.all.length
              ? t.noMatches
              : t.empty}
        </Text>
      ) : null}
      {rows.length > limit ? (
        <Button
          compact
          tone="text"
          label={m(msg("Show more"))}
          onPress={() => setLimit(limit + 20)}
        />
      ) : null}
    </View>
  );
}

function WorkflowRows({ inbox, agents }: { inbox: boolean; agents: number }) {
  const m = useMessages();
  const theme = useTheme();
  const { runs, attention, loading, unavailable, enabled } = useAtomValue(
    desk.automation.workflows,
  );
  const [all, setAll] = useState(false);
  const list = inbox ? attention : runs;
  return (
    <>
      {list.length ? (
        <Text fontSize={15} fontWeight="medium" color={theme.foreground}>
          {m(msg("Workflows"))} · {String(list.length)}
        </Text>
      ) : null}
      {(inbox || all ? list : list.slice(0, 5)).map((row) => (
        <Pressable
          key={row.key}
          layout={{ gap: 4, paddingTop: 8, paddingBottom: 8 }}
          onPress={() =>
            openTabDetail("Chats", "WorkflowRun", {
              environmentId: row.environmentId,
              runId: row.node.run.runId,
              title: row.node.run.title,
              ...(row.question ? { questionName: row.question.name } : {}),
            } satisfies DetailRoutes["WorkflowRun"])
          }
        >
          <Text fontSize={15} fontWeight="medium" color={theme.foreground}>
            {workspaceRunTitle(row)}
          </Text>
          <Text fontSize={13} color={theme.muted}>
            {row.host} · {row.node.run.workflow} · {workspaceRunStatus(row, m)}
          </Text>
        </Pressable>
      ))}
      {!inbox && list.length > 5 ? (
        <Button
          compact
          tone="text"
          label={all ? m(msg("Show less")) : m(msg("Show more"))}
          onPress={() => setAll(!all)}
        />
      ) : null}
      {loading ? (
        <Text fontSize={13} color={theme.muted}>
          {m(msg("Loading…"))}
        </Text>
      ) : null}
      {unavailable.map(({ host, environmentId }) => (
        <Text key={environmentId} fontSize={13} color={theme.muted}>
          {host} · {m(msg("Unavailable"))}
        </Text>
      ))}
      {!loading && !unavailable.length && !list.length && (!inbox || !agents) ? (
        <Text fontSize={13} color={theme.muted}>
          {inbox
            ? m(msg("Nothing needs your attention"))
            : enabled
              ? m(msg("No workflow runs yet"))
              : m(msg("Workflows are off"))}
        </Text>
      ) : null}
    </>
  );
}

function ScheduleRows() {
  const m = useMessages();
  const theme = useTheme();
  const { tasks, loading, unavailable } = useAtomValue(desk.automation.schedules);
  const [all, setAll] = useState(false);
  return (
    <>
      <Text fontSize={15} fontWeight="medium" color={theme.foreground}>
        {m(msg("Scheduled tasks"))} · {String(tasks.length)}
      </Text>
      {(all ? tasks : tasks.slice(0, 5)).map(({ task, key, host, environmentId }) => (
        <Pressable
          key={key}
          layout={{ gap: 4, paddingTop: 8, paddingBottom: 8 }}
          onPress={() => {
            openTabDetail("SettingsTab", "ScheduledTask", { environmentId, taskId: task.id });
          }}
        >
          <Text fontSize={15} fontWeight="medium" color={theme.foreground}>
            {task.title}
          </Text>
          <Text fontSize={13} color={theme.muted}>
            {host} · {workspaceScheduleStatus(task, m)}
          </Text>
        </Pressable>
      ))}
      {tasks.length > 5 ? (
        <Button
          compact
          tone="text"
          label={all ? m(msg("Show less")) : m(msg("Show more"))}
          onPress={() => setAll(!all)}
        />
      ) : null}
      {loading ? (
        <Text fontSize={13} color={theme.muted}>
          {m(msg("Loading…"))}
        </Text>
      ) : null}
      {unavailable.map(({ host, environmentId }) => (
        <Text key={environmentId} fontSize={13} color={theme.muted}>
          {host} · {m(msg("Unavailable"))}
        </Text>
      ))}
      {!loading && !unavailable.length && !tasks.length ? (
        <Text fontSize={13} color={theme.muted}>
          {m(msg("No scheduled tasks yet"))}
        </Text>
      ) : null}
    </>
  );
}

export function AgentWorkspace({ onOpen, onClose }: { onOpen: OpenThread; onClose: () => void }) {
  const m = useMessages();
  const theme = useTheme();
  const [page, setPage] = useState<WorkspacePage>("global");
  const { entries, global, attention } = useAtomValue(desk.groups);
  const attentionCount = useAtomValue(desk.attentionCount);
  const hosts = useAtomValue(desk.monitoredHosts);
  const labels = workspaceLabels(m);
  const stopError = useAtomValue(desk.stopError);
  const overview = page === "global";
  const t = taskLabels(m);
  const { count } = useAtomValue(desk.selection);

  const form = useAtomValue(desk.draft);
  const busy = useAtomValue(desk.busy);
  const canSend = useAtomValue(desk.canSend);
  const unavailable = useAtomValue(desk.unavailable);
  const results = useAtomValue(desk.results);
  const options = [
    { label: m(msg("Parallel")), mode: "parallel" },
    { label: m(msg("Coordinate")), mode: "coordinate" },
  ] as const;
  return (
    <ScrollPage lazy paddingHorizontal={16} paddingTop={12} paddingBottom={96} gap={12}>
      <View layout={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {workspaceSections.map((key) => (
          <Button
            compact
            key={key}
            label={
              key === "attention" && attentionCount
                ? `${labels[key]} (${attentionCount})`
                : labels[key]
            }
            tone={page === key ? "primary" : "secondary"}
            onPress={() => {
              if (key === "settings") {
                openAppLink({ kind: "settings", screen: { name: "Settings" } });
                return;
              }
              setPage(key);
            }}
          />
        ))}
      </View>
      {stopError ? (
        <View>
          <Text fontSize={14} color={theme.danger}>
            {stopError.title} · {agentResultLabel(stopError, m)}
          </Text>
          <Button compact label={m(msg("Close"))} onPress={desk.dismissStopError} />
        </View>
      ) : null}
      {overview ? (
        <View layout={{ gap: 6 }}>
          <View
            layout={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}
          >
            <Text fontSize={16} fontWeight="medium" color={theme.foreground}>
              {t.create}
            </Text>
            <Button compact tone="text" label={labels.history} onPress={onClose} />
          </View>
          <ProjectPicker />
          <View
            layout={{ padding: 12 }}
            style={{ background: theme.subtleStrong, cornerRadius: 12 }}
          >
            <TextInput
              key={busy ? "busy" : "draft"}
              multiline
              defaultValue={form.prompt}
              placeholder={
                form.mode === "coordinate"
                  ? m(msg("Describe a goal for the global agent to plan and delegate…"))
                  : m(msg("What should each selected project work on?"))
              }
              onTextChanged={(change) => desk.update({ prompt: change.text })}
              layout={{ minHeight: 76, maxHeight: 200 }}
            />
          </View>
          <View layout={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {options.map((option) => (
              <Button
                key={option.label}
                compact
                disabled={busy}
                tone={form.mode === option.mode ? "primary" : "secondary"}
                label={option.label}
                onPress={() => desk.update({ mode: option.mode })}
              />
            ))}
          </View>
          <MemoryControls />
          <Button
            fullWidth
            tone="primary"
            disabled={!canSend}
            label={busy ? m(msg("Starting…")) : `${t.launch(form.mode === "coordinate", count)} ↑`}
            onPress={() => void desk.send()}
          />

          {unavailable ? (
            <Text fontSize={14} color={theme.danger}>
              {m(
                msg(
                  "Some targets are unavailable. Check access and provider settings or clear the selection.",
                ),
              )}
            </Text>
          ) : null}
          {results.map((r) => {
            const ref = r.threadRef;
            const key = JSON.stringify(r.keys);
            const label = `${r.title} · ${agentResultLabel(r, m)}${r.host ? ` · ${r.host}` : ""}`;
            return ref ? (
              <Button
                key={key}
                compact
                tone="text"
                label={label}
                onPress={() =>
                  openAppLink({
                    kind: "thread",
                    environmentId: ref.environmentId,
                    threadId: ref.threadId,
                  })
                }
              />
            ) : (
              <Text key={key} fontSize={13} color={theme.muted}>
                {label}
              </Text>
            );
          })}
        </View>
      ) : null}
      {overview && attentionCount > 0 ? (
        <View
          layout={{ gap: 8, padding: 12 }}
          style={{ background: theme.subtleStrong, cornerRadius: 16 }}
        >
          <Button
            compact
            tone="text"
            label={`${t.needs} ${attentionCount} →`}
            onPress={() => setPage("attention")}
          />
          {attention.slice(0, 2).map(({ entry, node }) => (
            <Pressable
              key={node.key}
              layout={{ gap: 4, paddingTop: 8, paddingBottom: 8 }}
              onPress={() => onOpen(node.thread)}
            >
              <Text fontSize={16} fontWeight="medium" color={theme.foreground}>
                {node.thread.title}
              </Text>
              <Text fontSize={13} color={theme.muted}>
                {entry.project.isScratch ? labels.global : entry.project.title} ·{" "}
                {attentionReason(node, m)}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {page === "projects" ? (
        <View layout={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          <Button compact label={labels.history} onPress={onClose} />
          <Button
            compact
            label={m(msg("Archived threads"))}
            onPress={() => openAppLink({ kind: "settings", screen: { name: "Archive" } })}
          />
          <Button
            compact
            label={m(msg("Issues"))}
            onPress={() => openTabDetail("SettingsTab", "OverflowIssues")}
          />
          <Button
            compact
            label={m(msg("Pull requests"))}
            onPress={() => openTabDetail("SettingsTab", "OverflowPullRequests")}
          />
        </View>
      ) : null}
      {page === "projects"
        ? [...global, ...entries].map((entry) => (
            <AgentCard key={entry.key} entry={entry} onOpen={onOpen} />
          ))
        : null}
      {page === "automation" ? (
        <View layout={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          <Button
            compact
            label={m(msg("Workflows"))}
            onPress={() => openAppLink({ kind: "workflows" })}
          />
          <Button
            compact
            label={m(msg("Scheduled tasks"))}
            onPress={() => openAppLink({ kind: "settings", screen: { name: "ScheduledTasks" } })}
          />
        </View>
      ) : null}
      {page === "automation" || page === "attention" ? (
        <WorkflowRows inbox={page === "attention"} agents={attention.length} />
      ) : null}
      {page === "automation" ? <ScheduleRows /> : null}
      {page === "monitor" ? (
        <View layout={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          <Button compact label={m(msg("Usage"))} onPress={() => openAppLink({ kind: "usage" })} />
          <Button
            compact
            label={m(msg("Diagnostics"))}
            onPress={() => openAppLink({ kind: "settings", screen: { name: "Diagnostics" } })}
          />
        </View>
      ) : null}
      {page === "attention"
        ? attention.map(({ entry, node }) => (
            <View key={node.key} layout={{ gap: 6 }}>
              <Text fontSize={13} color={theme.muted}>
                {entry.project.isScratch ? labels.global : entry.project.title} ·{" "}
                {attentionReason(node, m)}
              </Text>
              <SessionRow
                node={node}
                entry={entry}
                onOpen={onOpen}
                nested={node.thread.lineage.relationshipToParent === "subagent"}
              />
            </View>
          ))
        : null}
      {overview || page === "monitor" ? (
        <TaskActivity key={page} monitor={!overview} onOpen={onOpen} />
      ) : null}
      {page === "monitor" && hosts.size > 0 ? <ProcessPanel /> : null}
    </ScrollPage>
  );
}
