import { describe, expect, test } from 'bun:test';
import { cadKernelPythonCandidates } from '../../../packages/server/src/cad-kernel-python-candidates';
import { kernelUnavailableResult } from '../../../packages/server/src/kernel-unavailable-result';

describe('music/cad/video client fixes 2026-12-28', () => {
  test('CAD kernel python candidates are platform-correct', () => {
    expect(cadKernelPythonCandidates('win32')[0]).toEqual(['cad-venv', 'Scripts', 'python.exe']);
    expect(cadKernelPythonCandidates('linux')[0]).toEqual(['cad-venv', 'bin', 'python']);
    expect(cadKernelPythonCandidates('darwin')[0]).toEqual(['cad-venv', 'bin', 'python']);
  });

  test('kernel-unavailable CAD result is a warning, not a panel error', () => {
    const result = kernelUnavailableResult();
    expect(result.mesh.positions).toEqual([]);
    expect(result.warnings?.[0]).toContain('not installed');
    expect(result.mass.bbox.max[0]).toBeGreaterThan(result.mass.bbox.min[0]);
  });
});
