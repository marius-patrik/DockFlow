import { describe, expect, test } from 'bun:test';
import { cadBranchNameError } from '../../../packages/client/src/lib/cad/cad-branch-name-error';
import { cadDesignContentHash } from '../../../packages/client/src/lib/cad/cad-design-content-hash';
import { cadReferenceStatus } from '../../../packages/client/src/lib/cad/cad-reference-status';
import { cadVersionRowName } from '../../../packages/client/src/lib/cad/cad-version-row-name';
import { cadWhereUsed } from '../../../packages/client/src/lib/cad/cad-where-used';
import { diffCadDesigns } from '../../../packages/client/src/lib/cad/diff-cad-designs';
import { mergeCadDesigns } from '../../../packages/client/src/lib/cad/merge-cad-designs';
import { normalizeCadVersionInfo } from '../../../packages/client/src/lib/cad/normalize-cad-version-info';
import { normalizeCadVersioning } from '../../../packages/client/src/lib/cad/normalize-cad-versioning';
import { parseCadVersionRowName } from '../../../packages/client/src/lib/cad/parse-cad-version-row-name';
import type { CadDesign, CadFeature } from '../../../packages/client/src/lib/cad-types';

const box = (id: string, width: number): CadFeature =>
  ({ id, kind: 'box', name: id, width, depth: 10, height: 5 }) as unknown as CadFeature;

const design = (features: CadFeature[], extra: Partial<CadDesign> = {}): CadDesign => ({
  version: 1,
  units: 'mm',
  features,
  ...extra,
});

describe('cad versioning engine', () => {
  test('version row names round-trip and reject junk', () => {
    expect(cadVersionRowName(7, 3)).toBe('__version__:7:3');
    expect(parseCadVersionRowName('__version__:7:3')).toEqual({ designId: 7, version: 3 });
    expect(parseCadVersionRowName('__version__:7')).toBeNull();
    expect(parseCadVersionRowName('__version__:0:1')).toBeNull();
    expect(parseCadVersionRowName('Bracket')).toBeNull();
  });

  test('normalize version info/versioning repairs junk', () => {
    expect(normalizeCadVersionInfo(null)).toBeNull();
    expect(normalizeCadVersionInfo({ designId: 1, version: 2, source: 'nope' })?.source).toBe(
      'save',
    );
    const versioning = normalizeCadVersioning({
      branchName: '  feature/x ',
      branchedFrom: { designId: 4, version: 2, branch: 'main' },
      referencePins: {
        good: { designId: 9, version: 3 },
        bad: { designId: -1, version: 3 },
      },
    });
    expect(versioning.branchName).toBe('feature/x');
    expect(versioning.branchedFrom?.designId).toBe(4);
    expect(Object.keys(versioning.referencePins)).toEqual(['good']);
    expect(normalizeCadVersioning('junk').branchName).toBe('main');
  });

  test('content hash ignores versionInfo and key order', () => {
    const base = design([box('a', 10)], { parameters: [{ name: 'w', value: 10 }] });
    const snapshot = {
      ...base,
      versionInfo: {
        designId: 1,
        version: 1,
        branch: 'main',
        authorId: 'u',
        authorName: 'U',
        comment: '',
        milestone: false,
        source: 'save' as const,
        createdAt: '2026-12-27T00:00:00Z',
        contentHash: 'x',
      },
    };
    expect(cadDesignContentHash(snapshot)).toBe(cadDesignContentHash(base));
    expect(cadDesignContentHash(design([box('a', 11)]))).not.toBe(cadDesignContentHash(base));
  });

  test('diff reports feature, parameter and meta changes', () => {
    const before = design([box('a', 10), box('b', 20)], {
      parameters: [
        { name: 'w', value: 10 },
        { name: 'gone', value: 1 },
      ],
    });
    const after = design([box('a', 12), box('c', 30)], {
      parameters: [
        { name: 'w', value: 12 },
        { name: 'fresh', value: 2 },
      ],
    });
    const diff = diffCadDesigns(before, after);
    expect(diff.featuresAdded.map((f) => f.id)).toEqual(['c']);
    expect(diff.featuresRemoved.map((f) => f.id)).toEqual(['b']);
    expect(diff.featuresChanged.map((f) => f.id)).toEqual(['a']);
    expect(diff.highlightedFeatureIds.sort()).toEqual(['a', 'c']);
    expect(diff.parametersChanged).toEqual([{ name: 'w', from: 10, to: 12 }]);
    expect(diff.parametersAdded).toEqual([{ name: 'fresh', value: 2 }]);
    expect(diff.parametersRemoved).toEqual([{ name: 'gone', value: 1 }]);
    expect(diff.identical).toBe(false);
    expect(diffCadDesigns(before, before).identical).toBe(true);
  });

  test('three-way merge takes one-sided changes and reports conflicts', () => {
    const base = design([box('a', 10), box('b', 20), box('c', 30)], {
      parameters: [{ name: 'w', value: 10 }],
    });
    const ours = design([box('a', 11), box('b', 20)], {
      parameters: [{ name: 'w', value: 11 }],
    });
    const theirs = design([box('a', 10), box('b', 22), box('c', 31), box('d', 40)], {
      parameters: [{ name: 'w', value: 12 }],
    });
    const merged = mergeCadDesigns(base, ours, theirs);
    const widths = new Map(
      merged.design.features.map((f) => [f.id, (f as unknown as { width: number }).width]),
    );
    expect(widths.get('a')).toBe(11); // ours only
    expect(widths.get('b')).toBe(22); // theirs only
    expect(widths.has('c')).toBe(false); // deleted here, changed there -> conflict, ours kept
    expect(widths.get('d')).toBe(40); // added on branch
    expect(merged.conflicts.map((c) => c.id).sort()).toEqual(['c', 'w']);
    expect(merged.design.parameters![0]!.value).toBe(11);

    const resolved = mergeCadDesigns(base, ours, theirs, { c: 'theirs', w: 'theirs' });
    expect(resolved.design.features.some((f) => f.id === 'c')).toBe(true);
    expect(resolved.design.parameters![0]!.value).toBe(12);
    expect(resolved.conflicts.every((c) => c.resolution === 'theirs')).toBe(true);
  });

  test('merge preserves branch feature order for additions', () => {
    const base = design([box('a', 10), box('z', 10)]);
    const ours = design([box('a', 10), box('z', 10)]);
    const theirs = design([box('a', 10), box('m', 10), box('z', 10)]);
    const merged = mergeCadDesigns(base, ours, theirs);
    expect(merged.design.features.map((f) => f.id)).toEqual(['a', 'm', 'z']);
    expect(merged.conflicts).toEqual([]);
  });

  test('reference status flags out-of-date pins', () => {
    const assembly = design([], {
      componentDefinitions: [
        { id: 'def1', name: 'Motor', externalDesignId: 9 },
        { id: 'def2', name: 'Local' },
      ],
      versioning: {
        branchName: 'main',
        referencePins: { def1: { designId: 9, version: 2 } },
      },
    });
    const status = cadReferenceStatus(assembly, new Map([[9, 5]]))[0]!;
    expect(status.pinnedVersion).toBe(2);
    expect(status.latestVersion).toBe(5);
    expect(status.outOfDate).toBe(true);
    const current = cadReferenceStatus(assembly, new Map([[9, 2]]))[0]!;
    expect(current.outOfDate).toBe(false);
  });

  test('where-used finds assemblies and branches, not self', () => {
    const entries = [
      { id: 9, name: 'Motor', design: design([]) },
      {
        id: 10,
        name: 'Assembly',
        design: design([], {
          componentDefinitions: [{ id: 'd', name: 'Motor', externalDesignId: 9 }],
        }),
      },
      {
        id: 11,
        name: 'Motor (feature/x)',
        design: design([], {
          versioning: {
            branchName: 'feature/x',
            branchedFrom: { designId: 9, version: 3, branch: 'main' },
            referencePins: {},
          },
        }),
      },
    ];
    expect(cadWhereUsed(9, entries)).toEqual([
      { id: 10, name: 'Assembly', via: 'assembly-reference' },
      { id: 11, name: 'Motor (feature/x)', via: 'branch' },
    ]);
  });

  test('branch name validation', () => {
    expect(cadBranchNameError('feature/bigger-bore')).toBeNull();
    expect(cadBranchNameError('')).not.toBeNull();
    expect(cadBranchNameError('main')).not.toBeNull();
    expect(cadBranchNameError('has space')).not.toBeNull();
    expect(cadBranchNameError('a..b')).not.toBeNull();
  });
});
