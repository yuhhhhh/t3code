import type { LarkChannel, NormalizedMessage } from "@larksuiteoapi/node-sdk";
import {
  CommandId,
  MessageId,
  ThreadId,
  type ProjectId,
  type RunId,
} from "@t3tools/contracts/baseSchemas";
import type { OrchestrationV2ShellThreadStatus } from "@t3tools/contracts/orchestrationV2";
import { resolveReportedProviderEnabled } from "@t3tools/contracts/settings";
import { replaceHiddenModel } from "@t3tools/shared/listedModels";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { resolveNewThreadModelSelection } from "@t3tools/shared/usageLimits";
import * as Clock from "effect/Clock";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schedule from "effect/Schedule";
import * as Schema from "effect/Schema";

import * as ServerConfig from "../config.ts";
import { CanUseProjectAgents } from "../orchestration-v2/CommandPolicy.ts";
import { DispatchModeLimit } from "../orchestration-v2/DispatchModeLimit.ts";
import * as ProjectStore from "../orchestration-v2/ProjectStore.ts";
import * as ProjectionStore from "../orchestration-v2/ProjectionStore.ts";
import * as ThreadLaunch from "../orchestration-v2/ThreadLaunchService.ts";
import * as ThreadManagement from "../orchestration-v2/ThreadManagementService.ts";
import * as ProviderRegistry from "../provider/ProviderRegistry.ts";
import * as ServerSettings from "../serverSettings.ts";
import type { make, Turn } from "./FeishuStore.ts";

type Store = Effect.Success<typeof make>;
type State = OrchestrationV2ShellThreadStatus | "unavailable";
const messages: Record<State, string> = {
  preparing: "正在准备工作区",
  queued: "已排队",
  starting: "正在启动",
  running: "执行中",
  waiting: "需要你在 CodeOne 中处理",
  completed: "本轮已结束，请在 CodeOne 中查看结果",
  cancelled: "已取消",
  failed: "执行失败，请在 CodeOne 中查看原因",
  interrupted: "已中断",
  rolled_back: "已回滚",
  idle: "当前没有运行中的任务",
  unavailable: "任务不可用，请检查 CodeOne 项目、会话和默认模型",
};
const modes = { runtimeMode: "approval-required", interactionMode: "default" } as const;

export const makeDriver = Effect.gen(function* () {
  const threads = yield* ThreadManagement.ThreadManagementService;
  const launches = yield* ThreadLaunch.ThreadLaunchService;
  const projects = yield* ProjectStore.ProjectStoreV2;
  const projection = yield* ProjectionStore.ProjectionStoreV2;
  const providers = yield* ProviderRegistry.ProviderRegistry;
  const serverSettings = yield* ServerSettings.ServerSettingsService;

  const dispatch = Effect.fn("Feishu.dispatch")(
    function* (turn: Turn) {
      const { threadId, projectId, prompt } = turn;
      if (!prompt) return null;
      const messageId = MessageId.make("feishu-" + turn.id);
      const commandId = CommandId.make("feishu-" + turn.id);
      const shell = yield* threads.getThreadShell(threadId);
      if (shell) {
        if (shell.projectId !== projectId || shell.deletedAt !== null || shell.archivedAt !== null)
          return null;
        // Recover a launch or send committed just before a server restart.
        const existing = (yield* projection.getThreadRecords(threadId, ["runs"])).runs.find(
          (run) => run.userMessageId === messageId,
        );
        if (existing) return existing.id;
      }
      const input = {
        projectId,
        threadId,
        commandId,
        createdBy: "user" as const,
        creationSource: "server" as const,
      };
      const message = { messageId, text: prompt, attachments: [] };
      if (!turn.firstTurn) {
        if (!shell) return null;
        const sent = yield* threads.sendToThread({ ...input, ...message, mode: "queue" });
        return sent.run.id;
      }
      if (shell) return null;
      const project = yield* projects.getShell(projectId);
      if (Option.isNone(project) || project.value.archivedAt !== null) return null;
      const settings = resolveProjectSettings(
        yield* serverSettings.getSettings,
        projectId,
        project.value,
      ).settings;
      const models = { settings, providers: yield* providers.getProviders };
      const first = models.providers.find(
        (p) =>
          resolveReportedProviderEnabled(settings, projectId, p) &&
          p.auth.status !== "unauthenticated" &&
          p.availability !== "unavailable" &&
          p.models.length > 0,
      );
      const model = first?.models.find((m) => m.isDefault)?.slug ?? first?.models[0]?.slug;
      const { selection } = resolveNewThreadModelSelection({
        ...models,
        projectId,
        defaultSelection: replaceHiddenModel(
          models,
          projectId,
          settings.defaultModelSelection ??
            (first && model ? { instanceId: first.instanceId, model } : null),
        ),
        fallbackSelection: replaceHiddenModel(models, projectId, settings.fallbackModelSelection),
        now: yield* Clock.currentTimeMillis,
      });
      if (!selection) return null;
      const launched = yield* launches.launch({
        ...input,
        ...modes,
        title: "飞书 · " + prompt.replaceAll(/\s+/gu, " ").slice(0, 60),
        titleRenamed: true,
        modelSelection: selection,
        workspaceStrategy:
          settings.defaultThreadEnvMode === "worktree"
            ? { type: "worktree", baseRef: "HEAD" }
            : { type: "root" },
        initialMessage: message,
      });
      return launched.projection.runs.find((run) => run.userMessageId === messageId)?.id ?? null;
    },
    Effect.provideService(CanUseProjectAgents, true),
    Effect.provideService(DispatchModeLimit, modes),
  );

  const status = Effect.fn("Feishu.status")(function* (
    projectId: ProjectId,
    threadId: ThreadId,
    runId?: RunId,
  ) {
    const shell = yield* threads.getThreadShell(threadId);
    if (
      !shell ||
      shell.deletedAt !== null ||
      shell.projectId !== projectId ||
      shell.archivedAt !== null
    )
      return "unavailable";
    if (
      (!runId || shell.activeRunId === runId) &&
      shell.pendingRuntimeRequest &&
      shell.pendingRuntimeRequest.blocking !== false
    )
      return "waiting";
    if (runId) {
      const records = yield* projection.getThreadRecords(threadId, ["runs"], { runIds: [runId] });
      return records.runs.find((run) => run.id === runId)?.status ?? "unavailable";
    }
    return shell.status;
  });
  return { dispatch, status };
});

type Driver = Effect.Success<typeof makeDriver>;
class FeishuRequestError extends Schema.TaggedError<FeishuRequestError>()(
  "FeishuRequestError",
  {},
) {}
const request = <A>(operation: () => Promise<A>) =>
  Effect.tryPromise({
    try: operation,
    catch: () => new FeishuRequestError(),
  });
type Channel = Pick<LarkChannel, "send" | "updateCard">;
const isHuman = Schema.is(
  Schema.Struct({
    sender: Schema.Struct({
      sender_type: Schema.Literal("user"),
      sender_id: Schema.Struct({ open_id: Schema.NonEmptyString }),
    }),
  }),
);

export const handleMessage = Effect.fn("Feishu.handleMessage")(function* (
  store: Store,
  driver: Driver,
  channel: Channel,
  msg: NormalizedMessage,
) {
  if (
    msg.chatType !== "group" ||
    msg.rawContentType !== "text" ||
    !msg.mentionedBot ||
    msg.mentionAll ||
    !msg.messageId ||
    !msg.chatId ||
    !isHuman(msg.raw) ||
    msg.raw.sender.sender_id.open_id !== msg.senderId ||
    msg.mentions.some((mention) => !mention.isBot)
  )
    return;
  const age = (yield* Clock.currentTimeMillis) - msg.createTime;
  if (!Number.isFinite(age) || age > 300_000 || age < -60_000) return;
  const uuid = (yield* SecureRandom.SecureRandom).uuidV4();
  const reply = yield* store.receive({
    id: yield* uuid,
    newThreadId: ThreadId.make(yield* uuid),
    chatId: msg.chatId,
    senderId: msg.senderId,
    messageId: msg.messageId,
    rootId: msg.rootId || msg.replyToMessageId || msg.messageId,
    created: msg.createTime,
    text: msg.content.trim(),
  });
  if (!reply) return;
  const text =
    "text" in reply ? reply.text : messages[yield* driver.status(reply.projectId, reply.threadId)];
  yield* request(() =>
    channel.send(msg.chatId, { text }, { replyTo: msg.messageId, replyInThread: true }),
  );
});

export const pump = Effect.fn("Feishu.pump")(function* (
  store: Store,
  driver: Driver,
  channel: Channel,
) {
  const processTurn = Effect.fnUntraced(function* (turn: Turn) {
    if (!(yield* store.current(turn))) return;
    let runId = turn.runId;
    if (turn.prompt !== null) {
      runId = yield* driver.dispatch(turn).pipe(Effect.orElseSucceed(() => null));
      yield* store.accepted(turn.id, runId);
    }
    const state = runId
      ? yield* driver.status(turn.projectId, turn.threadId, runId)
      : "unavailable";
    if (!(yield* store.current(turn))) return;
    const final = !["preparing", "queued", "starting", "running", "waiting"].includes(state);
    const card = {
      config: { update_multi: true },
      header: {
        title: { tag: "plain_text", content: "CodeOne · 开发任务" },
        template:
          state === "completed"
            ? "green"
            : state === "waiting"
              ? "orange"
              : final
                ? "grey"
                : "blue",
      },
      elements: [{ tag: "div", text: { tag: "plain_text", content: messages[state] } }],
    };
    let cardId = turn.cardId;
    if (!cardId) {
      const result = yield* request(() =>
        channel.send(turn.chatId, { card }, { replyTo: turn.messageId, replyInThread: true }),
      );
      cardId = result.messageId;
    } else if (state !== turn.reported) {
      const target = cardId;
      yield* request(() => channel.updateCard(target, card));
    }
    yield* store.reported(turn.id, cardId, state, final);
  });
  yield* Effect.forEach(
    yield* store.pending(),
    (turn) => processTurn(turn).pipe(Effect.catch(() => store.retry(turn))),
    { concurrency: 4, discard: true },
  );
});

const decodeConfig = Schema.decodeUnknownEffect(
  Schema.fromJsonString(
    Schema.Struct({
      appId: Schema.NonEmptyString,
      appSecret: Schema.NonEmptyString,
    }),
  ),
);

export const start = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join((yield* ServerConfig.ServerConfig).secretsDir, "feishu.json");
  if (!(yield* fs.exists(file))) return;
  const store = (yield* ProjectStore.ProjectStoreV2).feishu;
  store.setConnection("", "offline");
  const config = yield* decodeConfig(yield* fs.readFileString(file));
  const driver = yield* makeDriver;
  const sdk = yield* request(() => import("@larksuiteoapi/node-sdk"));
  const run = Effect.runPromiseWith(yield* Effect.context<SecureRandom.SecureRandom>());
  const connect = Effect.gen(function* () {
    const set = (state: "connecting" | "online" | "offline") =>
      store.setConnection(config.appId, state);
    set("connecting");
    const channel = sdk.createLarkChannel({
      ...config,
      transport: "websocket",
      domain: sdk.Domain.Feishu,
      loggerLevel: sdk.LoggerLevel.fatal,
      includeRawEvent: true,
      handshakeTimeoutMs: 15_000,
      policy: { dmMode: "disabled", requireMention: true, respondToMentionAll: false },
      safety: {
        batch: { text: { maxMessages: 1, delayMs: 0, longDelayMs: 0 } },
        staleMessageWindowMs: 300_000,
      },
    });
    const off = channel.on({
      reconnecting: () => set("connecting"),
      reconnected: () => set("online"),
      message: (msg) =>
        run(
          handleMessage(store, driver, channel, msg).pipe(
            Effect.catchCause(() => Effect.logWarning("Feishu message handling failed")),
          ),
        ),
      error: () => {
        void run(Effect.logWarning("Feishu channel error"));
      },
    });
    yield* Effect.addFinalizer(() =>
      Effect.gen(function* () {
        off();
        set("offline");
        yield* request(() => channel.disconnect()).pipe(Effect.ignore);
      }),
    );
    yield* request(() => channel.connect());
    set("online");
    return yield* pump(store, driver, channel).pipe(
      Effect.catch(() => Effect.logWarning("Feishu task queue unavailable")),
      Effect.andThen(Effect.sleep("2 seconds")),
      Effect.forever,
    );
  }).pipe(Effect.scoped);
  return yield* connect.pipe(Effect.retry({ schedule: Schedule.spaced("30 seconds"), times: 8 }));
}).pipe(
  Effect.catchCause(() =>
    Effect.logWarning("Feishu unavailable. Check secrets/feishu.json and app permissions."),
  ),
);
