import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  // Keep past instructions private on the host. Queued turns pin the revision they were sent to.
  yield* sql`CREATE TABLE IF NOT EXISTS project_agents (
    project_id TEXT NOT NULL, id TEXT NOT NULL, revision INTEGER NOT NULL, name TEXT NOT NULL,
    instructions TEXT NOT NULL, enabled INTEGER NOT NULL, current INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY(project_id,id,revision)
  )`;
  yield* sql`CREATE UNIQUE INDEX IF NOT EXISTS project_agent_names
    ON project_agents(project_id, name COLLATE NOCASE) WHERE current=1`;
  yield* sql`CREATE UNIQUE INDEX IF NOT EXISTS project_agent_current
    ON project_agents(project_id,id) WHERE current=1`;
  yield* sql`CREATE TABLE IF NOT EXISTS thread_agent_bindings (
    project_id TEXT NOT NULL, thread_id TEXT NOT NULL, agent_id TEXT NOT NULL,
    PRIMARY KEY(project_id,thread_id)
  )`;
  yield* sql`CREATE TRIGGER IF NOT EXISTS project_agents_initialize AFTER INSERT ON projection_projects
    WHEN NEW.deleted_at IS NULL BEGIN
      INSERT OR IGNORE INTO project_agents(project_id,id,revision,name,instructions,enabled)
      VALUES (NEW.project_id,'main',1,'Main','',1);
    END`;
  yield* sql`CREATE TRIGGER IF NOT EXISTS project_agents_restore AFTER UPDATE OF deleted_at ON projection_projects
    WHEN OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL BEGIN
      INSERT OR IGNORE INTO project_agents(project_id,id,revision,name,instructions,enabled)
      VALUES (NEW.project_id,'main',1,'Main','',1);
    END`;
  yield* sql`INSERT OR IGNORE INTO project_agents(project_id,id,revision,name,instructions,enabled)
    SELECT project_id,'main',1,'Main','',1 FROM projection_projects WHERE deleted_at IS NULL`;
  yield* sql`CREATE TRIGGER IF NOT EXISTS project_agents_delete AFTER UPDATE OF deleted_at ON projection_projects
    WHEN NEW.deleted_at IS NOT NULL BEGIN
      DELETE FROM project_agents WHERE project_id=NEW.project_id;
      DELETE FROM thread_agent_bindings WHERE project_id=NEW.project_id;
    END`;
});
