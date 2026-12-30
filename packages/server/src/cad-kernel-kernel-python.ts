import { existsSync } from 'node:fs';
import { cadKernelPythonCandidates } from './cad-kernel-python-candidates';
import { resolveTool } from './resolve-tool';

export function kernelPython(): string {
  if (process.env.CAD_KERNEL_PYTHON) return process.env.CAD_KERNEL_PYTHON;
  for (const relative of cadKernelPythonCandidates()) {
    const candidate = resolveTool(relative);
    if (existsSync(candidate)) return candidate;
  }
  return resolveTool(cadKernelPythonCandidates()[0] ?? ['cad-venv', 'bin', 'python']);
}
