import { FeishuPanel, MemoryEditor, RoleEditor } from "./ProjectMemory";
import type { OpenThread as OpenThreadRef } from "./HostPressurePill";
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
import { useState } from "react";
import { useMessages, msg } from "gt-react-native";
import { Pressable, View } from "react-native";
import { AppText as Text, AppTextInput as TextInput } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import { agentWorkspace as desk } from "../../state/agentWorkspace";

import { useNavigation } from "@react-navigation/native";
import { startScheduledTaskEditor } from "../settings/scheduled-task-editor-state";
import { editDraft } from "../settings/scheduledTaskDraft";
import { openSettings } from "../settings/settings-navigation";
import { useSelectWorkspaceTab } from "../layout/workspace/useSelectWorkspaceTab";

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

  const { thread } = node;
  const [expanded, setExpanded] = useState(true);
  return (
    <View className={nested ? "pl-4" : undefined}>
      <View className="flex-row items-center gap-1">
        <Pressable
          accessibilityRole="button"
          className="flex-1 gap-1 py-2"
          onPress={() => onOpen(thread)}
        >
          <Text className="text-base font-medium">{thread.title}</Text>
          <Text className="text-sm text-foreground-muted">
            {agentStatus(taskMemberState(entry, node), m)} · {thread.modelSelection.model}
            {thread.branch ? ` · ${thread.branch}` : ""}
          </Text>
        </Pressable>
        {node.children.length ? (
          <Button
            size="compact"
            tone="text"
            label={`${expanded ? "−" : "+"} ${node.children.length}`}
            onPress={() => setExpanded(!expanded)}
          />
        ) : null}
        {!nested && entry.writable && thread.runtime?.activeRunId ? (
          <Button
            size="compact"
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

function AgentCard({
  entry,
  onOpen,
  onOpenRef,
}: {
  entry: AgentProject;
  onOpen: OpenThread;
  onOpenRef: OpenThreadRef;
}) {
  const m = useMessages();

  const [folded, setFolded] = useState(false);
  const [all, setAll] = useState(false);
  const t = profileLabels(m);
  const [roles, setRoles] = useState(false);
  const [failed, setFailed] = useState(false);
  const sessions = entry.sessions;
  if (entry.project.isScratch && !sessions.length) return null;
  return (
    <View className="gap-2 rounded-2xl bg-subtle p-4">
      {entry.project.isScratch ? (
        <Text className="text-base font-medium">{m(msg("Coordinators"))}</Text>
      ) : (
        <Button
          fullWidth
          tone="secondary"
          label={`${folded ? "▸" : "▾"} ${entry.project.title}`}
          onPress={() => setFolded(!folded)}
        />
      )}
      <Text className="text-sm text-foreground-muted">
        {entry.host} · {agentProjectModel(entry, m)}
      </Text>
      {!folded &&
      entry.writable &&
      entry.defaults &&
      !entry.defaults.worktree &&
      !entry.project.isScratch ? (
        <Button
          size="compact"
          tone="secondary"
          label={"+ " + t.newSession}
          onPress={async () => {
            const ref = await desk.createChat(entry, t.newSession);
            setFailed(!ref);
            if (ref) onOpenRef(ref);
          }}
        />
      ) : null}
      {failed ? <Text>{t.unavailable}</Text> : null}
      {!folded && entry.canManageMemory && !entry.project.isScratch ? (
        <Button
          size="compact"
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
        <Text className="text-sm text-foreground-muted">{t.empty}</Text>
      ) : null}
      {!folded && sessions.length > 4 ? (
        <Button
          size="compact"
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
        size="compact"
        tone="text"
        label={`${open ? "▾" : "▸"} ${host ? (target.projectId === null ? labels.global : labels.project) + " · " + host : labels.project}`}
        onPress={() => setOpen(!open)}
      />
      {open ? <MemoryEditor target={target} /> : null}
    </>
  );
}

function MemoryPreview() {
  const labels = memoryLabels(useMessages());
  const rows = useAtomValue(desk.memoryPreview);
  return (
    <View className="gap-1.5">
      {rows.map((row) => (
        <View key={row.key} className="gap-1.5">
          <Text className="text-sm text-foreground-muted">
            {row.title} · {row.matches.length}
          </Text>
          {row.status !== "ready" ? (
            <Text className="text-sm text-foreground-muted">{labels[row.status]}</Text>
          ) : row.matches.length ? (
            row.matches.map(({ item, preference }) => (
              <Text key={String(preference) + item.id} className="text-base text-foreground">
                {preference ? labels.global : labels.project} · v{item.revision} · {item.text}
              </Text>
            ))
          ) : (
            <Text className="text-sm text-foreground-muted">{labels.empty}</Text>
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
    <View className="gap-1.5">
      <View className="flex-row flex-wrap gap-1.5">
        {chosen.map(({ key, entry }) => (
          <Button
            key={key}
            size="compact"
            disabled={busy}
            label={`${entry?.project.title ?? key}${entry && showHost ? " · " + entry.host : ""} ×`}
            tone="secondary"
            onPress={() => desk.toggle(key)}
          />
        ))}
        <Button
          size="compact"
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
        <View className="gap-1.5">
          <TextInput
            className="rounded-xl bg-subtle p-3"
            value={query}
            placeholder={t.search}
            onChangeText={setQuery}
          />
          {matchingProjects(entries, query).map((entry) => {
            const selected = chosen.some((item) => item.key === entry.key);
            return (
              <Button
                key={entry.key}
                size="compact"
                tone={selected ? "primary" : "secondary"}
                disabled={busy || (!entry.writable && !selected)}
                label={`${selected ? "✓ " : ""}${entry.project.title} · ${entry.host} · ${agentProjectModel(entry, m)}`}
                onPress={() => desk.toggle(entry.key)}
              />
            );
          })}
          <Button
            size="compact"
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
    <View className="gap-1.5">
      <Button
        size="compact"
        tone="text"
        label={`${preview ? "▾" : "▸"} ${form.skipMemory ? t.skip : t.memory}${count === null ? "" : " " + count}`}
        onPress={() => setPreview(!preview)}
      />
      {preview ? (
        <View className="gap-1.5">
          <Button
            size="compact"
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

  const hosts = useAtomValue(desk.processes);
  const [sort, setSort] = useState<ProcessSort>("cpu");
  const [all, setAll] = useState(false);
  return (
    <View className="gap-1.5">
      <View className="flex-row flex-wrap gap-1.5">
        {(["cpu", "ram"] as const).map((key) => (
          <Button
            size="compact"
            key={key}
            tone={key === sort ? "primary" : "secondary"}
            label={key.toUpperCase() + (key === sort ? " ↓" : "")}
            onPress={() => setSort(key)}
          />
        ))}
      </View>
      {hosts.map(({ host, environmentId, status, rows }) => (
        <View key={environmentId} className="gap-1.5">
          <Text className="text-sm text-foreground-muted">
            {host} · {processTitle(m)} {rows.length || null}
          </Text>
          {rows.length ? (
            sortedProcesses(rows, sort)
              .slice(0, all ? undefined : 5)
              .map((row) => (
                <Text key={row.key} className="text-sm text-foreground-muted">
                  {row.name} · {row.usage}
                </Text>
              ))
          ) : (
            <Text className="text-sm text-foreground-muted">{processMessage(status, m)}</Text>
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

  const t = taskLabels(m);
  const activity = useAtomValue(desk.activity);
  const [filter, setFilter] = useState<ActivityFilter>(monitor ? "running" : "all");
  const [expanded, setExpanded] = useState<string>();
  const [limit, setLimit] = useState(10);
  const rows = activity[filter];
  return (
    <View className="gap-1.5">
      <Text className="text-base font-medium">{t.activity}</Text>
      <View className="flex-row flex-wrap gap-1.5">
        {(["all", "running", "completed"] as const).map((key) => (
          <Button
            key={key}
            size="compact"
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
        <View key={task.id} className="gap-1.5">
          <Pressable
            accessibilityRole="button"
            className="gap-1 py-2"
            onPress={() => setExpanded(expanded === task.id ? undefined : task.id)}
          >
            <Text className="text-base font-medium">{`${expanded === task.id ? "▾" : "▸"} ${task.title}`}</Text>
            <Text className="text-sm text-foreground-muted">
              {agentStatus(task.state, m)} ·{" "}
              {task.members
                .map(({ entry }) => (entry.project.isScratch ? entry.host : entry.project.title))
                .join(" · ")}
            </Text>
          </Pressable>
          {expanded === task.id
            ? task.members.map(({ entry, node }) => (
                <View className="gap-2 rounded-2xl bg-subtle p-3" key={node.key}>
                  <Text className="text-sm text-foreground-muted">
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
        <Text className="text-sm text-foreground-muted">
          {filter === "running"
            ? m(msg("No agents running"))
            : activity.all.length
              ? t.noMatches
              : t.empty}
        </Text>
      ) : null}
      {rows.length > limit ? (
        <Button
          size="compact"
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
  const navigation = useNavigation();
  const { runs, attention, loading, unavailable, enabled } = useAtomValue(
    desk.automation.workflows,
  );
  const [all, setAll] = useState(false);
  const list = inbox ? attention : runs;
  return (
    <>
      {list.length ? (
        <Text className="text-base font-medium">
          {m(msg("Workflows"))} · {list.length}
        </Text>
      ) : null}
      {(inbox || all ? list : list.slice(0, 5)).map((row) => (
        <Pressable
          key={row.key}
          accessibilityRole="button"
          className="gap-1 py-2"
          onPress={() =>
            navigation.navigate("WorkflowRun", {
              environmentId: row.environmentId,
              runId: row.node.run.runId,
              ...(row.question ? { questionName: row.question.name } : {}),
            })
          }
        >
          <Text className="text-base font-medium">{workspaceRunTitle(row)}</Text>
          <Text className="text-sm text-foreground-muted">
            {row.host} · {row.node.run.workflow} · {workspaceRunStatus(row, m)}
          </Text>
        </Pressable>
      ))}
      {!inbox && list.length > 5 ? (
        <Button
          size="compact"
          tone="text"
          label={all ? m(msg("Show less")) : m(msg("Show more"))}
          onPress={() => setAll(!all)}
        />
      ) : null}
      {loading ? <Text className="text-sm text-foreground-muted">{m(msg("Loading…"))}</Text> : null}
      {unavailable.map(({ host, environmentId }) => (
        <Text key={environmentId} className="text-sm text-foreground-muted">
          {host} · {m(msg("Unavailable"))}
        </Text>
      ))}
      {!loading && !unavailable.length && !list.length && (!inbox || !agents) ? (
        <Text className="text-sm text-foreground-muted">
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
  const navigation = useNavigation();
  const { tasks, loading, unavailable } = useAtomValue(desk.automation.schedules);
  const [all, setAll] = useState(false);
  return (
    <>
      <Text className="text-base font-medium">
        {m(msg("Scheduled tasks"))} · {tasks.length}
      </Text>
      {(all ? tasks : tasks.slice(0, 5)).map(({ task, key, host, environmentId }) => (
        <Pressable
          key={key}
          accessibilityRole="button"
          className="gap-1 py-2"
          onPress={() => {
            startScheduledTaskEditor({
              environmentId,
              environmentLabel: host,
              draft: editDraft(task),
            });
            openSettings(navigation, "SettingsScheduledTaskEdit");
          }}
        >
          <Text className="text-base font-medium">{task.title}</Text>
          <Text className="text-sm text-foreground-muted">
            {host} · {workspaceScheduleStatus(task, m)}
          </Text>
        </Pressable>
      ))}
      {tasks.length > 5 ? (
        <Button
          size="compact"
          tone="text"
          label={all ? m(msg("Show less")) : m(msg("Show more"))}
          onPress={() => setAll(!all)}
        />
      ) : null}
      {loading ? <Text className="text-sm text-foreground-muted">{m(msg("Loading…"))}</Text> : null}
      {unavailable.map(({ host, environmentId }) => (
        <Text key={environmentId} className="text-sm text-foreground-muted">
          {host} · {m(msg("Unavailable"))}
        </Text>
      ))}
      {!loading && !unavailable.length && !tasks.length ? (
        <Text className="text-sm text-foreground-muted">{m(msg("No scheduled tasks yet"))}</Text>
      ) : null}
    </>
  );
}

export function AgentWorkspace({
  onOpen,
  onClose,
  onOpenRef,
}: {
  onOpen: OpenThread;
  onClose: () => void;
  onOpenRef: OpenThreadRef;
}) {
  const m = useMessages();

  const [page, setPage] = useState<WorkspacePage>("global");
  const { entries, global, attention } = useAtomValue(desk.groups);
  const attentionCount = useAtomValue(desk.attentionCount);
  const hosts = useAtomValue(desk.monitoredHosts);
  const labels = workspaceLabels(m);
  const stopError = useAtomValue(desk.stopError);
  const overview = page === "global";
  const t = taskLabels(m);
  const { count } = useAtomValue(desk.selection);
  const selectTab = useSelectWorkspaceTab();
  const navigation = useNavigation();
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
    <View className="gap-3 px-4 py-3">
      <View className="flex-row flex-wrap gap-1.5">
        {workspaceSections.map((key) => (
          <Button
            size="compact"
            key={key}
            label={
              key === "attention" && attentionCount
                ? `${labels[key]} (${attentionCount})`
                : labels[key]
            }
            tone={page === key ? "primary" : "secondary"}
            onPress={() => {
              if (key === "settings") {
                selectTab("settings");
                return;
              }
              setPage(key);
            }}
          />
        ))}
      </View>
      {stopError ? (
        <View>
          <Text className="text-sm text-danger-foreground">
            {stopError.title} · {agentResultLabel(stopError, m)}
          </Text>
          <Button size="compact" label={m(msg("Close"))} onPress={desk.dismissStopError} />
        </View>
      ) : null}
      {overview ? (
        <View className="gap-1.5">
          <View className="flex-row items-center justify-between">
            <Text className="text-base font-medium">{t.create}</Text>
            <Button size="compact" tone="text" label={labels.history} onPress={onClose} />
          </View>
          <ProjectPicker />
          <TextInput
            className="min-h-24 rounded-xl bg-subtle p-3"
            multiline
            textAlignVertical="top"
            editable={!busy}
            value={form.prompt}
            placeholder={
              form.mode === "coordinate"
                ? m(msg("Describe a goal for the global agent to plan and delegate…"))
                : m(msg("What should each selected project work on?"))
            }
            onChangeText={(prompt) => desk.update({ prompt })}
          />
          <View className="flex-row flex-wrap gap-1.5">
            {options.map((option) => (
              <Button
                key={option.label}
                size="compact"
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
            <Text className="text-sm text-danger-foreground">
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
                size="compact"
                tone="text"
                label={label}
                onPress={() => onOpenRef(ref)}
              />
            ) : (
              <Text key={key} className="text-sm text-foreground-muted">
                {label}
              </Text>
            );
          })}
        </View>
      ) : null}
      {overview && attentionCount > 0 ? (
        <View className="gap-2 rounded-2xl bg-subtle p-3">
          <Button
            size="compact"
            tone="text"
            label={`${t.needs} ${attentionCount} →`}
            onPress={() => setPage("attention")}
          />
          {attention.slice(0, 2).map(({ entry, node }) => (
            <Pressable
              key={node.key}
              accessibilityRole="button"
              className="gap-1 py-2"
              onPress={() => onOpen(node.thread)}
            >
              <Text className="text-base font-medium">{node.thread.title}</Text>
              <Text className="text-sm text-foreground-muted">
                {entry.project.isScratch ? labels.global : entry.project.title} ·{" "}
                {attentionReason(node, m)}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {page === "projects" ? (
        <View className="flex-row flex-wrap gap-1.5">
          <Button size="compact" label={labels.history} onPress={onClose} />
          <Button
            size="compact"
            label={m(msg("Archived threads"))}
            onPress={() => openSettings(navigation, "SettingsArchive")}
          />
          <Button size="compact" label={m(msg("Issues"))} onPress={() => selectTab("issues")} />
          <Button
            size="compact"
            label={m(msg("Pull requests"))}
            onPress={() => selectTab("pullRequests")}
          />
        </View>
      ) : null}
      {page === "projects"
        ? [...global, ...entries].map((entry) => (
            <AgentCard onOpenRef={onOpenRef} key={entry.key} entry={entry} onOpen={onOpen} />
          ))
        : null}
      {page === "automation" ? (
        <View className="flex-row flex-wrap gap-1.5">
          <Button
            size="compact"
            label={m(msg("Workflows"))}
            onPress={() => selectTab("workflows")}
          />
          <Button
            size="compact"
            label={m(msg("Scheduled tasks"))}
            onPress={() => openSettings(navigation, "SettingsScheduledTasks")}
          />
        </View>
      ) : null}
      {page === "automation" || page === "attention" ? (
        <WorkflowRows inbox={page === "attention"} agents={attention.length} />
      ) : null}
      {page === "automation" ? <ScheduleRows /> : null}
      {page === "monitor" ? (
        <View className="flex-row flex-wrap gap-1.5">
          <Button
            size="compact"
            label={m(msg("Usage"))}
            onPress={() => openSettings(navigation, "SettingsUsage")}
          />
          <Button
            size="compact"
            label={m(msg("Diagnostics"))}
            onPress={() => openSettings(navigation, "SettingsDiagnostics")}
          />
        </View>
      ) : null}
      {page === "attention"
        ? attention.map(({ entry, node }) => (
            <View key={node.key} className="gap-1.5">
              <Text className="text-sm text-foreground-muted">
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
    </View>
  );
}
