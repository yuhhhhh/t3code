import { memoryLabels, type MemoryTarget } from "@t3tools/client-runtime/state/agent-workspace";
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
  target: MemoryTarget;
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
        <MemoryEditor target={target} />
      </ScrollView>
    </Sheet>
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
