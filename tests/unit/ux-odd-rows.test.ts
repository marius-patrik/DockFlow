import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { geometryPasses } from '../../scripts/geometry-probe-headless';
import { measureAlignment } from '../../src/lib/geometry-probe/measure-alignment';
import { PANEL_STATE_KINDS } from '../../src/lib/panel-states/panel-state-kinds';
import { stateSurfaceFor } from '../../src/lib/panel-states/state-surface-for';

const root = path.resolve(import.meta.dir, '../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

let cachedWalk: string[] | null = null;
function walk(dir: string, top = true): string[] {
  if (top && cachedWalk) return cachedWalk;
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'hairline' || entry.name === 'react-bits') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, false));
    else if (/\.(tsx|css)$/.test(entry.name)) out.push(full);
  }
  if (top) cachedWalk = out;
  return out;
}

describe('UX rows 17/19/21 mechanisms', () => {
  test('state matrix is total and gallery renders every kind', () => {
    const gallery = read('src/components/panel-states/PanelStateGallery.tsx');
    for (const kind of PANEL_STATE_KINDS) {
      expect(stateSurfaceFor(kind).surface.length).toBeGreaterThan(0);
      expect(gallery).toContain(kind === 'signed-out' ? "'signed-out'" : kind);
    }
    expect(read('src/components/HelpCenterDialog.tsx')).toContain('PanelStateGallery');
  });

  test('every PanelEmpty site teaches with a primary action', () => {
    const sites: string[] = [];
    for (const file of walk(path.join(root, 'src'))) {
      const text = readFileSync(file, 'utf8');
      let index = text.indexOf('<PanelEmpty');
      while (index >= 0) {
        const snippet = text.slice(index, index + 1200);
        if (!snippet.includes('primary=')) sites.push(`${file}: ${snippet.slice(0, 80)}`);
        index = text.indexOf('<PanelEmpty', index + 1);
      }
    }
    expect(sites).toEqual([]);
    expect(read('src/components/PanelStates.tsx')).toContain('primary: EmptyStateActionModel');
  });

  test('loading delegates to layout skeletons; conflict chooser is shared', () => {
    expect(read('src/components/PanelStates.tsx')).toContain(
      '<PanelSkeleton layout={layout} stage={stage ?? text} onCancel={onCancel} />',
    );
    expect(read('src/components/SyncStatusElement.tsx')).toContain('<ConflictChooser');
    expect(read('src/components/editor-external-change-banner.tsx')).toContain('onKeepBoth');
    expect(read('src/components/GitHubBrowser/use-github-browser.tsx')).toContain('cancelClone');
  });

  test('geometry matrix covers profiles, densities and placements', () => {
    const passes = geometryPasses(['dockflow', 'macos'], true);
    const ids = passes.map((pass) => pass.id);
    expect(ids).toContain('dockflow-density-compact');
    expect(ids).toContain('dockflow-density-spacious');
    expect(ids).toContain('dockflow-placement-dock-floating');
    expect(ids).toContain('dockflow-placement-hidden');
    expect(ids).toContain('signed-in');
    const densitySeed = JSON.parse(
      passes.find((pass) => pass.id === 'dockflow-density-compact')?.seed ?? '{}',
    ) as { values: Record<string, unknown> };
    expect(densitySeed.values['appearance.density']).toBe('compact');
  });

  test('alignment measurement fails a visibly off-centre bar', () => {
    const rect = (id: string, top: number) => ({
      id,
      label: id,
      left: 0,
      top,
      right: 40,
      bottom: top + 24,
    });
    const measurements = measureAlignment({
      spacing: 4,
      mainGap: 4,
      viewport: { width: 800, height: 600 },
      regions: [
        {
          id: 'titlebar',
          label: 'titlebar',
          axis: 'x',
          rect: { id: 't', label: 't', left: 0, top: 0, right: 800, bottom: 40 },
          elements: [rect('a', 8), rect('b', 8), rect('c', 16)],
        },
      ],
    });
    expect(measurements[0]?.status).toBe('fail');
  });

  test('radius and hairline tokens own nested surfaces; no px radius outside vendor', () => {
    const foundations = read('src/ux-foundations.css');
    expect(foundations).toContain('border-radius: var(--radius-inner-lg)');
    expect(foundations).toContain('border-radius: var(--radius-inner-xl)');
    const offenders: string[] = [];
    for (const file of walk(path.join(root, 'src'))) {
      const text = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      if (/rounded-\[[0-9.]+px\]/.test(text)) offenders.push(file);
      if (file.endsWith('.css') && /border(?:-top|-bottom|-left|-right)?: 1px/.test(text))
        offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });

  test('scrollbars overlay quietly with native edge fades', () => {
    const css = read('src/scrollbars.css');
    expect(css).toContain('scrollbar-gutter: stable');
    expect(css).toContain('background-attachment: local, local, scroll, scroll');
    expect(css).toContain('::-webkit-scrollbar-track');
  });
});
