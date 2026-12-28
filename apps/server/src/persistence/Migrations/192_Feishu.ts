import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`CREATE TABLE IF NOT EXISTS feishu_links (
    id TEXT PRIMARY KEY, app_id TEXT NOT NULL, chat_id TEXT NOT NULL,
    sender_id TEXT NOT NULL, project_id TEXT NOT NULL UNIQUE, bound_at INTEGER NOT NULL,
    UNIQUE(app_id,chat_id)
  )`;
  // A delivery keeps its stable dispatch IDs through restarts. Clear prompt text on acceptance.
  yield* sql`CREATE TABLE IF NOT EXISTS feishu_turns (
    id TEXT PRIMARY KEY, link_id TEXT NOT NULL, message_id TEXT NOT NULL, root_id TEXT NOT NULL,
    thread_id TEXT NOT NULL, first_turn INTEGER NOT NULL, prompt TEXT, run_id TEXT,
    card_id TEXT, reported TEXT, due INTEGER, failures INTEGER NOT NULL DEFAULT 0,
    UNIQUE(link_id,message_id)
  )`;
  yield* sql`CREATE INDEX IF NOT EXISTS feishu_topics ON feishu_turns(link_id,root_id)`;
  yield* sql`CREATE INDEX IF NOT EXISTS feishu_pending ON feishu_turns(due) WHERE due IS NOT NULL`;
  yield* sql`CREATE TRIGGER IF NOT EXISTS feishu_project_delete AFTER UPDATE OF deleted_at ON projection_projects
    WHEN NEW.deleted_at IS NOT NULL BEGIN
      DELETE FROM feishu_links WHERE project_id=NEW.project_id;
    END`;
  yield* sql`CREATE TRIGGER IF NOT EXISTS feishu_unbind AFTER DELETE ON feishu_links BEGIN
      DELETE FROM feishu_turns WHERE link_id=OLD.id;
    END`;
});
