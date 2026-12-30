import { existsSync } from 'node:fs';
import { mockAgentCandidates } from './mock-agent-candidates';

export function mockAgentPath(dir: string = import.meta.dir): string {
  const candidates = mockAgentCandidates(dir);
  return candidates.find((candidate) => existsSync(candidate)) ?? candidates[0] ?? 'mock-agent.ts';
}
