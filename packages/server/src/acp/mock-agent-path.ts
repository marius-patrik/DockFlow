import { existsSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The bundled mock ACP agent is runtime code spawned as its own
 * process, so it ships as a file beside the server (see
 * .dev/scripts/package-server.ts RUNTIME_FILES), never under .dev/scripts/
 * (dev tooling only). Candidates cover both layouts: a checkout
 * (this module in packages/server/src/acp/) and the packaged server archive
 * (bundled server.js at the root, mock agent under acp/).
 */
export function mockAgentCandidates(dir: string = import.meta.dir): string[] {
  return [join(dir, 'mock-agent.ts'), join(dir, 'acp', 'mock-agent.ts')];
}

export function mockAgentPath(dir: string = import.meta.dir): string {
  const candidates = mockAgentCandidates(dir);
  return candidates.find((candidate) => existsSync(candidate)) ?? candidates[0] ?? 'mock-agent.ts';
}
