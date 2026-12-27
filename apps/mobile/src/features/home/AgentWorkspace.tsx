import type { OpenThread as OpenThreadRef } from "./HostPressurePill";
import { useAtomValue } from "@effect/atom-react";
import {
  attentionReason,
  workspaceLabels,
  memoryLabels,
  type MemoryTarget,
  workspaceRunTitle,
  workspaceRunStatus,
  workspaceScheduleStatus,
  workspaceSections,
  agentProjectModel,
  agentResultLabel,
  agentStatus,
  agentBranchActive,
  processTitle,
  processMessage,
  type WorkspacePage,
  type AgentNode,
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

type OpenThread = (thread: AgentNode["thread"]) => void;

function AgentRow({
  node,
  entry,
  onOpen,
  nested = false,
}: {
  node: AgentNode;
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
            {agentStatus(entry.connected ? node.state : "offline", m)} ·{" "}
            {thread.modelSelection.model}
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
            <AgentRow key={child.key} entry={entry} node={child} onOpen={onOpen} nested />
          ))
        : null}
    </View>
  );
}

function AgentCard({
  overview,
  entry,
  selected,
  busy,
  onOpen,
}: {
  overview: boolean;
  entry: AgentProject;
  selected: boolean;
  busy: boolean;
  onOpen: OpenThread;
}) {
  const m = useMessages();

  const [folded, setFolded] = useState(false);
  const [all, setAll] = useState(false);
  const agents = overview ? entry.agents.filter((node) => agentBranchActive(node)) : entry.agents;
  if (entry.project.isScratch && !agents.length) return null;
  return (
    <View className="gap-2 rounded-2xl bg-subtle p-4">
      {entry.project.isScratch ? (
        <Text className="text-base font-medium">{m(msg("Coordinators"))}</Text>
      ) : (
        <Button
          fullWidth
          tone={selected ? "primary" : "secondary"}
          disabled={overview && (busy || (!entry.writable && !selected))}
          label={`${overview ? (selected ? "✓ " : "") : folded ? "▸ " : "▾ "}${entry.project.title}`}
          onPress={() => (overview ? desk.toggle(entry.key) : setFolded(!folded))}
        />
      )}
      <Text className="text-sm text-foreground-muted">
        {entry.host} · {agentProjectModel(entry, m)}
      </Text>
      {!folded && entry.canManageMemory && !entry.project.isScratch ? (
        <MemoryPanel
          target={{ environmentId: entry.project.environmentId, projectId: entry.project.id }}
        />
      ) : null}
      {!folded &&
        (all ? agents : agents.slice(0, 4)).map((node) => (
          <AgentRow key={node.key} entry={entry} node={node} onOpen={onOpen} />
        ))}
      {!folded && !entry.agents.length ? (
        <Text className="text-sm text-foreground-muted">{m(msg("No agents yet"))}</Text>
      ) : null}
      {!folded && agents.length > 4 ? (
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
        label={`${open ? "▾" : "▸"} ${host ? labels.global + " · " + host : labels.project}`}
        onPress={() => setOpen(!open)}
      />
      {open ? <MemoryEditor target={target} /> : null}
    </>
  );
}

function MemoryEditor({ target }: { target: MemoryTarget }) {
  const labels = memoryLabels(useMessages());
  const [editor] = useState(() => desk.memoryEditor(target));
  const form = useAtomValue(editor.view);
  if (!form.available)
    return (
      <Text className="text-sm text-foreground-muted">
        {form.loading ? labels.loading : labels.unavailable}
      </Text>
    );
  return (
    <View className="gap-1.5">
      <TextInput
        key={"text" + form.generation}
        multiline
        placeholder={labels.text}
        className="rounded-xl bg-subtle p-3"
        value={form.value.text}
        onChangeText={(value) => editor.change({ text: value })}
      />
      <TextInput
        key={"keywords" + form.generation}
        placeholder={labels.keywords}
        className="rounded-xl bg-subtle p-3"
        value={form.value.keywords}
        onChangeText={(value) => editor.change({ keywords: value })}
      />
      <Text className="text-sm text-foreground-muted">{form.value.text.length}/600</Text>
      {target.projectId === null ? (
        <Button
          size="compact"
          tone={form.value.allProjects ? "primary" : "secondary"}
          label={(form.value.allProjects ? "✓ " : "") + labels.share}
          disabled={form.busy}
          onPress={() => editor.change({ allProjects: !form.value.allProjects })}
        />
      ) : null}
      <View className="flex-row flex-wrap gap-1.5">
        <Button
          size="compact"
          tone="primary"
          label={form.item ? labels.save : labels.add}
          disabled={!form.canSave}
          onPress={() => void editor.save()}
        />
        {form.item ? (
          <Button
            size="compact"
            tone="text"
            label={labels.cancel}
            disabled={form.busy}
            onPress={() => editor.reset()}
          />
        ) : null}
      </View>
      {form.error ? (
        <Text className="text-sm text-foreground-muted">{labels[form.error]}</Text>
      ) : null}
      <Text className="text-sm text-foreground-muted">{labels.hint}</Text>
      <TextInput
        key={"search" + form.generation}
        placeholder={labels.search}
        className="rounded-xl bg-subtle p-3"
        value={form.search}
        onChangeText={(value) => editor.search(value)}
      />
      {!form.rows.length ? (
        <Text className="text-sm text-foreground-muted">{labels.empty}</Text>
      ) : null}
      {form.rows.map((row) => (
        <View key={row.id} className="gap-1.5">
          <Text className="text-base text-foreground">{row.text}</Text>
          <Text className="text-sm text-foreground-muted">
            {[
              row.proposed ? labels.suggestion : null,
              target.projectId === null ? (row.allProjects ? labels.share : labels.local) : null,
              row.keywords,
              "v" + row.revision,
              row.updatedAt.slice(0, 10),
              row.lastUsedAt
                ? labels.now + " v" + row.lastUsedRevision + " · " + row.lastUsedAt.slice(0, 10)
                : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
          <View className="flex-row flex-wrap gap-1.5">
            {form.deleting?.id === row.id ? (
              <>
                <Button
                  size="compact"
                  label={labels.cancel}
                  onPress={() => editor.confirmDelete(null)}
                />
                <Button
                  size="compact"
                  tone="secondary"
                  disabled={form.busy}
                  label={labels.confirm + " · " + labels.remove}
                  onPress={() => void editor.remove(form.deleting!)}
                />
              </>
            ) : (
              <>
                <Button
                  size="compact"
                  label={row.proposed ? labels.confirm : row.enabled ? labels.pause : labels.resume}
                  disabled={form.busy || !!form.item}
                  onPress={() => void editor.enable(row)}
                />
                <Button
                  size="compact"
                  label={labels.edit}
                  disabled={form.busy}
                  onPress={() => editor.reset(row)}
                />
                <Button
                  size="compact"
                  tone="text"
                  label={labels.remove}
                  disabled={form.busy || !!form.item}
                  onPress={() => editor.confirmDelete(row)}
                />
              </>
            )}
          </View>
        </View>
      ))}
    </View>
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

function MemoryControls() {
  const labels = memoryLabels(useMessages());
  const hosts = useAtomValue(desk.memoryHosts);
  const form = useAtomValue(desk.draft);
  const busy = useAtomValue(desk.busy);
  const [preview, setPreview] = useState(false);
  if (!hosts.length) return null;
  return (
    <View className="gap-1.5">
      {hosts.map(({ host, environmentId }) => (
        <MemoryPanel key={environmentId} host={host} target={{ environmentId, projectId: null }} />
      ))}
      <View className="flex-row flex-wrap gap-1.5">
        {form.selected.length ? (
          <Button
            size="compact"
            tone="text"
            label={labels.preview}
            disabled={form.skipMemory === true}
            onPress={() => setPreview(!preview)}
          />
        ) : null}
        <Button
          size="compact"
          tone={form.skipMemory ? "primary" : "secondary"}
          label={(form.skipMemory ? "✓ " : "") + labels.skip}
          disabled={busy}
          onPress={() => desk.update({ skipMemory: !form.skipMemory })}
        />
      </View>
      {preview && !form.skipMemory && form.selected.length ? <MemoryPreview /> : null}
    </View>
  );
}

function ProcessPanel() {
  const m = useMessages();

  const hosts = useAtomValue(desk.processes);
  const [all, setAll] = useState(false);
  return (
    <View className="gap-1.5">
      {hosts.map(({ host, environmentId, status, rows }) => (
        <View key={environmentId} className="gap-1.5">
          <Text className="text-sm text-foreground-muted">
            {host} · {processTitle(m)} {rows.length || null}
          </Text>
          {rows.length ? (
            (all ? rows : rows.slice(0, 5)).map((row) => (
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

function BatchHistory({ onOpen }: { onOpen: OpenThread }) {
  const m = useMessages();

  const batches = useAtomValue(desk.batches);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  if (!batches.length) return null;
  return (
    <>
      <Text className="text-base font-medium">{m(msg("Recent activity"))}</Text>
      {(all ? batches : batches.slice(0, 5)).map(({ group, members }) => (
        <View key={group.id}>
          <Button
            fullWidth
            size="compact"
            label={`${expanded === group.id ? "▾" : "▸"} ${group.name} (${members.length})`}
            onPress={() => setExpanded(expanded === group.id ? null : group.id)}
          />
          {expanded === group.id
            ? members.map(({ node, entry }) => (
                <Pressable
                  key={node.key}
                  accessibilityRole="button"
                  className="gap-1 py-2"
                  onPress={() => onOpen(node.thread)}
                >
                  <Text className="text-base font-medium">
                    {entry.project.isScratch ? m(msg("Global agent")) : entry.project.title}
                  </Text>
                  <Text className="text-sm text-foreground-muted">
                    {entry.host} · {agentStatus(entry.connected ? node.state : "offline", m)}
                  </Text>
                </Pressable>
              ))
            : null}
        </View>
      ))}
      {batches.length > 5 ? (
        <Button
          size="compact"
          tone="text"
          label={all ? m(msg("Show less")) : m(msg("Show more"))}
          onPress={() => setAll(!all)}
        />
      ) : null}
    </>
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
  const { entries, global, attention, running } = useAtomValue(desk.groups);
  const attentionCount = useAtomValue(desk.attentionCount);
  const hosts = useAtomValue(desk.monitoredHosts);
  const labels = workspaceLabels(m);
  const stopError = useAtomValue(desk.stopError);
  const overview = page === "global";
  const tasks = page === "attention" ? attention : running;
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
          <Button
            fullWidth
            tone="primary"
            disabled={!canSend}
            label={busy ? m(msg("Starting…")) : `${m(msg("Run"))} (${form.selected.length})`}
            onPress={() => void desk.send()}
          />
          <MemoryControls />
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
      {overview ? (
        <Button
          size="compact"
          tone="text"
          disabled={busy}
          label={form.selected.length ? m(msg("Clear selection")) : m(msg("Select all"))}
          onPress={desk.selectAll}
        />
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
      {overview || page === "projects"
        ? [...global, ...entries].map((entry) => (
            <AgentCard
              key={entry.key}
              overview={overview}
              entry={entry}
              selected={overview && form.selected.includes(entry.key)}
              busy={busy}
              onOpen={onOpen}
            />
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
      {page === "monitor" || page === "attention" ? (
        tasks.length ? (
          tasks.map(({ entry, node }) => (
            <View key={node.key} className="gap-1.5">
              <Text className="text-sm text-foreground-muted">
                {entry.project.isScratch ? labels.global : entry.project.title} ·{" "}
                {page === "attention" ? attentionReason(node, m) : entry.host}
              </Text>
              <AgentRow
                node={node}
                entry={entry}
                onOpen={onOpen}
                nested={node.thread.lineage.relationshipToParent === "subagent"}
              />
            </View>
          ))
        ) : page === "monitor" ? (
          <Text className="text-sm text-foreground-muted">{m(msg("No agents running"))}</Text>
        ) : null
      ) : null}
      {page === "monitor" && hosts.size > 0 ? <ProcessPanel /> : null}
      {page === "monitor" ? <BatchHistory onOpen={onOpen} /> : null}
    </View>
  );
}
