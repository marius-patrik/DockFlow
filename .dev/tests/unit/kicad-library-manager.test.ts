import { describe, expect, test } from 'bun:test';
import { applyPcmPlan } from '../../../packages/client/src/lib/kicad/apply-pcm-plan';
import { buildCatalogue } from '../../../packages/client/src/lib/kicad/build-catalogue';
import { checkLibraryIntegrity } from '../../../packages/client/src/lib/kicad/check-library-integrity';
import { checkPcmUpdates } from '../../../packages/client/src/lib/kicad/check-pcm-updates';
import { embeddedLibraryCopy } from '../../../packages/client/src/lib/kicad/embedded-library-copy';
import { builtinEditableFootprints } from '../../../packages/client/src/lib/kicad/footprint-editor';
import { libraryEntryFromSource } from '../../../packages/client/src/lib/kicad/library-entry-from-source';
import {
  migrateLegacyFootprintLibrary,
  migrateLegacySymbolLibrary,
} from '../../../packages/client/src/lib/kicad/library-manager';
import { officialLibraryIndex } from '../../../packages/client/src/lib/kicad/official-library-index';
import { parseLibraryTable } from '../../../packages/client/src/lib/kicad/parse-library-table';
import { parsePcmRepository } from '../../../packages/client/src/lib/kicad/parse-pcm-repository';
import { planPcmOperation } from '../../../packages/client/src/lib/kicad/plan-pcm-operation';
import { recordRecent } from '../../../packages/client/src/lib/kicad/record-recent';
import { resolveLibraryTables } from '../../../packages/client/src/lib/kicad/resolve-library-tables';
import { searchCatalogue } from '../../../packages/client/src/lib/kicad/search-catalogue';
import { serializeLibraryTable } from '../../../packages/client/src/lib/kicad/serialize-library-table';
import { builtinEditableSymbols } from '../../../packages/client/src/lib/kicad/symbol-editor';
import { toggleFavourite } from '../../../packages/client/src/lib/kicad/toggle-favourite';

const SYM_TABLE = `(sym_lib_table
  (version 7)
  (lib (name "Device")(type "KiCad")(uri "\${KICAD9_SYMBOL_DIR}/Device.kicad_sym")(options "")(descr "Devices"))
  (lib (name "Mine")(type "KiCad")(uri "/home/user/Mine.kicad_sym")(options "")(descr "")(disabled yes))
)`;

describe('library tables', () => {
  test('parse + serialize round-trip incl. disabled visibility', () => {
    const entries = parseLibraryTable(SYM_TABLE, 'symbol', 'global');
    expect(entries).toHaveLength(2);
    expect(entries[0]?.nickname).toBe('Device');
    expect(entries[1]?.visible).toBe(false);
    const again = parseLibraryTable(serializeLibraryTable(entries, 'symbol'), 'symbol', 'global');
    expect(again).toEqual(entries);
    expect(() => parseLibraryTable(SYM_TABLE, 'footprint', 'global')).toThrow();
  });

  test('project table shadows global nickname', () => {
    const global = parseLibraryTable(SYM_TABLE, 'symbol', 'global');
    const project = [
      { ...global[0]!, uri: '/project/Device.kicad_sym', scope: 'project' as const },
    ];
    const { effective, shadowed } = resolveLibraryTables(global, project);
    expect(shadowed.map((entry) => entry.nickname)).toEqual(['Device']);
    expect(effective.find((entry) => entry.nickname === 'Device')?.uri).toBe(
      '/project/Device.kicad_sym',
    );
  });

  test('add from file/directory/url/git derives nickname + type', () => {
    expect(
      libraryEntryFromSource({
        source: 'file',
        uri: '/libs/My Parts.kicad_sym',
        kind: 'symbol',
        scope: 'project',
      }).nickname,
    ).toBe('My_Parts');
    expect(
      libraryEntryFromSource({
        source: 'git',
        uri: 'https://github.com/example/kicad-libs.git',
        kind: 'footprint',
        scope: 'global',
      }),
    ).toMatchObject({ nickname: 'kicad-libs', type: 'Github' });
    expect(() =>
      libraryEntryFromSource({
        source: 'url',
        uri: 'ftp://example.com/x.kicad_sym',
        kind: 'symbol',
        scope: 'global',
      }),
    ).toThrow();
  });

  test('integrity: duplicates, missing, kind mismatch', () => {
    const entries = parseLibraryTable(SYM_TABLE, 'symbol', 'global');
    const issues = checkLibraryIntegrity(
      [...entries, entries[0]!, { ...entries[0]!, nickname: 'Wrong', uri: '/x/Foo.pretty' }],
      ['/home/user/Mine.kicad_sym'],
    );
    expect(issues.some((issue) => issue.message.includes('Duplicate'))).toBe(true);
    expect(issues.some((issue) => issue.message.includes('.pretty'))).toBe(true);
    // ${KICAD9_SYMBOL_DIR} URIs are exempt; the /x/Foo.pretty URI is missing.
    expect(
      issues.filter((issue) => issue.message.includes('not found')).map((issue) => issue.nickname),
    ).toEqual(['Wrong']);
  });

  test('official index covers symbol + footprint libraries', () => {
    const index = officialLibraryIndex();
    expect(index.some((entry) => entry.nickname === 'Device' && entry.kind === 'symbol')).toBe(
      true,
    );
    expect(
      index.some((entry) => entry.nickname === 'Resistor_SMD' && entry.kind === 'footprint'),
    ).toBe(true);
  });
});

describe('catalogue search', () => {
  const usage = recordRecent(
    toggleFavourite({ favourites: [], recent: [] }, 'Device:R'),
    'Device:C',
    100,
  );
  const catalogue = buildCatalogue(builtinEditableSymbols(), builtinEditableFootprints(), usage);

  test('search across name/description/keywords with favourite boost', () => {
    const results = searchCatalogue(catalogue, 'resistor');
    expect(results[0]?.libId).toBe('Device:R');
    expect(results[0]?.favourite).toBe(true);
    expect(searchCatalogue(catalogue, '0603').length).toBeGreaterThan(0);
  });

  test('parametric field filters incl. engineering ranges', () => {
    const withValue = catalogue.map((item) =>
      item.libId === 'Device:R'
        ? { ...item, fields: { ...item.fields, Value: '4.7k', MPN: 'RC0603FR-074K7L' } }
        : item,
    );
    expect(
      searchCatalogue(withValue, '', { fields: { Value: '1k..10k' } }).map((i) => i.libId),
    ).toEqual(['Device:R']);
    expect(searchCatalogue(withValue, '', { fields: { Value: '>=10k' } })).toHaveLength(0);
    expect(
      searchCatalogue(withValue, '', { fields: { MPN: 'rc0603' } }).map((i) => i.libId),
    ).toEqual(['Device:R']);
  });

  test('kind/model/favourite filters + datasheet indicator data', () => {
    const footprints = searchCatalogue(catalogue, '', { kind: 'footprint', hasModel3d: true });
    expect(footprints.length).toBeGreaterThan(0);
    expect(footprints.every((item) => item.model3d.includes('.step'))).toBe(true);
    expect(searchCatalogue(catalogue, '', { favouritesOnly: true }).map((i) => i.libId)).toEqual([
      'Device:R',
    ]);
  });

  test('embedded copy reports missing libIds', () => {
    const { embedded, missing } = embeddedLibraryCopy(catalogue, ['Device:R', 'Nope:X']);
    expect(embedded.map((item) => item.libId)).toEqual(['Device:R']);
    expect(missing).toEqual(['Nope:X']);
  });
});

const REPO = JSON.stringify({
  packages: [
    {
      identifier: 'com.example.symbols',
      name: 'Example Symbols',
      description: 'Symbols',
      type: 'symbol',
      author: { name: 'Example' },
      license: 'CC-BY-SA-4.0',
      tags: ['symbols'],
      versions: [
        { version: '1.0.0', kicad_version: '8.0', download_url: 'https://example.com/a.zip' },
        { version: '1.1.0', kicad_version: '9.0', download_url: 'https://example.com/b.zip' },
        { version: '2.0.0', kicad_version: '10.0', download_url: 'https://example.com/c.zip' },
      ],
    },
    { identifier: 'bad', type: 'nonsense', versions: [{ version: '1' }] },
  ],
});

describe('PCM', () => {
  test('repository parse keeps metadata, drops invalid packages', () => {
    const { packages, errors } = parsePcmRepository(REPO);
    expect(packages).toHaveLength(1);
    expect(packages[0]).toMatchObject({ licence: 'CC-BY-SA-4.0', author: 'Example' });
    expect(errors).toHaveLength(1);
  });

  test('install picks newest KiCad-compatible version; update + remove', () => {
    const pkg = parsePcmRepository(REPO).packages[0]!;
    const install = planPcmOperation([], pkg, { kicadVersion: '9.0' });
    expect(install).toMatchObject({ action: 'install', toVersion: '1.1.0', compatible: true });
    const installed = applyPcmPlan([], pkg, install, 123);
    expect(installed).toEqual([
      { identifier: pkg.identifier, version: '1.1.0', type: 'symbol', installedAt: 123 },
    ]);
    expect(planPcmOperation(installed, pkg, { kicadVersion: '9.0' }).action).toBe('none');
    const older = [{ ...installed[0]!, version: '1.0.0' }];
    expect(checkPcmUpdates(older, [pkg], '9.0')).toEqual([
      {
        identifier: pkg.identifier,
        name: 'Example Symbols',
        fromVersion: '1.0.0',
        toVersion: '1.1.0',
      },
    ]);
    const remove = planPcmOperation(installed, pkg, { remove: true });
    expect(applyPcmPlan(installed, pkg, remove, 124)).toEqual([]);
    expect(planPcmOperation([], pkg, { version: '2.0.0', kicadVersion: '9.0' }).compatible).toBe(
      false,
    );
  });
});

describe('legacy migration', () => {
  test('.lib symbols: fields, pins, mil conversion', () => {
    const result = migrateLegacySymbolLibrary(
      [
        'EESchema-LIBRARY Version 2.4',
        'DEF R R 0 40 N Y 1 F N',
        'F0 "R" 0 100 50 H V C CNN',
        'F1 "R" 0 -100 50 H V C CNN',
        'F2 "Resistor_SMD:R_0603" 0 0 50 H I C CNN',
        'F3 "https://example.com/r.pdf" 0 0 50 H I C CNN',
        'DRAW',
        'X ~ 1 0 150 100 D 50 50 1 1 P',
        'X ~ 2 0 -150 100 U 50 50 1 1 P',
        'ENDDRAW',
        'ENDDEF',
      ].join('\n'),
    );
    expect(result.symbols).toHaveLength(1);
    expect(result.symbols[0]).toMatchObject({
      name: 'R',
      footprint: 'Resistor_SMD:R_0603',
      datasheet: 'https://example.com/r.pdf',
    });
    expect(result.symbols[0]?.pins[0]?.y).toBeCloseTo(3.81, 5);
  });

  test('.mod footprints: pads, drill, deci-mil conversion', () => {
    const result = migrateLegacyFootprintLibrary(
      [
        'PCBNEW-LibModule-V1',
        '$MODULE R_0603',
        'Cd Chip resistor',
        '$PAD',
        'Sh "1" R 350 400 0 0 0',
        'Dr 0 0 0',
        'Po -300 0',
        '$EndPAD',
        '$PAD',
        'Sh "2" R 350 400 0 0 0',
        'Dr 320 0 0',
        'Po 300 0',
        '$EndPAD',
        '$EndMODULE R_0603',
      ].join('\n'),
    );
    expect(result.footprints).toHaveLength(1);
    expect(result.footprints[0]?.pads).toHaveLength(2);
    expect(result.footprints[0]?.pads[0]?.x).toBeCloseTo(-0.762, 5);
    expect(result.footprints[0]?.pads[1]?.type).toBe('thru_hole');
  });
});
