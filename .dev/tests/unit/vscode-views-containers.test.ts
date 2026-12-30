import { describe, expect, test } from 'bun:test';
import { auditContainerViews } from '../../../packages/client/src/lib/vscode-views-containers/audit-container-views';
import { mergeViewsContainers } from '../../../packages/client/src/lib/vscode-views-containers/merge-views-containers';
import { parseViewsContainers } from '../../../packages/client/src/lib/vscode-views-containers/parse-views-containers';
import { viewsContainerFocusCommand } from '../../../packages/client/src/lib/vscode-views-containers/views-container-focus-command';

describe('VS Code contributes.viewsContainers (parity §14)', () => {
  test('parses all three locations, codicon and path icons, panel icon optional', () => {
    const parsed = parseViewsContainers(
      {
        secondarySidebar: [{ id: 'chatSide', title: 'Chat Side', icon: '$(extensions)' }],
        activitybar: [
          {
            id: 'package-explorer',
            title: ' Package Explorer ',
            icon: 'resources/package-explorer.svg',
            when: 'workbenchState == workspace',
          },
        ],
        panel: [{ id: 'buildOutput', title: 'Build Output' }],
      },
      'pub.pkg',
    );
    expect(parsed.issues).toEqual([]);
    expect(parsed.containers).toEqual([
      {
        id: 'package-explorer',
        title: 'Package Explorer',
        location: 'activitybar',
        icon: { kind: 'path', path: 'resources/package-explorer.svg' },
        when: 'workbenchState == workspace',
        extensionId: 'pub.pkg',
      },
      { id: 'buildOutput', title: 'Build Output', location: 'panel', extensionId: 'pub.pkg' },
      {
        id: 'chatSide',
        title: 'Chat Side',
        location: 'secondarySidebar',
        icon: { kind: 'codicon', id: 'extensions' },
        extensionId: 'pub.pkg',
      },
    ]);
    expect(parseViewsContainers(undefined)).toEqual({ containers: [], issues: [] });
    expect(viewsContainerFocusCommand('package-explorer')).toBe(
      'workbench.view.extension.package-explorer',
    );
  });

  test('fail-closed named issues exclude invalid entries, keep valid ones', () => {
    const parsed = parseViewsContainers({
      activitybar: [
        { id: 'ok', title: 'OK', icon: '$(beaker)', bogus: true },
        { id: 'no icon', title: 'Bad Id', icon: '$(beaker)' },
        { id: 'explorer', title: 'Reserved', icon: '$(files)' },
        { id: 'untitled', title: '  ', icon: '$(files)' },
        { id: 'iconless', title: 'Iconless' },
        { id: 'escape', title: 'Escape', icon: '../outside.svg' },
        { id: 'absolute', title: 'Absolute', icon: '/etc/icon.svg' },
        { id: 'wrongtype', title: 'Wrong', icon: 'media/icon.gif' },
        { id: 'badwhen', title: 'Bad When', icon: '$(files)', when: 42 },
        'not-an-entry',
      ],
      panel: [{ id: 'ok', title: 'Duplicate', icon: '$(output)' }],
      sidebar: [{ id: 'elsewhere', title: 'Elsewhere', icon: '$(files)' }],
      secondarySidebar: 'not-an-array',
    });
    expect(parsed.containers.map((container) => container.id)).toEqual(['ok']);
    expect(parsed.issues.map((issue) => issue.code)).toEqual([
      'unknown-location',
      'unknown-field',
      'invalid-id',
      'reserved-id',
      'missing-title',
      'missing-icon',
      'invalid-icon',
      'invalid-icon',
      'invalid-icon',
      'invalid-when',
      'entry-not-object',
      'duplicate-id',
      'location-not-array',
    ]);
    expect(parseViewsContainers(['activitybar']).issues.map((issue) => issue.code)).toEqual([
      'not-an-object',
    ]);
  });

  test('merge: first declaration wins across extensions, duplicates named with owners', () => {
    const registry = mergeViewsContainers([
      {
        extensionId: 'pub.one',
        viewsContainers: {
          activitybar: [{ id: 'shared', title: 'One', icon: '$(beaker)' }],
          panel: [{ id: 'onePanel', title: 'One Panel' }],
        },
      },
      {
        extensionId: 'pub.two',
        viewsContainers: {
          secondarySidebar: [{ id: 'shared', title: 'Two', icon: '$(beaker)' }],
          activitybar: [{ id: 'twoBar', title: 'Two Bar', icon: 'media/two.png' }],
        },
      },
    ]);
    expect(registry.containers.map((container) => `${container.id}:${container.title}`)).toEqual([
      'shared:One',
      'onePanel:One Panel',
      'twoBar:Two Bar',
    ]);
    expect(registry.byLocation.activitybar.map((container) => container.id)).toEqual([
      'shared',
      'twoBar',
    ]);
    expect(registry.byLocation.panel.map((container) => container.id)).toEqual(['onePanel']);
    expect(registry.byLocation.secondarySidebar).toEqual([]);
    expect(registry.issues).toHaveLength(1);
    expect(registry.issues[0]?.code).toBe('duplicate-id');
    expect(registry.issues[0]?.message).toContain('pub.two');
    expect(registry.issues[0]?.message).toContain('pub.one');
  });

  test('audit: empty containers and unknown view targets named, built-ins resolve', () => {
    const { containers } = parseViewsContainers({
      activitybar: [
        { id: 'used', title: 'Used', icon: '$(beaker)' },
        { id: 'empty', title: 'Empty', icon: '$(beaker)' },
      ],
    });
    expect(auditContainerViews(containers, ['used', 'explorer', 'scm', 'ghost'])).toEqual({
      containersWithoutViews: ['empty'],
      unknownViewTargets: ['ghost'],
    });
    expect(auditContainerViews(containers, ['used', 'empty', 'debug', 'test'])).toEqual({
      containersWithoutViews: [],
      unknownViewTargets: [],
    });
  });

  test('property: merged ids unique and byLocation partitions containers', () => {
    let seed = 49;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const locations = ['activitybar', 'panel', 'secondarySidebar'] as const;
    for (let round = 0; round < 50; round++) {
      const contributions = Array.from({ length: 4 }, (_, ext) => {
        const viewsContainers: Record<string, unknown[]> = {};
        for (let i = 0; i < 5; i++) {
          const location = locations[Math.floor(rand() * 3)] ?? 'panel';
          const id = `c${Math.floor(rand() * 6)}`;
          viewsContainers[location] = [
            ...(viewsContainers[location] ?? []),
            { id, title: `T${id}`, icon: '$(beaker)' },
          ];
        }
        return { extensionId: `pub.ext${ext}`, viewsContainers };
      });
      const registry = mergeViewsContainers(contributions);
      const ids = registry.containers.map((container) => container.id);
      expect(new Set(ids).size).toBe(ids.length);
      const partitioned = locations.flatMap((location) =>
        registry.byLocation[location].map((container) => container.id),
      );
      expect([...partitioned].sort()).toEqual([...ids].sort());
      for (const location of locations) {
        for (const container of registry.byLocation[location]) {
          expect(container.location).toBe(location);
        }
      }
    }
  });
});
