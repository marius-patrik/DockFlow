import { describe, expect, test } from 'bun:test';
import { defaultDependabotConfig } from '../../../packages/client/src/lib/default-dependabot-config';
import { mapBypassRequest } from '../../../packages/client/src/lib/map-bypass-request';
import { parseCweIds } from '../../../packages/client/src/lib/parse-cwe-ids';
import { parseSbom } from '../../../packages/client/src/lib/parse-sbom';
import { summariseDependencyChanges } from '../../../packages/client/src/lib/summarise-dependency-changes';
import { validateDependabotConfig } from '../../../packages/client/src/lib/validate-dependabot-config';

describe('dependabot config validation', () => {
  test('starter config is valid', () => {
    expect(validateDependabotConfig(defaultDependabotConfig())).toEqual([]);
    expect(validateDependabotConfig(defaultDependabotConfig('npm'))).toEqual([]);
  });

  test('missing version and updates are reported', () => {
    expect(validateDependabotConfig('updates: []')).toContain(
      'Missing "version: 2" at the top level.',
    );
    expect(validateDependabotConfig('version: 2\n')).toContain(
      'Missing top-level "updates:" list.',
    );
  });

  test('entry problems are named per entry', () => {
    const problems = validateDependabotConfig(
      [
        'version: 2',
        'updates:',
        '  - package-ecosystem: "npm"',
        '    schedule:',
        '      interval: "yearly"',
        '  - package-ecosystem: "pip"',
        '    directory: "/"',
      ].join('\n'),
    );
    expect(problems.some((p) => p.includes('entry 1') && p.includes('directory'))).toBe(true);
    expect(problems.some((p) => p.includes('entry 1') && p.includes('interval'))).toBe(true);
    expect(problems.some((p) => p.includes('entry 2') && p.includes('schedule'))).toBe(true);
  });
});

describe('parseCweIds', () => {
  test('canonicalises, dedupes, ignores junk', () => {
    expect(parseCweIds('CWE-79, cwe-89 CWE-79 and CWE-352; not-a-cwe')).toEqual([
      'CWE-79',
      'CWE-89',
      'CWE-352',
    ]);
    expect(parseCweIds('')).toEqual([]);
  });
});

describe('parseSbom', () => {
  test('extracts packages with purl, license, supplier; sorts by name', () => {
    const parsed = parseSbom({
      name: 'acme/app',
      packages: [
        {
          name: 'zod',
          versionInfo: '3.23.8',
          licenseConcluded: 'MIT',
          supplier: 'Organization: Colin McDonnell',
          externalRefs: [
            { referenceType: 'purl', referenceLocator: 'pkg:npm/zod@3.23.8' },
            { referenceType: 'other', referenceLocator: 'x' },
          ],
        },
        { name: 'acme/app', versionInfo: '', licenseConcluded: 'NOASSERTION' },
        { versionInfo: '1.0.0' },
      ],
    });
    expect(parsed.documentName).toBe('acme/app');
    expect(parsed.total).toBe(2);
    expect(parsed.packages[0]?.name).toBe('acme/app');
    expect(parsed.packages[0]?.license).toBeNull();
    expect(parsed.packages[1]).toEqual({
      name: 'zod',
      version: '3.23.8',
      purl: 'pkg:npm/zod@3.23.8',
      license: 'MIT',
      supplier: 'Colin McDonnell',
    });
  });

  test('tolerates junk input', () => {
    expect(parseSbom(null)).toEqual({ documentName: '', packages: [], total: 0 });
    expect(parseSbom({ packages: 'nope' }).total).toBe(0);
  });
});

describe('summariseDependencyChanges', () => {
  test('counts added/removed/vulnerable', () => {
    const summary = summariseDependencyChanges([
      { change_type: 'added', name: 'left-pad', vulnerabilities: [{ severity: 'high' }] },
      { change_type: 'added', name: 'react', vulnerabilities: [] },
      { change_type: 'removed', name: 'old-lib', vulnerabilities: [{ severity: 'low' }] },
    ]);
    expect(summary).toEqual({
      added: 2,
      removed: 1,
      vulnerable: 2,
      vulnerableAdded: ['left-pad'],
    });
  });
});

describe('mapBypassRequest', () => {
  test('normalises the delegated-bypass payload without secret values', () => {
    const mapped = mapBypassRequest({
      id: 21,
      number: 42,
      status: 'denied',
      requester: { actor_id: 12, actor_name: 'monalisa' },
      requester_comment: 'Test token in the readme',
      data: [
        {
          secret_type: 'GitHub Personal Access Token',
          locations: [{ branch: 'refs/heads/main', path: 'tests/README.md:16:5' }],
        },
      ],
      created_at: '2024-07-01T08:43:03Z',
      expires_at: '2024-07-08T08:43:03Z',
      responses: [
        {
          id: 42,
          reviewer: { actor_id: 4, actor_name: 'octocat' },
          status: 'denied',
          created_at: '2024-07-02T08:43:04Z',
        },
      ],
    });
    expect(mapped.number).toBe(42);
    expect(mapped.requester).toBe('monalisa');
    expect(mapped.secretTypes).toEqual(['GitHub Personal Access Token']);
    expect(mapped.locations).toEqual(['tests/README.md:16:5']);
    expect(mapped.responses[0]?.reviewer).toBe('octocat');
  });

  test('tolerates junk input', () => {
    const mapped = mapBypassRequest(null);
    expect(mapped.status).toBe('open');
    expect(mapped.secretTypes).toEqual([]);
  });
});
