import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { CadRecomputeResult } from '@dockflow/plugin-cad/functions/cad-types';
import { resolveTool } from './resolve-tool';

/**
 * OCCT kernel worker pool (slice 1: one warm worker, crash-isolated).
 * The worker is packages/server/src/cad/kernel.py (runtime code, shipped in
 * the server archive) running in the cad-venv tool directory
 * (OCP = OpenCascade bindings). JSON-lines protocol, per-request timeout,
 * output cap. A kernel crash fails one recompute, never the API.
 */

export const MAX_RESPONSE_BYTES = 128 * 1024 * 1024;
export const REQUEST_TIMEOUT_MS = 60_000;

export function cadKernelPythonCandidates(platform: string = process.platform): string[][] {
  // Windows venvs use Scripts/python.exe; POSIX uses bin/python.
  return platform === 'win32'
    ? [
        ['cad-venv', 'Scripts', 'python.exe'],
        ['cad-venv', 'bin', 'python'],
      ]
    : [
        ['cad-venv', 'bin', 'python'],
        ['cad-venv', 'Scripts', 'python.exe'],
      ];
}

function kernelPython(): string {
  if (process.env.CAD_KERNEL_PYTHON) return process.env.CAD_KERNEL_PYTHON;
  for (const relative of cadKernelPythonCandidates()) {
    const candidate = resolveTool(relative);
    if (existsSync(candidate)) return candidate;
  }
  return resolveTool(cadKernelPythonCandidates()[0] ?? ['cad-venv', 'bin', 'python']);
}

/** Runtime worker file, shipped beside the server (package-server
 *  RUNTIME_FILES); candidates cover checkout (packages/server/src/) and the
 *  packaged archive (bundled server.js at the root, cad/ beside it). */
export function kernelScriptCandidates(dir: string = import.meta.dir): string[] {
  return [join(dir, 'cad', 'kernel.py'), join(dir, 'kernel.py')];
}

function kernelScript(): string {
  if (process.env.CAD_KERNEL_SCRIPT) return process.env.CAD_KERNEL_SCRIPT;
  const candidates = kernelScriptCandidates();
  return candidates.find((candidate) => existsSync(candidate)) ?? candidates[0] ?? 'kernel.py';
}

interface Pending {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

let worker: ChildProcessWithoutNullStreams | null = null;
let buffer = '';
let nextId = 1;
export const pending = new Map<number, Pending>();

function failAll(error: Error): void {
  for (const entry of pending.values()) {
    clearTimeout(entry.timer);
    entry.reject(error);
  }
  pending.clear();
}

function ensureWorker(): ChildProcessWithoutNullStreams {
  if (worker && !worker.killed) return worker;
  const child = spawn(kernelPython(), [kernelScript()], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, PYTHONUNBUFFERED: '1' },
  });
  worker = child;
  buffer = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk: string) => {
    buffer += chunk;
    if (buffer.length > MAX_RESPONSE_BYTES) {
      child.kill('SIGKILL');
      failAll(new Error('CAD kernel response exceeded size cap'));
      return;
    }
    let newline = buffer.indexOf('\n');
    while (newline >= 0) {
      const line = buffer.slice(0, newline);
      buffer = buffer.slice(newline + 1);
      newline = buffer.indexOf('\n');
      if (!line.trim()) continue;
      try {
        const message = JSON.parse(line) as {
          id: number;
          ok: boolean;
          result?: unknown | undefined;
          error?: string | undefined;
        };
        const entry = pending.get(message.id);
        if (!entry) continue;
        pending.delete(message.id);
        clearTimeout(entry.timer);
        if (message.ok) entry.resolve(message.result);
        else entry.reject(new Error(message.error ?? 'CAD kernel error'));
      } catch {
        // Non-protocol stdout is ignored; stderr carries diagnostics.
      }
    }
  });
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk: string) => {
    console.error(`[cad-kernel] ${chunk.trimEnd()}`);
  });
  child.on('exit', (code) => {
    if (worker === child) worker = null;
    failAll(new Error(`CAD kernel worker exited (${code ?? 'signal'})`));
  });
  child.on('error', (error) => {
    if (worker === child) worker = null;
    failAll(error);
  });
  return child;
}

export async function callCadKernel<T>(request: Record<string, unknown>): Promise<T> {
  const child = ensureWorker();
  const id = nextId++;
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      child.kill('SIGKILL');
      reject(new Error('CAD kernel request timed out'));
    }, REQUEST_TIMEOUT_MS);
    pending.set(id, { resolve: resolve as (value: unknown) => void, reject, timer });
    child.stdin.write(`${JSON.stringify({ id, ...request })}\n`, (error) => {
      if (error) {
        pending.delete(id);
        clearTimeout(timer);
        reject(error);
      }
    });
  });
}

export function cadKernelInstalled(): boolean {
  return existsSync(kernelPython()) && existsSync(kernelScript());
}

/** Empty result when the OCCT kernel is absent (e.g. Windows desktop
 * without cad-venv): the panel opens and edits sketches, geometry
 * recompute reports a warning instead of failing panel load. */
export function kernelUnavailableResult(): CadRecomputeResult {
  return {
    mesh: { positions: [], indices: [] },
    mass: {
      volume: 0,
      area: 0,
      centroid: [0, 0, 5],
      inertia: [0, 0, 0],
      bbox: { min: [-25, -15, 0], max: [25, 15, 10] },
    },
    featureStates: [],
    warnings: [
      'CAD kernel (OCCT) is not installed on this server; geometry recompute is unavailable',
    ],
    referenceGeometry: [],
  };
}
