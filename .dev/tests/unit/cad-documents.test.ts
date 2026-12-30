import { describe, expect, test } from 'bun:test';
import { cadAutosaveDue } from '../../../packages/client/src/lib/cad/cad-autosave-due';
import { cadDesignFromTemplate } from '../../../packages/client/src/lib/cad/cad-design-from-template';
import { cadDesignThumbnailSvg } from '../../../packages/client/src/lib/cad/cad-design-thumbnail-svg';
import { cadProjectTree } from '../../../packages/client/src/lib/cad/cad-project-tree';
import { cadRecentDesigns } from '../../../packages/client/src/lib/cad/cad-recent-designs';
import { cadRecoveryOffer } from '../../../packages/client/src/lib/cad/cad-recovery-offer';
import { defaultCadDocumentMeta } from '../../../packages/client/src/lib/cad/default-cad-document-meta';
import {
  CAD_TEMPLATES,
  type CadLibraryEntry,
} from '../../../packages/client/src/lib/cad/documents';
import { formatCadLength } from '../../../packages/client/src/lib/cad/documents-format-cad-length';
import { normalizeCadDocumentMeta } from '../../../packages/client/src/lib/cad/normalize-cad-document-meta';
import { parseCadLength } from '../../../packages/client/src/lib/cad/parse-cad-length';
import { searchCadLibrary } from '../../../packages/client/src/lib/cad/search-cad-library';
import { validateCustomProperties } from '../../../packages/client/src/lib/cad/validate-custom-properties';

function entry(partial: Partial<CadLibraryEntry>): CadLibraryEntry {
  return {
    id: 1,
    name: 'Bracket',
    ownerId: 'user-1',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
    meta: defaultCadDocumentMeta(),
    materialId: 'aluminium-6061',
    featureCount: 3,
    thumbnailSvg: '',
    ...partial,
  };
}

describe('cad documents meta', () => {
  test('junk repair clamps and dedupes', () => {
    const meta = normalizeCadDocumentMeta({
      partNumber: 42,
      settings: { displayUnit: 'parsec', precision: 99, orientation: 'x-up', standard: 'din' },
      autosave: { enabled: 'yes', intervalMinutes: 0 },
      customProperties: [
        { name: 'Finish', kind: 'text', value: 'anodised' },
        { name: 'finish', kind: 'number', value: '1' },
        { name: '', kind: 'text', value: 'x' },
        'junk',
      ],
    });
    expect(meta.partNumber).toBe('');
    expect(meta.settings.displayUnit).toBe('mm');
    expect(meta.settings.precision).toBe(6);
    expect(meta.settings.orientation).toBe('z-up');
    expect(meta.autosave.intervalMinutes).toBe(1);
    expect(meta.customProperties).toHaveLength(1);
  });

  test('custom property validation by kind', () => {
    const errors = validateCustomProperties([
      { name: 'Mass', kind: 'number', value: 'heavy' },
      { name: 'Released', kind: 'date', value: 'not-a-date' },
      { name: 'Approved', kind: 'yes-no', value: 'maybe' },
      { name: 'Finish', kind: 'text', value: 'anything' },
      { name: 'Count', kind: 'number', value: '12' },
    ]);
    expect(errors.map((error) => error.name)).toEqual(['Mass', 'Released', 'Approved']);
  });
});

describe('cad display units', () => {
  const settings = defaultCadDocumentMeta().settings;
  test('format converts mm to display unit with precision', () => {
    expect(formatCadLength(25.4, { ...settings, displayUnit: 'in' })).toBe('1.00 in');
    expect(formatCadLength(1500, { ...settings, displayUnit: 'm', precision: 3 })).toBe('1.500 m');
    expect(formatCadLength(304.8, { ...settings, displayUnit: 'ft' })).toBe('1.00 ft');
  });

  test('fractional inches render reduced fractions', () => {
    const fractional = { ...settings, displayUnit: 'in' as const, fractionalInches: true };
    expect(formatCadLength(38.1, fractional)).toBe('1 1/2 in');
    expect(formatCadLength(12.7, fractional)).toBe('1/2 in');
    expect(formatCadLength(50.8, fractional)).toBe('2 in');
  });

  test('parse typed lengths incl fractions and unit suffixes', () => {
    expect(parseCadLength('12.5', 'mm')).toBe(12.5);
    expect(parseCadLength('3cm', 'mm')).toBe(30);
    expect(parseCadLength('1 1/2 in', 'mm')).toBeCloseTo(38.1);
    expect(parseCadLength('1/2"', 'mm')).toBeCloseTo(12.7);
    expect(parseCadLength('2', 'in')).toBeCloseTo(50.8);
    expect(parseCadLength('abc', 'mm')).toBeNull();
    expect(parseCadLength('', 'mm')).toBeNull();
  });
});

describe('cad templates', () => {
  test('every template builds a valid design with meta', () => {
    for (const template of CAD_TEMPLATES) {
      const design = cadDesignFromTemplate(template.id);
      expect(design.version).toBe(1);
      expect(design.documentMeta?.templateId).toBe(template.id);
      expect(design.features.length).toBeGreaterThan(0);
    }
  });

  test('template presets land: direct, sheet-metal, drawing, cam, electronics, inch', () => {
    expect(cadDesignFromTemplate('direct-modelling').documentMeta?.directModelling).toBe(true);
    expect(cadDesignFromTemplate('sheet-metal').sheetMetalRule?.thickness).toBe(1.5);
    expect(cadDesignFromTemplate('drawing').drawings![0]!.sheets[0]!.preset).toBe('A3');
    expect(cadDesignFromTemplate('manufacturing').camSetups![0]!.stock.kind).toBe('from-body');
    expect(cadDesignFromTemplate('electronics').electronicsLinks![0]!.outline).toHaveLength(4);
    const inch = cadDesignFromTemplate('parametric-inch');
    expect(inch.documentMeta?.settings.displayUnit).toBe('in');
    expect(inch.documentMeta?.settings.standard).toBe('asme');
    expect(cadDesignFromTemplate('nope').documentMeta?.templateId).toBe('parametric-metric');
  });
});

describe('cad library', () => {
  const pinned = entry({
    id: 1,
    name: 'Old pinned',
    meta: { ...defaultCadDocumentMeta(), pinned: true, lastOpenedAt: '2026-12-01T00:00:00Z' },
  });
  const recent = entry({
    id: 2,
    name: 'Housing',
    updatedAt: '2026-12-26T00:00:00.000Z',
    meta: {
      ...defaultCadDocumentMeta(),
      partNumber: 'HSG-100',
      project: 'Robot',
      folder: 'Enclosures',
      lastOpenedAt: '2026-12-26T00:00:00Z',
    },
  });
  const trashed = entry({
    id: 3,
    name: 'Scrap',
    meta: { ...defaultCadDocumentMeta(), trashedAt: '2026-12-25T00:00:00Z' },
  });
  const archived = entry({
    id: 4,
    name: 'Legacy',
    meta: { ...defaultCadDocumentMeta(), project: 'Old', projectArchived: true },
  });
  const all = [recent, trashed, pinned, archived];

  test('pinned first, then recent; trash and archived hidden by default', () => {
    expect(searchCadLibrary(all).map((e) => e.id)).toEqual([1, 2]);
    expect(searchCadLibrary(all, { includeTrashed: true, includeArchived: true })).toHaveLength(4);
  });

  test('search matches name, part number, material, project, owner', () => {
    expect(searchCadLibrary(all, { search: 'hsg-100' }).map((e) => e.id)).toEqual([2]);
    expect(searchCadLibrary(all, { search: 'aluminium robot' }).map((e) => e.id)).toEqual([2]);
    expect(searchCadLibrary(all, { search: 'user-1' })).toHaveLength(2);
    expect(searchCadLibrary(all, { project: 'Robot', folder: 'Enclosures' })).toHaveLength(1);
    expect(
      searchCadLibrary(all, { modifiedAfter: '2026-12-21T00:00:00Z' }).map((e) => e.id),
    ).toEqual([2]);
  });

  test('recent excludes cleared; project tree summarises', () => {
    const cleared = entry({
      id: 5,
      meta: { ...defaultCadDocumentMeta(), hiddenFromRecent: true },
    });
    expect(cadRecentDesigns([...all, cleared]).map((e) => e.id)).toEqual([1, 2]);
    const tree = cadProjectTree(all);
    expect(tree.find((p) => p.project === 'Robot')?.folders).toEqual(['Enclosures']);
    expect(tree.find((p) => p.project === 'Old')?.archived).toBe(true);
  });
});

describe('cad thumbnail, autosave, recovery', () => {
  test('thumbnail is deterministic SVG from sketch geometry', () => {
    const design = cadDesignFromTemplate('parametric-metric');
    const svg = cadDesignThumbnailSvg(design, 'Bracket <x>');
    expect(svg).toContain('<svg');
    expect(svg).toContain('polygon');
    expect(svg).toContain('Bracket &lt;x&gt;');
    expect(cadDesignThumbnailSvg({ version: 1, units: 'mm', features: [] })).toContain('<svg');
  });

  test('autosave due only when dirty, enabled and interval elapsed', () => {
    const meta = defaultCadDocumentMeta();
    expect(cadAutosaveDue(meta, null, 0, true)).toBe(true);
    expect(cadAutosaveDue(meta, 0, 60_000, true)).toBe(false);
    expect(cadAutosaveDue(meta, 0, 5 * 60_000, true)).toBe(true);
    expect(cadAutosaveDue(meta, 0, 99 * 60_000, false)).toBe(false);
    meta.autosave.enabled = false;
    expect(cadAutosaveDue(meta, null, 0, true)).toBe(false);
  });

  test('recovery offered only when snapshot is newer than save', () => {
    expect(cadRecoveryOffer(null, '2026-12-27T10:00:00Z').offer).toBe(false);
    expect(cadRecoveryOffer('2026-12-27T11:00:00Z', '2026-12-27T10:00:00Z').offer).toBe(true);
    expect(cadRecoveryOffer('2026-12-27T09:00:00Z', '2026-12-27T10:00:00Z').offer).toBe(false);
  });
});
