import { useState } from "react";
import { useAtomValue } from "@effect/atom-react";
import { useNavigate } from "@tanstack/react-router";
import { useMessages } from "gt-react";
import {
  AtSignIcon,
  BotIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  MessagesSquareIcon,
  MessageSquarePlusIcon,
  PencilIcon,
  PlusIcon,
  XIcon,
} from "lucide-react";
import {
  MAIN_AGENT_ID,
  addressedAgent,
  type AgentProfile,
  type AgentChangeResult,
} from "@t3tools/contracts/project";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import {
  agentName,
  proposedAgent,
  profileLabels,
  feishuLabels,
  memoryLabels,
  type AgentProject,
  type ProjectAgentTarget,
} from "@t3tools/client-runtime/state/agent-workspace";
import { agentWorkspace as desk } from "../state/agentWorkspace";
import { buildThreadRouteParams } from "../threadRoutes";
import { useNewThreadHandler } from "../hooks/useHandleNewThread";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Dialog, DialogPopup, DialogHeader, DialogTitle, DialogPanel } from "./ui/dialog";
import { toastManager } from "./ui/toast";

export function FeishuButton({ entry: { project } }: { entry: AgentProject }) {
  const t = feishuLabels(useMessages());
  const [editor] = useState(() =>
    desk.feishuEditor({ environmentId: project.environmentId, projectId: project.id }),
  );
  const { busy, status } = useAtomValue(editor.view);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const link = status?.link;
  const pairing = status?.connection === "online" && !link;
  return (
    <>
      <Button
        size="xs"
        variant="ghost-muted"
        aria-label={t.title}
        title={t.title}
        onClick={() => {
          setCode("");
          setOpen(true);
          void editor.send();
        }}
      >
        <MessagesSquareIcon />
        <span className="hidden lg:inline">{t.title}</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogPopup>
          <DialogHeader>
            <DialogTitle>
              {t.title} · <bdi>{project.title}</bdi>
            </DialogTitle>
          </DialogHeader>
          <DialogPanel>
            <div className="flex flex-col gap-4 text-sm">
              <div className="flex items-center gap-2">
                <span
                  className={
                    status?.connection === "online"
                      ? "size-2 shrink-0 rounded-full bg-success"
                      : "size-2 shrink-0 rounded-full bg-muted-foreground"
                  }
                />
                <span className="flex-1">{status ? t[status.connection] : t.connecting}</span>
                <Button
                  variant="ghost-muted"
                  size="xs"
                  disabled={busy}
                  onClick={() => void editor.send()}
                >
                  {t.refresh}
                </Button>
              </div>
              {link ? (
                <>
                  <div className="rounded-lg border bg-muted/20 p-3 text-xs">
                    {[
                      [t.group, link.chatId],
                      [t.sender, link.senderId],
                    ].map(([label, id]) => (
                      <div key={label} className="flex flex-wrap justify-between gap-2 py-1">
                        <span className="text-muted-foreground">{label}</span>
                        <code className="break-all">{id}</code>
                      </div>
                    ))}
                  </div>
                  <p className="text-muted-foreground">{t.linked}</p>
                  <Button
                    variant="outline"
                    className="self-end"
                    disabled={busy}
                    onClick={() => {
                      setCode("");
                      void editor.send({ type: "unbind", linkId: link.linkId });
                    }}
                  >
                    {t.unbind}
                  </Button>
                </>
              ) : null}
              {pairing ? (
                <>
                  <p className="text-muted-foreground">{t.setup}</p>
                  <form
                    className="flex gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (code.trim()) void editor.send({ type: "bind", code: code.trim() });
                    }}
                  >
                    <Input
                      placeholder={t.code}
                      aria-label={t.code}
                      value={code}
                      autoComplete="off"
                      spellCheck={false}
                      maxLength={32}
                      onChange={(event) => setCode(event.target.value)}
                    />
                    <Button type="submit" disabled={busy || !code.trim()}>
                      {t.bind}
                    </Button>
                  </form>
                </>
              ) : null}
              {status?.error ? (
                <p role="alert" className="text-destructive-foreground">
                  {t[status.error]}
                </p>
              ) : null}
            </div>
          </DialogPanel>
        </DialogPopup>
      </Dialog>
    </>
  );
}

export function useNewChat(entry: AgentProject, close?: () => void) {
  const navigate = useNavigate();
  const start = useNewThreadHandler();
  const labels = profileLabels(useMessages());
  return async (id = MAIN_AGENT_ID) => {
    const { project } = entry;
    if (entry.defaults && !entry.defaults.worktree) {
      const thread = await desk.createChat(entry, labels.newSession, id);
      if (!thread) {
        toastManager.add({ type: "error", title: labels.unavailable });
        return;
      }
      close?.();
      await navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(thread) });
    } else {
      close?.();
      const draft = await start(scopeProjectRef(project.environmentId, project.id), {
        independent: true,
        environmentSelection: "manual",
      });
      if (draft && id !== MAIN_AGENT_ID) {
        const result = await desk.bindAgent(
          { environmentId: project.environmentId, projectId: project.id, threadId: draft.threadId },
          id,
        );
        if (result !== "saved") toastManager.add({ type: "error", title: labels[result] });
      }
    }
  };
}

function ProfileForm({
  target,
  prior,
  done,
  seed,
}: {
  target: ProjectAgentTarget;
  prior: AgentProfile | null;
  done: () => void;
  seed?: string | undefined;
}) {
  const m = useMessages();
  const t = profileLabels(m);
  const common = memoryLabels(m);
  const suggested = seed && !prior ? proposedAgent(seed) : null;
  const [name, setName] = useState(prior?.name ?? suggested?.name ?? "");
  const [instructions, setInstructions] = useState(
    prior?.instructions ?? suggested?.instructions ?? seed ?? "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (toggle: boolean) => {
    setBusy(true);
    const result = await desk.saveAgent(
      target,
      prior,
      toggle && prior ? prior.name : name,
      toggle && prior ? prior.instructions : instructions,
      toggle ? !prior?.enabled : prior?.enabled,
    );
    setBusy(false);
    if (result === "saved") done();
    else setError(t[result]);
  };
  return (
    <div className="space-y-4">
      <label className="grid gap-1.5 text-sm font-medium">
        {t.name}
        <Input
          value={name}
          maxLength={48}
          disabled={busy}
          onChange={(e) => setName(e.currentTarget.value)}
        />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        {t.instructions}
        <Textarea
          rows={5}
          maxLength={4000}
          value={instructions}
          disabled={busy}
          onChange={(e) => setInstructions(e.currentTarget.value)}
        />
      </label>
      <p className="text-xs text-muted-foreground">{t.inherit}</p>
      {error ? (
        <p role="alert" className="text-sm text-destructive-foreground">
          {error}
        </p>
      ) : null}
      <div className="flex items-center gap-2">
        {prior && prior.id !== MAIN_AGENT_ID ? (
          <Button
            type="button"
            variant="ghost-muted"
            size="sm"
            disabled={busy}
            onClick={() => void save(true)}
          >
            {prior.enabled ? common.pause : common.resume}
          </Button>
        ) : null}
        <span className="flex-1" />
        <Button type="button" variant="ghost-muted" size="sm" onClick={done}>
          {common.cancel}
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={busy || !name.trim() || (!instructions.trim() && prior?.id !== MAIN_AGENT_ID)}
          onClick={() => void save(false)}
        >
          {prior ? common.save : t.add}
        </Button>
      </div>
    </div>
  );
}

export function ProjectRoles({
  entry,
  close,
  compact = false,
}: {
  entry: AgentProject;
  close?: () => void;
  compact?: boolean;
}) {
  const m = useMessages();
  const t = profileLabels(m);
  const [expanded, setExpanded] = useState(!compact || entry.sessions.length === 0);
  const [edit, setEdit] = useState<AgentProfile | null | undefined>();
  const start = useNewChat(entry, close);
  const target = { environmentId: entry.project.environmentId, projectId: entry.project.id };
  return (
    <div className={compact ? "mt-1 ml-4" : "border-t px-3 py-2"}>
      <div className="flex items-center gap-1">
        <button
          type="button"
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? (
            <ChevronDownIcon className="size-3.5" />
          ) : (
            <ChevronRightIcon className="size-3.5" />
          )}
          {t.agents}
        </button>
        <Button
          type="button"
          size="icon-micro"
          variant="ghost-muted"
          aria-label={t.add}
          onClick={() => setEdit(null)}
        >
          <PlusIcon />
        </Button>
      </div>
      {expanded ? (
        <ProfileRows target={target} edit={setEdit} start={entry.writable ? start : undefined} />
      ) : null}
      <Dialog
        open={edit !== undefined}
        onOpenChange={(open) => {
          if (!open) setEdit(undefined);
        }}
      >
        <DialogPopup>
          <DialogHeader>
            <DialogTitle>
              {edit ? t.edit : t.add} · {entry.project.title}
            </DialogTitle>
          </DialogHeader>
          <DialogPanel>
            {edit !== undefined ? (
              <ProfileForm
                target={target}
                prior={edit}
                done={() => {
                  setExpanded(true);
                  setEdit(undefined);
                }}
              />
            ) : null}
          </DialogPanel>
        </DialogPopup>
      </Dialog>
    </div>
  );
}

function ProfileRows({
  target,
  edit,
  start,
}: {
  target: ProjectAgentTarget;
  edit: (p: AgentProfile) => void;
  start: ((id: string) => Promise<void>) | undefined;
}) {
  const m = useMessages();
  const t = profileLabels(m);
  const common = memoryLabels(m);
  const result = useAtomValue(desk.directory(target));
  if (result._tag !== "Success" || !result.value.available)
    return (
      <p className="px-2 py-1 text-xs text-muted-foreground">
        {result._tag === "Initial" ? common.loading : t.unavailable}
      </p>
    );
  return (
    <div className="space-y-0.5">
      {result.value.profiles.map((agent) => (
        <div
          key={agent.id}
          className="group/role flex min-w-0 items-center gap-1 rounded-md px-1 hover:bg-muted/60"
        >
          <button
            type="button"
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-1 text-start text-sm"
            onClick={() => edit(agent)}
          >
            <BotIcon className="size-3.5 shrink-0 text-muted-foreground" />
            <span
              className={agent.enabled ? "truncate" : "truncate text-muted-foreground line-through"}
            >
              {agentName(agent, m)}
            </span>
          </button>
          {start && agent.enabled ? (
            <Button
              type="button"
              size="icon-xs"
              variant="ghost-muted"
              aria-label={t.newSession + " · " + agentName(agent, m)}
              onClick={() => void start(agent.id)}
            >
              <MessageSquarePlusIcon />
            </Button>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export function SuggestedAgent({ target, text }: { target: ProjectAgentTarget; text: string }) {
  const t = profileLabels(useMessages());
  const [open, setOpen] = useState(false);
  const candidate = proposedAgent(text);
  if (!candidate) return null;
  return (
    <>
      <Button type="button" size="xs" variant="ghost-muted" onClick={() => setOpen(true)}>
        <PlusIcon />
        <span className="max-w-40 truncate">
          {t.add} · {candidate.name}
        </span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogPopup>
          <DialogHeader>
            <DialogTitle>{t.add}</DialogTitle>
          </DialogHeader>
          <DialogPanel>
            {open ? (
              <ProfileForm target={target} prior={null} seed={text} done={() => setOpen(false)} />
            ) : null}
          </DialogPanel>
        </DialogPopup>
      </Dialog>
    </>
  );
}

export function ChatAgentPicker({
  target,
  prompt,
  replace,
}: {
  target: ProjectAgentTarget;
  prompt: string;
  replace: (length: number, value: string) => void;
}) {
  const m = useMessages();
  const t = profileLabels(m);
  const result = useAtomValue(desk.directory(target));
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<AgentProfile | null | undefined>();
  const [error, setError] = useState<Exclude<AgentChangeResult, "saved"> | null>(null);
  if (result._tag !== "Success" || !result.value.available) return null;
  const { profiles, defaultId } = result.value;
  const active = profiles.find((p) => p.id === defaultId);
  const once = addressedAgent(profiles, prompt);
  const selected = once === undefined ? active : once;
  const prefixLength =
    once === undefined
      ? 0
      : (prompt.match(/^\s*@\[[^\]\n]+\]\s*/u)?.[0].length ??
        (once ? prompt.length - prompt.trimStart().length + once.name.length + 1 : 0));
  const close = () => {
    setOpen(false);
    setError(null);
    setEdit(undefined);
  };
  return (
    <div className="flex flex-wrap items-center gap-1 px-2 pt-1.5">
      <Button
        type="button"
        size="xs"
        variant={selected?.enabled ? "ghost-muted" : "outline"}
        onClick={() => setOpen(true)}
        aria-label={t.select}
      >
        <BotIcon />
        <span className="max-w-44 truncate">
          {selected?.enabled ? agentName(selected, m) : t.unavailable}
        </span>
        <ChevronDownIcon />
      </Button>
      {once === undefined && prompt.trim() ? (
        <SuggestedAgent target={target} text={prompt} />
      ) : null}
      {once !== undefined ? (
        <Button
          type="button"
          size="xs"
          variant="ghost-muted"
          aria-label={memoryLabels(m).cancel + " · " + t.once}
          onClick={() => replace(prefixLength, "")}
        >
          {t.once}
          <XIcon />
        </Button>
      ) : null}
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!value) close();
        }}
      >
        <DialogPopup>
          <DialogHeader>
            <DialogTitle>{edit === undefined ? t.select : edit ? t.edit : t.add}</DialogTitle>
          </DialogHeader>
          <DialogPanel>
            {edit !== undefined ? (
              <ProfileForm
                prior={edit}
                target={target}
                done={() => setEdit(undefined)}
                seed={prompt.trim().slice(0, 4000)}
              />
            ) : (
              <div className="space-y-2">
                {profiles.map((profile) => (
                  <div
                    key={profile.id}
                    className="flex items-center gap-2 rounded-lg border px-2.5 py-2"
                  >
                    <button
                      type="button"
                      disabled={!profile.enabled}
                      onClick={async () => {
                        const status = await desk.bindAgent(target, profile.id);
                        if (status === "saved") close();
                        else setError(status);
                      }}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-start disabled:opacity-50"
                    >
                      {profile.id === defaultId ? (
                        <CheckIcon className="size-4 shrink-0 text-primary" />
                      ) : (
                        <BotIcon className="size-4 shrink-0 text-muted-foreground" />
                      )}
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">
                          {agentName(profile, m)}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {profile.instructions || t.inherit}
                        </span>
                      </span>
                    </button>
                    {profile.enabled ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        onClick={() => {
                          close();
                          replace(prefixLength, "@[" + profile.name + "] ");
                        }}
                      >
                        <AtSignIcon />
                        {t.once}
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="ghost-muted"
                      size="icon-xs"
                      aria-label={t.edit + " · " + agentName(profile, m)}
                      onClick={() => setEdit(profile)}
                    >
                      <PencilIcon />
                    </Button>
                  </div>
                ))}
                <p className="text-xs leading-5 text-muted-foreground">{t.hint}</p>
                {error ? (
                  <p role="alert" className="text-xs text-destructive-foreground">
                    {t[error]}
                  </p>
                ) : null}
                <Button type="button" variant="outline" size="sm" onClick={() => setEdit(null)}>
                  <PlusIcon />
                  {t.add}
                </Button>
              </div>
            )}
          </DialogPanel>
        </DialogPopup>
      </Dialog>
    </div>
  );
}
