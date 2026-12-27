import { createAgentWorkspace } from "@t3tools/client-runtime/state/agent-workspace";
import { randomUUID } from "../lib/utils";
import { appAtomRegistry } from "../rpc/atomRegistry";
import { environmentPresentations, environmentSummaries } from "./presentation";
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
  connected: environmentSummaries.connectedEnvironmentIdsAtom,
  session: environmentSession.sessionStateValueAtom,
  threadCommands: threadEnvironment,
  projectCommands: projectEnvironment,
  uuid: randomUUID,
  source: "web",
});
