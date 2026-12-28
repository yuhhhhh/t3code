import { SuggestedAgent } from "./ProjectAgents";
import { useAtomValue } from "@effect/atom-react";
import { useMessages } from "gt-react";
import { useState } from "react";
import { BookOpenIcon, PencilIcon, Trash2Icon } from "lucide-react";
import {
  taskLabels,
  memoryLabels,
  type MemoryTarget,
} from "@t3tools/client-runtime/state/agent-workspace";
import { Link } from "@tanstack/react-router";
import { buildThreadRouteParams } from "../threadRoutes";
import type { MessageId } from "@t3tools/contracts/baseSchemas";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useThreadShell, useProject } from "../state/entities";
import { agentWorkspace as desk } from "../state/agentWorkspace";
import { Tooltip, TooltipTrigger, TooltipPopup } from "./ui/tooltip";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";
import { Dialog, DialogPopup, DialogTitle, DialogHeader, DialogPanel } from "./ui/dialog";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";

function MemorySource({ threadRef, close }: { threadRef: ScopedThreadRef; close: () => void }) {
  const source = useThreadShell(threadRef);
  if (!source) return null;
  return (
    <Link
      className="max-w-44 truncate underline underline-offset-2"
      to="/$environmentId/$threadId"
      params={buildThreadRouteParams(threadRef)}
      onClick={close}
    >
      {source.title}
    </Link>
  );
}

function MemoryEditor({
  target,
  text,
  close,
}: {
  target: MemoryTarget;
  text?: string | undefined;
  close: () => void;
}) {
  const labels = memoryLabels(useMessages());
  const [editor] = useState(() => desk.memoryEditor(target, text));
  const form = useAtomValue(editor.view);
  const global = target.projectId === null;
  if (!form.available)
    return <p role="status">{form.loading ? labels.loading : labels.unavailable}</p>;
  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <Textarea
          value={form.value.text}
          rows={3}
          disabled={form.busy}
          aria-label={labels.text}
          placeholder={labels.text}
          onChange={(e) => editor.change({ text: e.currentTarget.value })}
        />
        <Input
          size="sm"
          value={form.value.keywords}
          maxLength={120}
          disabled={form.busy}
          aria-label={labels.keywords}
          placeholder={labels.keywords}
          onChange={(e) => editor.change({ keywords: e.currentTarget.value })}
        />
        {global ? (
          <label className="flex items-center gap-2 text-xs">
            <Checkbox
              checked={form.value.allProjects}
              disabled={form.busy}
              onCheckedChange={(allProjects) => editor.change({ allProjects })}
            />
            {labels.share}
          </label>
        ) : null}
        <div className="flex items-center justify-end gap-2">
          <span className="mr-auto text-xs tabular-nums text-muted-foreground">
            {form.value.text.length}/600
          </span>
          {form.item ? (
            <Button size="sm" variant="ghost" disabled={form.busy} onClick={() => editor.reset()}>
              {labels.cancel}
            </Button>
          ) : null}
          <Button
            size="sm"
            disabled={!form.canSave}
            onClick={async () => {
              if ((await editor.save()) && text !== undefined) close();
            }}
          >
            {form.item ? labels.save : labels.add}
          </Button>
        </div>
        {form.error ? (
          <p className="text-xs text-destructive-foreground" role="alert">
            {labels[form.error]}
          </p>
        ) : null}
        <p className="text-xs leading-5 text-muted-foreground">{labels.hint}</p>
      </div>
      {text === undefined ? (
        <div className="space-y-2 border-t pt-3">
          <Input
            type="search"
            size="sm"
            value={form.search}
            aria-label={labels.search}
            placeholder={labels.search}
            onChange={(e) => editor.search(e.currentTarget.value)}
          />
          {!form.rows.length ? (
            <p className="py-5 text-center text-xs text-muted-foreground">{labels.empty}</p>
          ) : null}
          {form.rows.map((row) => (
            <div key={row.id} className="rounded-xl border border-border bg-muted/20 p-3">
              <p dir="auto" className="whitespace-pre-wrap text-sm wrap-anywhere">
                {row.text}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                {row.proposed ? (
                  <span className="text-warning-foreground">{labels.suggestion}</span>
                ) : null}
                {global ? <span>{row.allProjects ? labels.share : labels.local}</span> : null}
                {row.keywords ? (
                  <span className="max-w-full truncate rounded bg-muted px-1.5">
                    {row.keywords}
                  </span>
                ) : null}
                <span>
                  v{row.revision} · {row.updatedAt.slice(0, 10)}
                </span>
                {row.sourceThreadId ? (
                  <MemorySource
                    threadRef={scopeThreadRef(target.environmentId, row.sourceThreadId)}
                    close={close}
                  />
                ) : null}
                {row.lastUsedAt ? (
                  <span>
                    {labels.now} · v{row.lastUsedRevision} · {row.lastUsedAt.slice(0, 10)}
                  </span>
                ) : null}
              </div>
              <div className="mt-2 flex items-center justify-end gap-1">
                {form.deleting?.id === row.id ? (
                  <>
                    <Button size="xs" variant="ghost" onClick={() => editor.confirmDelete(null)}>
                      {labels.cancel}
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost-destructive"
                      disabled={form.busy}
                      onClick={() => void editor.remove(form.deleting!)}
                    >
                      {labels.confirm} · {labels.remove}
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={form.busy || !!form.item}
                      onClick={() => void editor.enable(row)}
                    >
                      {row.proposed ? labels.confirm : row.enabled ? labels.pause : labels.resume}
                    </Button>
                    <Button
                      size="icon-xs"
                      variant="ghost-muted"
                      disabled={form.busy}
                      aria-label={labels.edit}
                      onClick={() => editor.reset(row)}
                    >
                      <PencilIcon />
                    </Button>
                    <Button
                      size="icon-xs"
                      variant="ghost-destructive"
                      disabled={form.busy || !!form.item}
                      aria-label={labels.remove}
                      onClick={() => editor.confirmDelete(row)}
                    >
                      <Trash2Icon />
                    </Button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function MemoryButton({
  target,
  title,
  message,
  showTitle = false,
}: {
  showTitle?: boolean;
  target: MemoryTarget;
  title: string;
  message?: string;
}) {
  const labels = memoryLabels(useMessages());
  const [open, setOpen] = useState(false);
  const [selection, setSelection] = useState<string>();
  const global = target.projectId === null;
  const label = global ? labels.global : message === undefined ? labels.project : labels.add;
  return (
    <>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost-muted"
              type="button"
              size={global || showTitle ? "xs" : "icon-xs"}
              aria-label={`${label} · ${title}`}
              onMouseDown={(event) => {
                if (message !== undefined) event.preventDefault();
              }}
              onClick={() => {
                const selected = window.getSelection()?.toString().trim();
                setSelection(selected && message?.includes(selected) ? selected : message);
                setOpen(true);
              }}
            >
              <BookOpenIcon className="size-3.5" />
              {global || showTitle ? (
                <>
                  {" "}
                  {label} · <bdi className="truncate">{title}</bdi>
                </>
              ) : null}
            </Button>
          }
        />
        <TooltipPopup>{label}</TooltipPopup>
      </Tooltip>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogPopup>
          <DialogHeader>
            <DialogTitle>
              {global ? labels.global : labels.project} · <bdi>{title}</bdi>
            </DialogTitle>
          </DialogHeader>
          <DialogPanel>
            {open ? (
              <MemoryEditor target={target} text={selection} close={() => setOpen(false)} />
            ) : null}
          </DialogPanel>
        </DialogPopup>
      </Dialog>
    </>
  );
}

export function RememberMessage({
  threadRef,
  text,
  messageId,
}: {
  threadRef: ScopedThreadRef;
  text: string;
  messageId: MessageId;
}) {
  const thread = useThreadShell(threadRef);
  const project = useProject(
    thread ? scopeProjectRef(threadRef.environmentId, thread.projectId) : null,
  );
  const hosts = useAtomValue(desk.memoryHosts);
  if (
    !project ||
    project.isScratch ||
    !hosts.some((host) => host.environmentId === threadRef.environmentId)
  )
    return null;
  return (
    <>
      <SuggestedAgent
        target={{ environmentId: threadRef.environmentId, projectId: project.id }}
        text={text}
      />
      <MemoryButton
        key={project.id}
        target={{
          environmentId: threadRef.environmentId,
          projectId: project.id,
          sourceMessageId: messageId,
        }}
        title={project.title}
        message={text}
      />
    </>
  );
}

function MemoryPreview() {
  const labels = memoryLabels(useMessages());
  const preview = useAtomValue(desk.memoryPreview);
  return (
    <div className="mt-2 space-y-2 rounded-xl border bg-muted/20 p-3 text-xs">
      {preview.map((row) => (
        <div key={row.key} className="space-y-1">
          <h4 className="font-medium">
            {row.title} · {row.matches.length}
          </h4>
          {row.status !== "ready"
            ? labels[row.status]
            : !row.matches.length
              ? labels.empty
              : row.matches.map(({ item, preference }) => (
                  <p key={`${preference}-${item.id}`} className="wrap-anywhere">
                    <span className="text-muted-foreground">
                      {preference ? labels.global : labels.project} · v{item.revision} ·{" "}
                    </span>
                    {item.text}
                  </p>
                ))}
        </div>
      ))}
    </div>
  );
}

export function MemoryControls() {
  const m = useMessages();
  const labels = memoryLabels(m);
  const t = taskLabels(m);
  const hosts = useAtomValue(desk.memoryHosts);
  const { chosen } = useAtomValue(desk.selection);
  const count = useAtomValue(desk.memoryCount);
  const form = useAtomValue(desk.draft);
  const busy = useAtomValue(desk.busy);
  const [open, setOpen] = useState(false);
  if (!hosts.length) return null;
  return (
    <>
      <Button
        size="task-control"
        variant="ghost-muted"
        aria-description={labels.preview}
        onClick={() => setOpen(true)}
      >
        <BookOpenIcon />
        {form.skipMemory ? t.skip : t.memory}
        {count !== null ? (
          <span className="rounded bg-primary/10 px-1.5 text-xs font-medium text-primary">
            {count}
          </span>
        ) : null}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogPopup>
          <DialogHeader>
            <DialogTitle>{labels.preview}</DialogTitle>
          </DialogHeader>
          <DialogPanel>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={!!form.skipMemory}
                disabled={busy}
                onCheckedChange={(skipMemory) => desk.update({ skipMemory })}
              />
              {labels.skip}
            </label>
            {!form.skipMemory && chosen.length ? <MemoryPreview /> : null}
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-3">
              {hosts.map(({ host, environmentId }) => (
                <MemoryButton
                  key={environmentId}
                  title={host}
                  target={{ environmentId, projectId: null }}
                />
              ))}
              {chosen.map(({ entry }) =>
                entry?.canManageMemory ? (
                  <MemoryButton
                    key={entry.key}
                    showTitle
                    title={entry.project.title}
                    target={{
                      environmentId: entry.project.environmentId,
                      projectId: entry.project.id,
                    }}
                  />
                ) : null,
              )}
            </div>
          </DialogPanel>
        </DialogPopup>
      </Dialog>
    </>
  );
}
