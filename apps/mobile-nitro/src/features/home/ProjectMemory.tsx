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
import { RegistryContext, useAtomValue } from "@effect/atom-react";
import { Text, TextInput, View, ViewController, renderRoot } from "nitro-ui-renderer";
import { T3UIKit } from "app-t3uikit";
import * as Atom from "effect/reactivity/Atom";
import { Button } from "../../ui/Button.tsx";
import { useTheme } from "../../ui/theme.ts";
import { ScrollPage } from "../../ui/ScrollPage.tsx";
import { useMessages } from "../../i18n/messages.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { agentWorkspace as desk } from "../../state/agentWorkspace.ts";

const activeTarget = Atom.make<MemoryTarget | ProjectAgentTarget | null>(null).pipe(Atom.keepAlive);
let sheet: ViewController | undefined;
let native: T3UIKit | undefined;
export function openProjectMemory(target: MemoryTarget | ProjectAgentTarget, title: string) {
  appAtomRegistry.set(activeTarget, target);
  if (!sheet) {
    sheet = new ViewController();
    renderRoot(
      <RegistryContext.Provider value={appAtomRegistry}>
        <MemorySheet />
      </RegistryContext.Provider>,
      sheet,
    );
  }
  native ??= new T3UIKit();
  native.presentSheet(
    sheet,
    title,
    "",
    () => {},
    () => {
      if (appAtomRegistry.get(activeTarget) === target) appAtomRegistry.set(activeTarget, null);
    },
  );
}

function MemorySheet() {
  const target = useAtomValue(activeTarget);
  return target ? (
    <ScrollPage paddingHorizontal={16} paddingTop={12} paddingBottom={96} gap={12}>
      {"threadId" in target ? (
        <RoleEditor key={JSON.stringify(target)} target={target} />
      ) : (
        <MemoryEditor key={JSON.stringify(target)} target={target} />
      )}
    </ScrollPage>
  ) : null;
}

export function FeishuPanel({ target }: { target: ProjectAgentTarget }) {
  const t = feishuLabels(useMessages());
  const [editor] = useState(() => desk.feishuEditor(target));
  const { busy, status } = useAtomValue(editor.view);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const link = status?.link;
  return (
    <View layout={{ gap: 8 }}>
      <Button
        compact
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
                compact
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
                defaultValue={code}
                onTextChanged={({ text }) => setCode(text)}
                layout={{ minHeight: 36 }}
              />
              <Button
                compact
                tone="primary"
                disabled={busy || !code.trim()}
                label={t.bind}
                onPress={() => void editor.send({ type: "bind", code: code.trim() })}
              />
            </>
          ) : null}
          {status?.error ? <Text>{t[status.error]}</Text> : null}
          <Button
            compact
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
    <View layout={{ gap: 8 }}>
      {current !== undefined ? (
        <View layout={{ gap: 8 }}>
          <TextInput
            key={"name" + current?.id}
            placeholder={t.name}
            defaultValue={name}
            onTextChanged={({ text }) => setName(text)}
            layout={{ minHeight: 36 }}
          />
          <TextInput
            key={"role" + current?.id}
            multiline
            placeholder={t.instructions}
            defaultValue={role}
            onTextChanged={({ text }) => setRole(text)}
            layout={{ minHeight: 68 }}
          />
          <Text>{t.inherit}</Text>
          <Button
            compact
            disabled={busy}
            label={common.save}
            onPress={() => void act(desk.saveAgent(target, current, name, role, current?.enabled))}
          />
          {current && current.id !== MAIN_AGENT_ID ? (
            <Button
              compact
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
            compact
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
            <View key={agent.id} layout={{ gap: 8 }}>
              <Button
                compact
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
                  compact
                  tone="text"
                  label={common.edit + " · @" + agent.name}
                  onPress={() => edit(agent)}
                />
              ) : null}
            </View>
          ))}
          <Button compact tone="secondary" label={"+ " + t.add} onPress={() => edit(null)} />
          <Text>{t.hint}</Text>
        </>
      )}
      {error ? <Text>{error}</Text> : null}
    </View>
  );
}

export function MemoryEditor({ target }: { target: MemoryTarget }) {
  const theme = useTheme();
  const labels = memoryLabels(useMessages());
  const [editor] = useState(() => desk.memoryEditor(target));
  const form = useAtomValue(editor.view);
  if (!form.available)
    return (
      <Text fontSize={13} color={theme.muted}>
        {form.loading ? labels.loading : labels.unavailable}
      </Text>
    );
  return (
    <View layout={{ gap: 6 }}>
      <View layout={{ padding: 10 }} style={{ background: theme.subtleStrong, cornerRadius: 10 }}>
        <TextInput
          key={"text" + form.generation}
          multiline
          placeholder={labels.text}
          defaultValue={form.value.text}
          onTextChanged={({ text: value }) => editor.change({ text: value })}
          layout={{ minHeight: 64 }}
        />
      </View>
      <View layout={{ padding: 10 }} style={{ background: theme.subtleStrong, cornerRadius: 10 }}>
        <TextInput
          key={"keywords" + form.generation}
          placeholder={labels.keywords}
          defaultValue={form.value.keywords}
          onTextChanged={({ text: value }) => editor.change({ keywords: value })}
          layout={{ minHeight: 28 }}
        />
      </View>
      <Text fontSize={13} color={theme.muted}>
        {String(form.value.text.length)}/600
      </Text>
      {target.projectId === null ? (
        <Button
          compact
          tone={form.value.allProjects ? "primary" : "secondary"}
          label={(form.value.allProjects ? "✓ " : "") + labels.share}
          disabled={form.busy}
          onPress={() => editor.change({ allProjects: !form.value.allProjects })}
        />
      ) : null}
      <View layout={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        <Button
          compact
          tone="primary"
          label={form.item ? labels.save : labels.add}
          disabled={!form.canSave}
          onPress={() => void editor.save()}
        />
        {form.item ? (
          <Button
            compact
            tone="text"
            label={labels.cancel}
            disabled={form.busy}
            onPress={() => editor.reset()}
          />
        ) : null}
      </View>
      {form.error ? (
        <Text fontSize={13} color={theme.muted}>
          {labels[form.error]}
        </Text>
      ) : null}
      <Text fontSize={13} color={theme.muted}>
        {labels.hint}
      </Text>
      <View layout={{ padding: 10 }} style={{ background: theme.subtleStrong, cornerRadius: 10 }}>
        <TextInput
          key={"search" + form.generation}
          placeholder={labels.search}
          defaultValue={form.search}
          onTextChanged={({ text: value }) => editor.search(value)}
          layout={{ minHeight: 28 }}
        />
      </View>
      {!form.rows.length ? (
        <Text fontSize={13} color={theme.muted}>
          {labels.empty}
        </Text>
      ) : null}
      {form.rows.map((row) => (
        <View key={row.id} layout={{ gap: 6 }}>
          <Text fontSize={15} color={theme.foreground}>
            {row.text}
          </Text>
          <Text fontSize={13} color={theme.muted}>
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
          <View layout={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {form.deleting?.id === row.id ? (
              <>
                <Button compact label={labels.cancel} onPress={() => editor.confirmDelete(null)} />
                <Button
                  compact
                  tone="secondary"
                  disabled={form.busy}
                  label={labels.confirm + " · " + labels.remove}
                  onPress={() => void editor.remove(form.deleting!)}
                />
              </>
            ) : (
              <>
                <Button
                  compact
                  label={row.proposed ? labels.confirm : row.enabled ? labels.pause : labels.resume}
                  disabled={form.busy || !!form.item}
                  onPress={() => void editor.enable(row)}
                />
                <Button
                  compact
                  label={labels.edit}
                  disabled={form.busy}
                  onPress={() => editor.reset(row)}
                />
                <Button
                  compact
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
