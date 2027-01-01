import { describe, expect, test } from 'bun:test';
import { classifyRisk } from '../../scripts/risk-tier';

describe('risk tiers (AGENTS Autonomy & gates)', () => {
  test('gate and landing tooling is tier 3', () => {
    const gates = [
      '.dev/scripts/verify.ts',
      '.dev/scripts/ratchets.ts',
      '.dev/scripts/merge-artefacts.ts',
      '.dev/scripts/preflight.ts',
      '.dev/scripts/land-queue.ts',
      '.dev/scripts/risk-tier.ts',
      '.github/workflows/ci.yml',
      '.agents/AGENTS.md',
      '.dev/tests/acceptance/spec-acceptance.test.ts',
    ];
    expect(gates.map((file) => classifyRisk([file]).tier)).toEqual(gates.map(() => 3));
  });

  test('ordinary code is tier 1, schema/deps tier 2, docs tier 0', () => {
    expect(classifyRisk(['packages/client/src/lib/foo.ts']).tier).toBe(1);
    expect(classifyRisk(['packages/server/src/db/tables/foo.ts']).tier).toBe(2);
    expect(classifyRisk(['package.json']).tier).toBe(2);
    expect(classifyRisk(['.agents/requirements/foo.md']).tier).toBe(0);
    expect(classifyRisk(['.dev/scripts/document-smoke.ts']).tier).toBe(1);
  });
});
