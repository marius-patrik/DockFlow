import { describe, expect, test } from 'bun:test';
import { defaultVectorPreferences } from '@dockflow/plugin-vector/functions/illustrator/default-vector-preferences';
import { exportEps } from '@dockflow/plugin-vector/functions/illustrator/export-eps';
import {
  createDocument,
  fillItem,
  solidPaint,
} from '../../../plugins/vector/functions/illustrator/model';
import {
  cmykForVectorExport,
  resolveVectorBlackExport,
} from '../../../plugins/vector/functions/illustrator/resolve-vector-black-export';

const prefs = (
  appearanceOfBlack: Partial<ReturnType<typeof defaultVectorPreferences>['appearanceOfBlack']>,
) => {
  const base = defaultVectorPreferences();
  return { ...base, appearanceOfBlack: { ...base.appearanceOfBlack, ...appearanceOfBlack } };
};

function cmykDocWithBlackFill() {
  const doc = createDocument('Black');
  doc.colorMode = 'cmyk';
  doc.nodes = [
    {
      kind: 'shape',
      id: 'box',
      name: 'Box',
      shape: 'rect',
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      appearance: { items: [fillItem(solidPaint('#000000'))], opacity: 1 },
      visible: true,
      locked: false,
    },
  ];
  return doc;
}

describe('vector Appearance of Black export preference (§23)', () => {
  test('stock default is accurate black, unchanged from pre-wiring export', () => {
    expect(resolveVectorBlackExport(prefs({}))).toBe('accurate');
    expect(cmykForVectorExport('#000000', 'accurate')).toEqual({ c: 0, m: 0, y: 0, k: 100 });
    expect(exportEps(cmykDocWithBlackFill())).toContain('0 0 0 1 setcmykcolor');
  });

  test('rich export remaps pure black to 60/40/40/100 in EPS', () => {
    expect(resolveVectorBlackExport(prefs({ export: 'rich' }))).toBe('rich');
    expect(cmykForVectorExport('#000', 'rich')).toEqual({ c: 60, m: 40, y: 40, k: 100 });
    expect(cmykForVectorExport('#000000', 'rich')).toEqual({ c: 60, m: 40, y: 40, k: 100 });
    const eps = exportEps(cmykDocWithBlackFill(), { blackExport: 'rich' });
    expect(eps).toContain('0.6 0.4 0.4 1 setcmykcolor');
  });

  test('near-black and other colours keep their own conversion under rich', () => {
    expect(cmykForVectorExport('#0a0a0a', 'rich').c).toBe(0);
    expect(cmykForVectorExport('#0a0a0a', 'rich').k).toBeGreaterThan(90);
    expect(cmykForVectorExport('#da291c', 'rich')).toEqual(
      cmykForVectorExport('#da291c', 'accurate'),
    );
    expect(cmykForVectorExport('not-a-colour', 'rich')).toEqual({ c: 0, m: 0, y: 0, k: 100 });
  });

  test('display choice does not leak into export resolution', () => {
    expect(resolveVectorBlackExport(prefs({ display: 'accurate' }))).toBe('accurate');
    expect(resolveVectorBlackExport(prefs({ display: 'accurate', export: 'rich' }))).toBe('rich');
  });
});
