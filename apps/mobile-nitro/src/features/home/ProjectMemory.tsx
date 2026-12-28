import { memoryLabels, type MemoryTarget } from "@t3tools/client-runtime/state/agent-workspace";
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

const activeTarget = Atom.make<MemoryTarget | null>(null).pipe(Atom.keepAlive);
let sheet: ViewController | undefined;
let native: T3UIKit | undefined;
export function openProjectMemory(target: MemoryTarget, title: string) {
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
      <MemoryEditor key={JSON.stringify(target)} target={target} />
    </ScrollPage>
  ) : null;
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
