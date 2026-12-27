import { useAtomValue } from "@effect/atom-react";
import {
  attentionReason,
  workspaceLabels,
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
            {agentStatus(entry.connected ? node.state : "offline", m)} ·{" "}
            {thread.modelSelection.model}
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
  const theme = useTheme();
  const [folded, setFolded] = useState(false);
  const [all, setAll] = useState(false);
  const agents = overview ? entry.agents.filter((node) => agentBranchActive(node)) : entry.agents;
  if (entry.project.isScratch && !agents.length) return null;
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
          tone={selected ? "primary" : "secondary"}
          disabled={overview && (busy || (!entry.writable && !selected))}
          label={`${overview ? (selected ? "✓ " : "") : folded ? "▸ " : "▾ "}${entry.project.title}`}
          onPress={() => (overview ? desk.toggle(entry.key) : setFolded(!folded))}
        />
      )}
      <Text fontSize={13} color={theme.muted}>
        {entry.host} · {agentProjectModel(entry, m)}
      </Text>
      {!folded &&
        (all ? agents : agents.slice(0, 4)).map((node) => (
          <AgentRow key={node.key} entry={entry} node={node} onOpen={onOpen} />
        ))}
      {!folded && !entry.agents.length ? (
        <Text fontSize={13} color={theme.muted}>
          {m(msg("No agents yet"))}
        </Text>
      ) : null}
      {!folded && agents.length > 4 ? (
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

function ProcessPanel() {
  const m = useMessages();
  const theme = useTheme();
  const hosts = useAtomValue(desk.processes);
  const [all, setAll] = useState(false);
  return (
    <View layout={{ gap: 6 }}>
      {hosts.map(({ host, environmentId, status, rows }) => (
        <View key={environmentId} layout={{ gap: 6 }}>
          <Text fontSize={13} color={theme.muted}>
            {host} · {processTitle(m)} {rows.length ? String(rows.length) : ""}
          </Text>
          {rows.length ? (
            (all ? rows : rows.slice(0, 5)).map((row) => (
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

function BatchHistory({ onOpen }: { onOpen: OpenThread }) {
  const m = useMessages();
  const theme = useTheme();
  const batches = useAtomValue(desk.batches);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  if (!batches.length) return null;
  return (
    <>
      <Text fontSize={15} fontWeight="medium" color={theme.foreground}>
        {m(msg("Recent activity"))}
      </Text>
      {(all ? batches : batches.slice(0, 5)).map(({ group, members }) => (
        <View key={group.id}>
          <Button
            fullWidth
            compact
            label={`${expanded === group.id ? "▾" : "▸"} ${group.name} (${members.length})`}
            onPress={() => setExpanded(expanded === group.id ? null : group.id)}
          />
          {expanded === group.id
            ? members.map(({ node, entry }) => (
                <Pressable
                  key={node.key}
                  layout={{ gap: 4, paddingTop: 8, paddingBottom: 8 }}
                  onPress={() => onOpen(node.thread)}
                >
                  <Text fontSize={15} fontWeight="medium" color={theme.foreground}>
                    {entry.project.isScratch ? m(msg("Global agent")) : entry.project.title}
                  </Text>
                  <Text fontSize={13} color={theme.muted}>
                    {entry.host} · {agentStatus(entry.connected ? node.state : "offline", m)}
                  </Text>
                </Pressable>
              ))
            : null}
        </View>
      ))}
      {batches.length > 5 ? (
        <Button
          compact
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
  const { entries, global, attention, running } = useAtomValue(desk.groups);
  const attentionCount = useAtomValue(desk.attentionCount);
  const hosts = useAtomValue(desk.monitoredHosts);
  const labels = workspaceLabels(m);
  const stopError = useAtomValue(desk.stopError);
  const overview = page === "global";
  const tasks = page === "attention" ? attention : running;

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
          <Button
            fullWidth
            tone="primary"
            disabled={!canSend}
            label={busy ? m(msg("Starting…")) : `${m(msg("Run"))} (${form.selected.length})`}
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
      {overview ? (
        <Button
          compact
          tone="text"
          disabled={busy}
          label={form.selected.length ? m(msg("Clear selection")) : m(msg("Select all"))}
          onPress={desk.selectAll}
        />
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
      {page === "monitor" || page === "attention" ? (
        tasks.length ? (
          tasks.map(({ entry, node }) => (
            <View key={node.key} layout={{ gap: 6 }}>
              <Text fontSize={13} color={theme.muted}>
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
          <Text fontSize={13} color={theme.muted}>
            {m(msg("No agents running"))}
          </Text>
        ) : null
      ) : null}
      {page === "monitor" && hosts.size > 0 ? <ProcessPanel /> : null}
      {page === "monitor" ? <BatchHistory onOpen={onOpen} /> : null}
    </ScrollPage>
  );
}
