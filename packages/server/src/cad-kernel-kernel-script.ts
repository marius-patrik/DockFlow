import { existsSync } from 'node:fs';
import { kernelScriptCandidates } from './kernel-script-candidates';

export function kernelScript(): string {
  if (process.env.CAD_KERNEL_SCRIPT) return process.env.CAD_KERNEL_SCRIPT;
  const candidates = kernelScriptCandidates();
  return candidates.find((candidate) => existsSync(candidate)) ?? candidates[0] ?? 'kernel.py';
}
