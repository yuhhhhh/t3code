import { connectedEnvironmentIdsAtom } from "./threadList.ts";
import { createAgentWorkspace } from "@t3tools/client-runtime/state/agent-workspace";
import { randomUUID } from "../platform/native.ts";
import { appAtomRegistry } from "./registry.ts";
import { environmentPresentations } from "./environments.ts";
import { projectEnvironment } from "./projects.ts";
import { environmentSession, serverEnvironment } from "./server.ts";
import { environmentProjects, environmentThreadShells, threadEnvironment } from "./threads.ts";

export const agentWorkspace = createAgentWorkspace({
  registry: appAtomRegistry,
  projects: environmentProjects.projectsAtom,
  threads: environmentThreadShells.quietThreadShellsAtom,
  presentation: environmentPresentations.presentationAtom,
  config: serverEnvironment.configValueAtom,
  server: serverEnvironment,
  connected: connectedEnvironmentIdsAtom,
  session: environmentSession.sessionStateValueAtom,
  threadCommands: threadEnvironment,
  projectCommands: projectEnvironment,
  uuid: randomUUID,
  source: "mobile",
});
