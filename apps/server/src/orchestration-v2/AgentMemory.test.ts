import { assert, it } from "@effect/vitest";
import {
  CommandId,
  EventId,
  MessageId,
  ProjectId,
  RunId,
  ThreadId,
} from "@t3tools/contracts/baseSchemas";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Stream from "effect/Stream";
import * as Option from "effect/Option";
import * as SqlClient from "effect/sql/SqlClient";
import * as SqlitePersistence from "../persistence/Sqlite.ts";
import * as ProjectStore from "./ProjectStore.ts";
import * as AgentMemory from "./AgentMemory.ts";

const create = (name: string) =>
  Effect.gen(function* () {
    const projects = yield* ProjectStore.ProjectStoreV2;
    const projectId = ProjectId.make(name);
    const at = "2026-03-24T00:00:00.000Z";
    yield* projects.apply({
      aggregateKind: "project",
      aggregateId: projectId,
      occurredAt: at,
      sequence: 1,
      commandId: null,
      causationEventId: null,
      correlationId: null,
      metadata: {},
      eventId: EventId.make(name),
      type: "project.created",
      payload: {
        projectId,
        title: "Same title",
        workspaceRoot: "/" + name,
        defaultModelSelection: null,
        scripts: [],
        createdAt: at,
        updatedAt: at,
      },
    });
    return {
      projectId,
      runId: RunId.make("run"),
      threadId: ThreadId.make("thread"),
      prompt: "检查支付重试",
      scratchRoot: "/scratch",
    };
  });
const value = { text: "保留主动提交", keywords: "重试, retry", allProjects: false, enabled: true };
const snapshot = (id: ProjectId | null) =>
  Effect.gen(function* () {
    const projects = yield* ProjectStore.ProjectStoreV2;
    const result = yield* projects.memory.subscribe(id).pipe(Stream.runHead);
    return Option.getOrThrow(result);
  });
it.layer(ProjectStore.layer.pipe(Layer.provideMerge(SqlitePersistence.layerMemory)))(
  "Agent memory",
  (it) => {
    it.effect(
      "keeps project roles independent from chats and pins the actual speaker at dispatch",
      () =>
        Effect.gen(function* () {
          const a = yield* create("agents-1"),
            b = yield* create("agents-2");
          const { agents } = yield* ProjectStore.ProjectStoreV2;
          const initial = Option.getOrThrow(
            yield* agents.subscribe({ projectId: a.projectId }).pipe(Stream.runHead),
          );
          assert.deepEqual(
            initial.profiles.map((p) => p.id),
            ["main"],
          );
          const profile = {
            type: "save",
            id: "audit",
            projectId: a.projectId,
            name: "支付核对",
            instructions: "核对退款",
            enabled: true,
            expectedRevision: 0,
          } as const;
          assert.equal(yield* agents.change(profile), "saved");
          assert.equal(yield* agents.change(profile), "conflict");
          assert.equal(yield* agents.change({ ...profile, id: "other" }), "invalid");
          const speaker = yield* agents.resolve(a.projectId, a.threadId, "@支付核对 请检查");
          assert.equal(speaker?.id, "audit");
          assert.equal((yield* agents.resolve(a.projectId, a.threadId, "继续"))?.id, "main");
          assert.equal(
            yield* agents.change({
              type: "bind",
              projectId: a.projectId,
              threadId: a.threadId,
              id: "audit",
            }),
            "saved",
          );
          assert.equal((yield* agents.resolve(a.projectId, a.threadId, "继续"))?.id, "audit");
          assert.equal(
            (yield* agents.resolve(a.projectId, ThreadId.make("other"), "继续"))?.id,
            "main",
          );
          assert.equal((yield* agents.resolve(b.projectId, a.threadId, "继续"))?.id, "main");
          assert.isNull(yield* agents.resolve(b.projectId, a.threadId, "@[支付核对] 继续"));
          assert.equal(
            yield* agents.change({ ...profile, expectedRevision: 1, instructions: "检查支付" }),
            "saved",
          );
          assert.equal(
            yield* agents.instructions(a.projectId, speaker!),
            "Project agent: 支付核对\n核对退款",
          );
          assert.isNull(yield* agents.instructions(b.projectId, speaker!));
          assert.equal(
            yield* agents.change({ ...profile, expectedRevision: 2, enabled: false }),
            "saved",
          );
          assert.isNull(yield* agents.resolve(a.projectId, a.threadId, "继续"));
          assert.isNull(yield* agents.instructions(a.projectId, speaker!));
          assert.equal(
            yield* agents.change({ ...profile, id: "main", expectedRevision: 1, enabled: false }),
            "invalid",
          );
          assert.equal(yield* agents.change({ ...profile, expectedRevision: 3 }), "saved");
          assert.equal((yield* agents.resolve(a.projectId, a.threadId, "继续"))?.revision, 4);
          // Reopening a project preserves roles. Recreating a deleted one starts clean.
          yield* create("agents-1");
          assert.equal((yield* agents.resolve(a.projectId, a.threadId, "继续"))?.id, "audit");
          const sql = yield* SqlClient.SqlClient;
          yield* sql`UPDATE projection_projects SET deleted_at='2026-04-01T00:00:00.000Z'
            WHERE project_id=${a.projectId}`;
          assert.isNull(yield* agents.resolve(a.projectId, a.threadId, "继续"));
          yield* create("agents-1");
          assert.equal((yield* agents.resolve(a.projectId, a.threadId, "继续"))?.id, "main");
          assert.isNull(yield* agents.resolve(a.projectId, a.threadId, "@[支付核对] 继续"));
        }),
    );
    it.effect(
      "scopes by project, matches Chinese keywords, pins revisions and rejects stale edits",
      () =>
        Effect.gen(function* () {
          const a = yield* create("a"),
            b = yield* create("b");
          const { memory } = yield* ProjectStore.ProjectStoreV2;
          const change = {
            projectId: a.projectId,
            id: "rule",
            expectedRevision: 0,
            commandId: CommandId.make("create"),
            value,
          };
          assert.equal(yield* memory.change(change), "saved");
          assert.equal(yield* memory.change(change), "saved");
          assert.equal(yield* memory.change({ ...change, projectId: b.projectId }), "conflict");
          assert.equal((yield* memory.prepare(b, "b")).prompt, "");
          assert.equal(
            (yield* memory.prepare({ ...a, prompt: "#no-memory 重试" }, "a")).prompt,
            "",
          );
          assert.equal(
            (yield* memory.prepare({ ...a, prompt: "x", runId: RunId.make("unrelated") }, "a"))
              .prompt,
            "",
          );
          const prepared = yield* memory.prepare(a, "a");
          assert.include(prepared.prompt, value.text);
          yield* memory.accepted(a, prepared.references);
          const first = (yield* snapshot(a.projectId)).items[0]!;
          assert.equal(first.lastUsedRevision, 1);
          assert.isNotNull(first.lastUsedAt);
          const updates = yield* Effect.forEach(
            ["one", "two"],
            (text) =>
              memory.change({
                ...change,
                commandId: CommandId.make(text),
                expectedRevision: 1,
                value: { ...value, text },
              }),
            { concurrency: 2 },
          );
          assert.deepEqual(updates.toSorted(), ["conflict", "saved"]);
          const reopened = yield* AgentMemory.make;
          assert.equal((yield* reopened.prepare(a)).prompt, "");
          assert.equal(
            (yield* reopened.prepare({ ...a, runId: RunId.make("next") })).references[0]?.revision,
            2,
          );
          assert.equal(
            yield* memory.change({
              ...change,
              expectedRevision: 2,
              commandId: CommandId.make("delete"),
              value: null,
            }),
            "saved",
          );
          assert.equal(
            yield* memory.change({
              ...change,
              expectedRevision: 3,
              commandId: CommandId.make("revive"),
            }),
            "conflict",
          );
          assert.lengthOf((yield* snapshot(a.projectId)).items, 0);
        }),
    );
    it.effect("requires confirmation, rejects credentials and restricts server preferences", () =>
      Effect.gen(function* () {
        const a = yield* create("c"),
          scratch = yield* create("scratch");
        const { memory } = yield* ProjectStore.ProjectStoreV2;
        yield* memory.prepare({ ...a, prompt: "记住：不要合并主动提交" }, "msg");
        const candidate = (yield* snapshot(a.projectId)).items[0]!;
        assert.isTrue(candidate.proposed);
        assert.equal(candidate.sourceThreadId, a.threadId);
        const next = { ...a, runId: RunId.make("next") };
        assert.equal((yield* memory.prepare(next)).prompt, "");
        const change = {
          projectId: a.projectId,
          id: candidate.id,
          expectedRevision: 1,
          commandId: CommandId.make("activate"),
          value: { ...value, text: candidate.text, keywords: "" },
        };
        assert.equal(
          yield* memory.change({ ...change, value: { ...value, text: "api_key = private" } }),
          "sensitive",
        );
        assert.equal(yield* memory.change(change), "saved");
        assert.equal((yield* memory.prepare(next)).prompt, "");
        assert.include(
          (yield* memory.prepare({ ...a, runId: RunId.make("confirmed") })).prompt,
          candidate.text,
        );
        const pref = {
          projectId: null,
          id: "pref",
          commandId: CommandId.make("pref"),
          expectedRevision: 0,
          value: { ...value, text: "中文", keywords: "" },
        };
        assert.equal(yield* memory.change(pref), "saved");
        assert.include((yield* memory.prepare(scratch)).prompt, "中文");
        assert.notInclude(
          (yield* memory.prepare({ ...a, runId: RunId.make("private") })).prompt,
          "中文",
        );
        assert.equal(
          yield* memory.change({
            ...pref,
            commandId: CommandId.make("share"),
            expectedRevision: 1,
            value: { ...pref.value, allProjects: true },
          }),
          "saved",
        );
        assert.include(
          (yield* memory.prepare({ ...a, runId: RunId.make("shared") })).prompt,
          "中文",
        );
      }),
    );
    it.effect("streams scoped changes, verifies message sources and purges a deleted project", () =>
      Effect.gen(function* () {
        const { memory } = yield* ProjectStore.ProjectStoreV2;
        const current = yield* create("sources");
        const other = yield* create("other");
        const sql = yield* SqlClient.SqlClient;
        yield* sql`INSERT INTO orchestration_v2_projection_threads
        (thread_id,project_id,title,default_provider,provider_instance_id,runtime_mode,interaction_mode,created_at,updated_at,payload_json)
        VALUES('source-thread',${current.projectId},'Test','codex','codex','full-access','default','2026-01-02','2026-01-02','{}')`;
        yield* sql`INSERT INTO orchestration_v2_projection_messages
        (thread_id,message_id,role,streaming,created_at,updated_at,payload_json,search_text,cjk_bigrams)
        VALUES('source-thread','source-message','user',0,'2026-01-02','2026-01-02','{}','','')`;
        const change = {
          projectId: current.projectId,
          commandId: CommandId.make("source"),
          id: "source",
          expectedRevision: 0,
          value,
          sourceMessageId: MessageId.make("source-message"),
        };
        assert.equal(
          yield* memory.change({ ...change, projectId: other.projectId }),
          "unavailable",
        );
        const snapshots = yield* memory.subscribe(current.projectId).pipe(
          Stream.tap((snapshot) => (snapshot.items.length ? Effect.void : memory.change(change))),
          Stream.take(2),
          Stream.runCollect,
        );
        assert.deepEqual(
          snapshots.map((x) => x.items.length),
          [0, 1],
        );
        assert.equal(snapshots[1]?.items[0]?.sourceThreadId, ThreadId.make("source-thread"));
        yield* sql`UPDATE projection_projects SET deleted_at='2026-01-03' WHERE project_id=${current.projectId}`;
        assert.isFalse((yield* snapshot(current.projectId)).available);
        assert.isEmpty(yield* sql`SELECT id FROM agent_memory WHERE scope=${current.projectId}`);
      }),
    );
    it.effect("limits recall to six active entries and rechecks deactivation before delivery", () =>
      Effect.gen(function* () {
        const turn = yield* create("bounded");
        const { memory } = yield* ProjectStore.ProjectStoreV2;
        const change = {
          projectId: turn.projectId,
          id: "bounded",
          value,
          expectedRevision: 0,
          commandId: CommandId.make("bounded"),
        };
        for (let n = 0; n < 8; n++) {
          const id = "bounded-" + n;
          yield* memory.change({ ...change, id, commandId: CommandId.make(id) });
        }
        const selection = yield* memory.prepare(turn);
        assert.lengthOf(selection.references, 6);
        const { id } = selection.references[0]!;
        yield* memory.change({
          ...change,
          id,
          expectedRevision: 1,
          value: { ...value, enabled: false },
        });
        const updated = yield* memory.prepare(turn);
        assert.deepEqual(updated.references, selection.references.slice(1));
      }),
    );
    it.effect(
      "fails closed for missing projects and lets ordinary turns continue on storage failure",
      () =>
        Effect.gen(function* () {
          const { memory } = yield* ProjectStore.ProjectStoreV2;
          const turn = yield* create("offline");
          assert.isFalse((yield* snapshot(ProjectId.make("absent"))).available);
          const sql = yield* SqlClient.SqlClient;
          yield* sql`ALTER TABLE agent_memory_runs RENAME TO unavailable_memory_runs`;
          const prepared = yield* memory
            .prepare(turn)
            .pipe(
              Effect.ensuring(
                sql`ALTER TABLE unavailable_memory_runs RENAME TO agent_memory_runs`.pipe(
                  Effect.orDie,
                ),
              ),
            );
          assert.equal(prepared.prompt, "");
        }),
    );
  },
);
