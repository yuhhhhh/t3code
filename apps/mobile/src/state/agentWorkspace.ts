import { createAgentWorkspace } from "@t3tools/client-runtime/state/agent-workspace";
import { uuidv4 } from "../lib/uuid";
import { appAtomRegistry } from "./atom-registry";
import { environmentPresentations, connectedEnvironmentIdsAtom } from "./presentation";
import { environmentProjects, projectEnvironment } from "./projects";
import { serverEnvironment } from "./server";
import { environmentSession } from "./session";
import { environmentThreadShells, threadEnvironment } from "./threads";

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
  uuid: uuidv4,
  source: "mobile",
});
