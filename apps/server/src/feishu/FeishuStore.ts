import type { ProjectId, RunId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { FeishuRequest, FeishuStatus } from "@t3tools/contracts/project";
import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

interface Link {
  readonly linkId: string;
  readonly chatId: string;
  readonly senderId: string;
}
export interface Turn extends Link {
  readonly id: string;
  readonly projectId: ProjectId;
  readonly messageId: string;
  readonly threadId: ThreadId;
  readonly firstTurn: number;
  readonly prompt: string | null;
  readonly runId: RunId | null;
  readonly cardId: string | null;
  readonly reported: string | null;
  readonly failures: number;
}

export const make = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const codes = new Map<string, Link & { expires: number }>();
  let appId = "";
  let connection: FeishuStatus["connection"] = "disabled";
  const setConnection = (id: string, state: FeishuStatus["connection"]) => {
    if (id !== appId || state !== "online") codes.clear();
    appId = id;
    connection = state;
  };
  const getLink = Effect.fnUntraced(function* (projectId: ProjectId) {
    const [row] = yield* sql<
      Link & { appId: string }
    >`SELECT id AS linkId,app_id AS appId,chat_id AS chatId,sender_id AS senderId
      FROM feishu_links WHERE project_id=${projectId}`;
    return row ?? null;
  });
  const update = Effect.fnUntraced(function* ({ action, projectId }: FeishuRequest) {
    if (action.type === "status") return;
    if (action.type === "unbind") {
      yield* sql`DELETE FROM feishu_links WHERE id=${action.linkId} AND project_id=${projectId}`;
      return;
    }
    const code = action.code.toLowerCase();
    const pending = codes.get(code);
    const now = yield* Clock.currentTimeMillis;
    if (connection !== "online" || !pending || pending.expires <= now) return "invalid" as const;
    const [project] = yield* sql`SELECT 1 FROM projection_projects WHERE project_id=${projectId}
        AND archived_at IS NULL AND deleted_at IS NULL`;
    if (!project) return "unavailable" as const;
    const [created] = yield* sql`INSERT OR IGNORE INTO feishu_links
        (id,app_id,chat_id,sender_id,project_id,bound_at)
        VALUES (${pending.linkId},${appId},${pending.chatId},${pending.senderId},${projectId},${now})
        RETURNING id`;
    codes.delete(code);
    if (!created) return "taken" as const;
    // Invalidate every outstanding code for this group, including codes from other senders.
    for (const [key, item] of codes) if (item.chatId === pending.chatId) codes.delete(key);
    return;
  });
  const manage = (input: FeishuRequest): Effect.Effect<FeishuStatus> =>
    sql
      .withTransaction(
        Effect.gen(function* () {
          const error = yield* update(input);
          const row = yield* getLink(input.projectId);
          const link = row
            ? { linkId: row.linkId, chatId: row.chatId, senderId: row.senderId }
            : null;
          return {
            connection:
              row && row.appId !== appId && connection === "online"
                ? ("offline" as const)
                : connection,
            link,
            ...(error ? { error } : {}),
          };
        }),
      )
      .pipe(
        Effect.orElseSucceed(() => ({ connection, link: null, error: "unavailable" as const })),
      );

  const receive = Effect.fn("Feishu.receive")(function* (input: {
    readonly chatId: string;
    readonly senderId: string;
    readonly messageId: string;
    readonly rootId: string;
    readonly text: string;
    readonly created: number;
    readonly id: string;
    readonly newThreadId: ThreadId;
  }) {
    const { chatId, senderId, rootId, messageId, id, created } = input;
    const now = yield* Clock.currentTimeMillis;
    const [link] = yield* sql<{ id: string; sender: string; projectId: ProjectId; bound: number }>`
      SELECT id,sender_id AS sender,project_id AS projectId,bound_at AS bound FROM feishu_links
      WHERE app_id=${appId} AND chat_id=${chatId}`;
    if (connection !== "online") return;
    if (input.text === "/bind" && !link) {
      for (const [key, item] of codes) {
        if (item.expires <= now || (item.chatId === chatId && item.senderId === senderId))
          codes.delete(key);
      }
      if (codes.size >= 128) return;
      const code = id.replaceAll("-", "").slice(0, 16);
      codes.set(code, { linkId: id, chatId, senderId, expires: now + 300_000 });
      return {
        text:
          "请在 CodeOne 的目标项目中打开「飞书机器人」，输入配对码 " +
          code +
          "。5 分钟内有效。仅发起配对的人可以从本群派发任务。请勿转发。",
      };
    }
    if (!link || link.sender !== senderId || created < link.bound) return;
    if (input.text === "/bind")
      return { text: "本群已绑定 CodeOne 项目。如需更换，请在原项目中解除绑定。" };
    const [active] = yield* sql`SELECT 1 FROM projection_projects WHERE project_id=${link.projectId}
      AND archived_at IS NULL AND deleted_at IS NULL`;
    if (!active) return;
    const [prior] = yield* sql<{ threadId: ThreadId }>`SELECT thread_id AS threadId
      FROM feishu_turns WHERE link_id=${link.id} AND root_id=${rootId} ORDER BY rowid LIMIT 1`;
    if (input.text === "/status")
      return prior
        ? { threadId: prior.threadId, projectId: link.projectId }
        : { text: "请在已有任务的话题中 @我 /status。" };
    if (!input.text || input.text.startsWith("/") || input.text.length > 8000)
      return { text: "请发送不超过 8000 字的文字任务，或在任务话题中 @我 /status。" };
    yield* sql`INSERT OR IGNORE INTO feishu_turns
      (id,link_id,message_id,root_id,thread_id,first_turn,prompt,due)
      VALUES (${id},${link.id},${messageId},${rootId},${prior?.threadId ?? input.newThreadId},${prior ? 0 : 1},${input.text},${now})`;
    return;
  }, sql.withTransaction);

  const pending = Effect.fn("Feishu.pending")(function* () {
    const now = yield* Clock.currentTimeMillis;
    return yield* sql<Turn>`SELECT t.id, t.link_id AS linkId,l.chat_id AS chatId,l.sender_id AS senderId,
     l.project_id AS projectId,t.message_id AS messageId,t.thread_id AS threadId,t.first_turn AS firstTurn,
     t.prompt,t.run_id AS runId,t.card_id AS cardId,t.reported,t.failures
     FROM feishu_turns t JOIN feishu_links l ON t.link_id=l.id
     JOIN projection_projects p ON p.project_id=l.project_id
     WHERE l.app_id=${appId} AND p.deleted_at IS NULL AND p.archived_at IS NULL AND t.due<=${now}
     AND (t.prompt IS NULL OR NOT EXISTS (SELECT 1 FROM feishu_turns prev
       WHERE prev.link_id=t.link_id AND prev.root_id=t.root_id AND prev.rowid<t.rowid AND prev.prompt IS NOT NULL))
     ORDER BY t.due,t.rowid LIMIT 24`;
  });
  const current = Effect.fnUntraced(function* (turn: Turn) {
    if (connection !== "online") return false;
    const [link] =
      yield* sql`SELECT 1 FROM feishu_links l JOIN projection_projects p ON p.project_id=l.project_id
      WHERE l.id=${turn.linkId} AND l.project_id=${turn.projectId} AND l.app_id=${appId}
      AND p.deleted_at IS NULL AND p.archived_at IS NULL`;
    return link !== undefined;
  });
  const accepted = (id: string, runId: RunId | null) =>
    sql`UPDATE feishu_turns SET prompt=NULL,run_id=${runId} WHERE id=${id}`;
  const reported = Effect.fnUntraced(function* (
    id: string,
    cardId: string,
    state: string,
    final: boolean,
  ) {
    const now = yield* Clock.currentTimeMillis;
    yield* sql`UPDATE feishu_turns SET card_id=${cardId}, reported=${state},failures=0,
       due=${final ? null : now + 5_000} WHERE id=${id}`;
  });
  const retry = Effect.fnUntraced(function* (turn: Turn) {
    const now = yield* Clock.currentTimeMillis;
    yield* sql`UPDATE feishu_turns SET failures=failures+1,
      due=${turn.failures >= 6 ? null : now + Math.min(60_000, 2000 * 2 ** turn.failures)},
      prompt=CASE WHEN failures>=6 THEN NULL ELSE prompt END WHERE id=${turn.id}`;
  });
  return { manage, receive, setConnection, pending, current, accepted, reported, retry };
});
