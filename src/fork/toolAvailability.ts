import { remoteToolCapabilityIssue } from '../services/toolCapabilityPreflight';

/**
 * Whether the active text model can take tools at all. A remote server without tool calling
 * refuses any turn that sends tools, so the fork's extensions offer none to it.
 */
export function forkToolsUsable(): boolean {
  return remoteToolCapabilityIssue(1) === undefined;
}
