import { describe, expect, test } from 'bun:test';
import { panelDensityAudit } from '../../../packages/client/src/lib/density/panel-density-audit';

describe('panelDensityAudit', () => {
  test('shared-control heights count as density-mapped, even multiline', () => {
    const [verdict] = panelDensityAudit([
      {
        path: 'Panel.tsx',
        source: '<Button\n  size="sm"\n  className="h-6 px-1"\n/>\n<Input className="h-7" />',
      },
    ]);
    expect(verdict?.mappedHeights).toBe(2);
    expect(verdict?.fixedHeights).toBe(0);
  });

  test('shared-control heights map across long handler props', () => {
    const handlers = Array.from({ length: 24 }, (_, i) => `  data-line-${i}="x"`).join('\n');
    const [verdict] = panelDensityAudit([
      { path: 'Panel.tsx', source: `<Input\n${handlers}\n  className="h-7"\n/>` },
    ]);
    expect(verdict?.mappedHeights).toBe(1);
    expect(verdict?.fixedHeights).toBe(0);
  });

  test('raw-element fixed heights count as bypasses', () => {
    const [verdict] = panelDensityAudit([
      { path: 'Panel.tsx', source: '<div className="flex h-9 items-center" />' },
    ]);
    expect(verdict?.fixedHeights).toBe(1);
  });

  test('raw select heights are mapped by the density CSS', () => {
    const [verdict] = panelDensityAudit([
      { path: 'Panel.tsx', source: '<select className="h-8 rounded-md" />' },
    ]);
    expect(verdict?.mappedHeights).toBe(1);
  });

  test('density vars and data-list-row count as aware', () => {
    const [verdict] = panelDensityAudit([
      {
        path: 'Panel.tsx',
        source:
          '<button data-list-row="sm" />\n<div style={{ height: \'var(--density-row-height)\' }} />',
      },
    ]);
    expect(verdict?.densityVars).toBe(2);
    expect(verdict?.fixedHeights).toBe(0);
  });
});
