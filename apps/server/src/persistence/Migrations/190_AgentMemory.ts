import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  // Project IDs are nonempty. The empty scope is local to this environment.
  yield* sql`CREATE TABLE IF NOT EXISTS agent_memory (
    scope TEXT NOT NULL, id TEXT NOT NULL, revision INTEGER NOT NULL,
    body TEXT, keywords TEXT NOT NULL, all_projects INTEGER NOT NULL,
    enabled INTEGER NOT NULL, proposed INTEGER NOT NULL,
    source_thread_id TEXT, updated_at TEXT NOT NULL,
    PRIMARY KEY(scope,id)
  )`;
  yield* sql`CREATE INDEX IF NOT EXISTS agent_memory_visible ON agent_memory(scope,updated_at DESC) WHERE body IS NOT NULL`;
  yield* sql`CREATE TABLE IF NOT EXISTS agent_memory_receipts (
    command_id TEXT PRIMARY KEY, scope TEXT NOT NULL, fingerprint TEXT NOT NULL
  )`;
  // A retry reuses the original selection, including an empty one. No copied prompt text.
  yield* sql`CREATE TABLE IF NOT EXISTS agent_memory_runs (
    project_id TEXT NOT NULL, thread_id TEXT NOT NULL, run_id TEXT NOT NULL,
    selection TEXT NOT NULL, PRIMARY KEY(project_id,thread_id,run_id)
  )`;
  yield* sql`CREATE TABLE IF NOT EXISTS agent_memory_uses (
    project_id TEXT NOT NULL, thread_id TEXT NOT NULL, run_id TEXT NOT NULL,
    scope TEXT NOT NULL, id TEXT NOT NULL, revision INTEGER NOT NULL, used_at TEXT NOT NULL,
    PRIMARY KEY(project_id,thread_id,run_id,scope,id)
  )`;
  yield* sql`CREATE INDEX IF NOT EXISTS agent_memory_last_use ON agent_memory_uses(scope,id,used_at DESC)`;
  yield* sql`CREATE TRIGGER IF NOT EXISTS agent_memory_delete_project
    AFTER UPDATE OF deleted_at ON projection_projects WHEN NEW.deleted_at IS NOT NULL
    BEGIN
      DELETE FROM agent_memory WHERE scope = NEW.project_id;
      DELETE FROM agent_memory_receipts WHERE scope = NEW.project_id;
      DELETE FROM agent_memory_runs WHERE project_id = NEW.project_id;
      DELETE FROM agent_memory_uses WHERE project_id = NEW.project_id;
    END`;
});
