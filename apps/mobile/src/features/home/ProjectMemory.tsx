import {
  MAIN_AGENT_ID,
  type AgentProfile,
  type AgentChangeResult,
} from "@t3tools/contracts/project";
import {
  feishuLabels,
  memoryLabels,
  type MemoryTarget,
  type ProjectAgentTarget,
  agentName,
  profileLabels,
} from "@t3tools/client-runtime/state/agent-workspace";
import { useState } from "react";
import { useAtomValue } from "@effect/atom-react";
import { useMessages } from "gt-react-native";
import { View, ScrollView } from "react-native";
import { AppText as Text, AppTextInput as TextInput } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import { Sheet } from "../../components/ui/Sheet";
import { agentWorkspace as desk } from "../../state/agentWorkspace";

export function ProjectMemorySheet({
  target,
  title,
  onClose,
}: {
  target: MemoryTarget | ProjectAgentTarget;
  title: string;
  onClose: () => void;
}) {
  return (
    <Sheet title={title} open onClose={onClose}>
      <ScrollView
        className="flex-1 bg-sheet-solid"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerClassName="gap-5 p-5 pb-16"
        keyboardShouldPersistTaps="handled"
      >
        {"threadId" in target ? <RoleEditor target={target} /> : <MemoryEditor target={target} />}
      </ScrollView>
    </Sheet>
  );
}

export function FeishuPanel({ target }: { target: ProjectAgentTarget }) {
  const t = feishuLabels(useMessages());
  const [editor] = useState(() => desk.feishuEditor(target));
  const { busy, status } = useAtomValue(editor.view);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const link = status?.link;
  return (
    <View className="gap-2">
      <Button
        size="compact"
        tone="secondary"
        label={(open ? "▾ " : "▸ ") + t.title}
        onPress={() => {
          if (!open) {
            setCode("");
            void editor.send();
          }
          setOpen(!open);
        }}
      />
      {open ? (
        <>
          <Text>{status ? t[status.connection] : t.connecting}</Text>
          {link ? (
            <>
              <Text>{t.group + " · " + link.chatId}</Text>
              <Text>{t.sender + " · " + link.senderId}</Text>
              <Text>{t.linked}</Text>
              <Button
                size="compact"
                tone="secondary"
                label={t.unbind}
                disabled={busy}
                onPress={() => {
                  setCode("");
                  void editor.send({ type: "unbind", linkId: link.linkId });
                }}
              />
            </>
          ) : status?.connection === "online" ? (
            <>
              <Text>{t.setup}</Text>
              <TextInput
                placeholder={t.code}
                className="rounded-xl bg-subtle p-3"
                value={code}
                maxLength={32}
                onChangeText={setCode}
                autoCapitalize="none"
              />
              <Button
                size="compact"
                tone="primary"
                disabled={busy || !code.trim()}
                label={t.bind}
                onPress={() => void editor.send({ type: "bind", code: code.trim() })}
              />
            </>
          ) : null}
          {status?.error ? <Text>{t[status.error]}</Text> : null}
          <Button
            size="compact"
            tone="secondary"
            label={t.refresh}
            disabled={busy}
            onPress={() => void editor.send()}
          />
        </>
      ) : null}
    </View>
  );
}

export function RoleEditor({ target }: { target: ProjectAgentTarget }) {
  const m = useMessages();
  const t = profileLabels(m);
  const common = memoryLabels(m);
  const directory = useAtomValue(desk.directory(target));
  const [current, setCurrent] = useState<AgentProfile | null | undefined>();
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const edit = (agent: AgentProfile | null) => {
    setName(agent?.name ?? "");
    setRole(agent?.instructions ?? "");
    setCurrent(agent);
    setError("");
  };
  const act = async (change: Promise<AgentChangeResult>) => {
    setBusy(true);
    const result = await change;
    setBusy(false);
    if (result === "saved") {
      setCurrent(undefined);
      setError("");
    } else setError(t[result]);
  };
  if (directory._tag !== "Success" || !directory.value.available)
    return <Text>{directory._tag === "Initial" ? common.loading : t.unavailable}</Text>;
  const { profiles, defaultId } = directory.value;
  return (
    <View className="gap-2">
      {current !== undefined ? (
        <View className="gap-2">
          <TextInput
            key={"name" + current?.id}
            placeholder={t.name}
            className="rounded-xl bg-subtle p-3"
            value={name}
            onChangeText={setName}
          />
          <TextInput
            key={"role" + current?.id}
            multiline
            placeholder={t.instructions}
            className="rounded-xl bg-subtle p-3"
            value={role}
            onChangeText={setRole}
          />
          <Text>{t.inherit}</Text>
          <Button
            size="compact"
            disabled={busy}
            label={common.save}
            onPress={() => void act(desk.saveAgent(target, current, name, role, current?.enabled))}
          />
          {current && current.id !== MAIN_AGENT_ID ? (
            <Button
              size="compact"
              disabled={busy}
              tone="secondary"
              label={current.enabled ? common.pause : common.resume}
              onPress={() =>
                void act(
                  desk.saveAgent(
                    target,
                    current,
                    current.name,
                    current.instructions,
                    !current.enabled,
                  ),
                )
              }
            />
          ) : null}
          <Button
            size="compact"
            tone="text"
            label={common.cancel}
            onPress={() => {
              setCurrent(undefined);
              setError("");
            }}
          />
        </View>
      ) : (
        <>
          {target.threadId ? <Text>{t.select}</Text> : null}
          {profiles.map((agent) => (
            <View key={agent.id} className="gap-2">
              <Button
                size="compact"
                tone={target.threadId && defaultId === agent.id ? "primary" : "secondary"}
                disabled={busy || Boolean(target.threadId && !agent.enabled)}
                label={
                  (target.threadId && defaultId === agent.id ? "✓ " : "") +
                  agentName(agent, m) +
                  (agent.enabled ? "" : " · " + common.pause)
                }
                onPress={() =>
                  target.threadId ? void act(desk.bindAgent(target, agent.id)) : edit(agent)
                }
              />
              {target.threadId ? (
                <Button
                  size="compact"
                  tone="text"
                  label={common.edit + " · @" + agent.name}
                  onPress={() => edit(agent)}
                />
              ) : null}
            </View>
          ))}
          <Button size="compact" tone="secondary" label={"+ " + t.add} onPress={() => edit(null)} />
          <Text>{t.hint}</Text>
        </>
      )}
      {error ? <Text>{error}</Text> : null}
    </View>
  );
}

export function MemoryEditor({ target }: { target: MemoryTarget }) {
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
