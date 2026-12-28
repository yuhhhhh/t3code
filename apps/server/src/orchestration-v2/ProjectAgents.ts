import type { ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import {
  MAIN_AGENT_ID,
  addressedAgent,
  type AgentChange,
  type AgentChangeResult,
  type AgentProfile,
  type AgentScope,
  type ProjectAgentRef,
} from "@t3tools/contracts/project";
import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import * as SubscriptionRef from "effect/SubscriptionRef";
import * as SqlClient from "effect/sql/SqlClient";

export function roleKey(ref: ProjectAgentRef | undefined) {
  if (!ref || (ref.id === MAIN_AGENT_ID && ref.revision === 1)) return undefined;
  return ref.projectId + "/" + ref.id + "/" + ref.revision;
}

export const make = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const changes = yield* SubscriptionRef.make<ProjectId | null>(null);
  const read = Effect.fn("ProjectAgents.read")(function* ({
    projectId,
    threadId,
  }: typeof AgentScope.Type) {
    const rows = yield* sql<Omit<AgentProfile, "enabled"> & { enabled: number }>`
      SELECT a.project_id AS projectId, a.id, a.name, a.instructions, a.revision, a.enabled
      FROM project_agents a JOIN projection_projects p ON p.project_id=a.project_id
      WHERE a.project_id=${projectId} AND a.current=1 AND p.deleted_at IS NULL AND p.archived_at IS NULL
      ORDER BY a.id='main' DESC, a.name COLLATE NOCASE`;
    const [binding] = !threadId
      ? []
      : yield* sql<{ id: string }>`
      SELECT agent_id AS id FROM thread_agent_bindings WHERE project_id=${projectId} AND thread_id=${threadId}`;
    return {
      profiles: rows.map((row) => ({ ...row, enabled: !!row.enabled })),
      available: rows.length > 0,
      defaultId: binding?.id ?? MAIN_AGENT_ID,
    };
  });

  const subscribe = (scope: typeof AgentScope.Type) =>
    SubscriptionRef.changes(changes).pipe(
      Stream.zipWithIndex,
      Stream.filter(([projectId, index]) => index === 0 || projectId === scope.projectId),
      Stream.mapEffect(() =>
        sql.withTransaction(read(scope)).pipe(
          Effect.orElseSucceed(() => ({
            profiles: [],
            available: false,
            defaultId: MAIN_AGENT_ID,
          })),
        ),
      ),
    );

  const update = Effect.fn("ProjectAgents.update")(function* (input: AgentChange) {
    const { projectId, id } = input;
    const { profiles, available } = yield* read({ projectId });
    if (!available) return "unavailable" as const;
    const existing = profiles.find((p) => p.id === id);
    if (input.type === "bind") {
      if (!existing?.enabled) return "invalid" as const;
      // A draft already has its final thread ID. An existing thread must belong to this project.
      const [thread] = yield* sql<{ projectId: string; deletedAt: string | null }>`
        SELECT project_id AS projectId, deleted_at AS deletedAt FROM orchestration_v2_projection_threads
        WHERE thread_id=${input.threadId}`;
      if (thread && (thread.projectId !== projectId || thread.deletedAt)) return "invalid" as const;
      yield* sql`INSERT INTO thread_agent_bindings(project_id,thread_id,agent_id)
        VALUES (${projectId},${input.threadId},${id})
        ON CONFLICT(project_id,thread_id) DO UPDATE SET agent_id=excluded.agent_id`;
      return "saved" as const;
    }
    if ((existing?.revision ?? 0) !== input.expectedRevision) return "conflict" as const;
    if (
      (id === MAIN_AGENT_ID && (!existing || !input.enabled)) ||
      (!input.instructions && id !== MAIN_AGENT_ID) ||
      profiles.some((p) => p.id !== id && p.name.toLowerCase() === input.name.toLowerCase())
    )
      return "invalid" as const;
    if (existing)
      yield* sql`UPDATE project_agents SET current=0 WHERE project_id=${projectId} AND id=${id} AND current=1`;
    yield* sql`INSERT INTO project_agents(project_id,id,revision,name,instructions,enabled)
      VALUES(${projectId},${id},${input.expectedRevision + 1},${input.name},${input.instructions},${input.enabled ? 1 : 0})`;
    return "saved" as const;
  });
  const change = (input: AgentChange): Effect.Effect<AgentChangeResult> =>
    sql.withTransaction(update(input)).pipe(
      Effect.tap((result) =>
        result === "saved" ? SubscriptionRef.set(changes, input.projectId) : Effect.void,
      ),
      Effect.orElseSucceed(() => "unavailable" as const),
    );

  const resolve = Effect.fn("ProjectAgents.resolve")(function* (
    projectId: ProjectId,
    threadId: ThreadId,
    text: string,
  ) {
    const { profiles, defaultId } = yield* read({ projectId, threadId });
    const mention = addressedAgent(profiles, text);
    const agent = mention === undefined ? profiles.find((p) => p.id === defaultId) : mention;
    if (!agent?.enabled) return null;
    return { projectId, id: agent.id, name: agent.name, revision: agent.revision };
  });
  const instructions = Effect.fn("ProjectAgents.instructions")(
    function* (projectId: ProjectId, ref: ProjectAgentRef) {
      if (projectId !== ref.projectId) return null;
      const [row] = yield* sql<{ instructions: string }>`
      SELECT saved.instructions FROM project_agents saved JOIN project_agents active
      ON saved.project_id=active.project_id AND saved.id=active.id AND active.current=1 AND active.enabled=1
      WHERE saved.project_id=${projectId} AND saved.id=${ref.id} AND saved.revision=${ref.revision}`;
      if (!row) return null;
      if (!row.instructions) return "";
      return ["Project agent: " + ref.name, row.instructions].join("\n");
    },
    Effect.orElseSucceed(() => null),
  );
  return { subscribe, change, resolve, instructions };
});
