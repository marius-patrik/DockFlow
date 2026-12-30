import { describe, expect, test } from 'bun:test';
import { fontGlyphIcon } from '@dockflow/plugin-code/functions/vscode-format/font-glyph-icon';
import { hidesExplorerArrows } from '@dockflow/plugin-code/functions/vscode-format/hides-explorer-arrows';
import { iconThemeFontFaces } from '@dockflow/plugin-code/functions/vscode-format/icon-theme-font-faces';
import { parseVsCodeIconTheme } from '@dockflow/plugin-code/functions/vscode-format/parse-vscode-icon-theme';
import { serializeVsCodeFileIconTheme } from '@dockflow/plugin-code/functions/vscode-format/serialize-vscode-file-icon-theme';
import { serializeVsCodeProductIconTheme } from '@dockflow/plugin-code/functions/vscode-format/serialize-vscode-product-icon-theme';
import { resolveFileIconMapping } from '@/lib/icon-pack/resolve-file-icon-mapping';
import { unzipFiles } from '@/lib/unzip-files';
import { fontGlyphIcon } from '@/lib/vscode-format/font-glyph-icon';
import { hidesExplorerArrows } from '@/lib/vscode-format/hides-explorer-arrows';
import { iconThemeFontFaces } from '@/lib/vscode-format/icon-theme-font-faces';
import { parseVsCodeIconTheme } from '@/lib/vscode-format/parse-vscode-icon-theme';
import { serializeVsCodeFileIconTheme } from '@/lib/vscode-format/serialize-vscode-file-icon-theme';
import { serializeVsCodeProductIconTheme } from '@/lib/vscode-format/serialize-vscode-product-icon-theme';
import { zipFiles } from '@/lib/zip-files';

const svg = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${body}</svg>`;

const fileTheme = {
  name: 'Fixture',
  iconDefinitions: {
    _ts: { iconPath: './icons/ts.svg' },
    _dts: { iconPath: './icons/dts.svg' },
    _json: { iconPath: './icons/json.svg' },
    _glyph: { fontCharacter: '\\E001', fontColor: '#519aba', fontId: 'seti' },
    _missing: { iconPath: './icons/missing.svg' },
  },
  fonts: [{ id: 'seti', src: [{ path: './seti.woff', format: 'woff' }] }],
  file: '_json',
  rootFolder: '_json',
  fileExtensions: { ts: '_ts', 'd.ts': '_dts', xyz: '_missing' },
  fileNames: { 'package.json': '_json', 'packages/client/package.json': '_ts' },
  languageIds: { typescript: '_ts' },
  folderNames: { src: '_ts' },
  rootFolderNames: { repo: '_json' },
  hidesExplorerArrows: true,
  light: { fileExtensions: { ts: '_json' } },
  highContrast: { file: '_ts' },
  someFutureKey: { nested: [1, 2, 3] },
};

const assets = [
  { name: 'icons/ts.svg', text: svg('<path d="M1 1"/>') },
  { name: 'icons/dts.svg', text: svg('<path d="M2 2"/>') },
  { name: 'icons/json.svg', text: svg('<path d="M3 3"/>') },
];

describe('VS Code icon theme documents (vscode-format-extended §1–§2)', () => {
  test('file theme import: every table maps, unknown/glyph/missing preserved', () => {
    const theme = parseVsCodeIconTheme(fileTheme, 'fixture.json', assets);
    expect(theme.kind).toBe('file');
    expect(theme.fileMappings.ts).toEqual({ icon: 'custom:ts' });
    expect(theme.fileMappings['d.ts']).toEqual({ icon: 'custom:dts' });
    expect(theme.fileMappings['package.json']).toEqual({ icon: 'custom:json' });
    expect(theme.fileMappings['language:typescript']).toEqual({ icon: 'custom:ts' });
    expect(theme.fileMappings['folder:src']).toEqual({ icon: 'custom:ts' });
    expect(theme.fileMappings['root-folder:repo']).toEqual({ icon: 'custom:json' });
    expect(theme.fileMappings['root-folder']).toEqual({ icon: 'custom:json' });
    expect(theme.fileMappings['light:ts']).toEqual({ icon: 'custom:json' });
    expect(theme.fileMappings['highcontrast:file']).toEqual({ icon: 'custom:ts' });
    expect(theme.fileMappings.xyz).toBeUndefined();
    expect(theme.missingAssets).toEqual(['./icons/missing.svg']);
    expect(theme.preserved.some((entry) => entry.includes('font glyph'))).toBe(true);
    expect(theme.preserved.some((entry) => entry.includes('hidesExplorerArrows'))).toBe(true);
    expect(theme.document).toEqual(fileTheme);
  });

  test('file theme export: round-trip keeps tables, unknown keys and glyphs', () => {
    const theme = parseVsCodeIconTheme(fileTheme, 'fixture.json', assets);
    const exported = serializeVsCodeFileIconTheme({
      customIcons: theme.icons,
      fileIconMappings: Object.fromEntries(
        Object.entries(theme.fileMappings).map(([key, mapping]) => [key, mapping.icon]),
      ),
      preserved: theme.document,
    });
    const doc = exported.document;
    expect(doc.someFutureKey).toEqual({ nested: [1, 2, 3] });
    expect(doc.hidesExplorerArrows).toBe(true);
    expect(doc.fonts).toEqual(fileTheme.fonts);
    expect((doc.iconDefinitions as Record<string, unknown>)._glyph).toEqual(
      fileTheme.iconDefinitions._glyph,
    );
    expect(doc.languageIds).toEqual({ typescript: 'ts' });
    expect(doc.fileExtensions).toEqual({ ts: 'ts', 'd.ts': 'dts' });
    expect(doc.fileNames).toEqual({
      'package.json': 'json',
      'packages/client/package.json': 'ts',
    });
    expect(doc.light).toEqual({ fileExtensions: { ts: 'json' } });
    expect(doc.highContrast).toEqual({ file: 'ts' });
    expect(exported.assets.map((asset) => asset.path).sort()).toEqual([
      'icons/dts.svg',
      'icons/json.svg',
      'icons/ts.svg',
    ]);
    // Export → import is identity on mappings, even without asset files
    // (dockflow.svgDefinitions carries the art inline).
    const reimported = parseVsCodeIconTheme(doc, 'exported.json', []);
    expect(reimported.fileMappings).toEqual(theme.fileMappings);
    expect(reimported.icons.map((icon) => icon.id).sort()).toEqual(
      theme.icons.map((icon) => icon.id).sort(),
    );
  });

  test('dockflow-only mappings ride in the extension object and return', () => {
    const exported = serializeVsCodeFileIconTheme({
      customIcons: [{ id: 'a', name: 'A', svg: svg('<path d="M0 0"/>') }],
      fileIconMappings: {
        ts: 'custom:a',
        md: 'brand:markdown',
        rs: { icon: 'custom:a', color: '#dea584' },
      },
    });
    expect(exported.dockflowOnly).toEqual(['md', 'rs']);
    const reimported = parseVsCodeIconTheme(exported.document, 'x.json', []);
    expect(reimported.fileMappings.ts).toEqual({ icon: 'custom:a' });
    expect(reimported.fileMappings.md).toEqual({ icon: 'brand:markdown' });
  });

  test('product theme: panel mappings and preserved glyph definitions', () => {
    const codicons = {
      name: 'Codicons',
      fonts: [{ id: 'codicon', src: [{ path: './codicon.ttf', format: 'truetype' }] }],
      iconDefinitions: {
        files: { fontCharacter: '\\ea83', fontId: 'codicon' },
        'settings-gear': { fontCharacter: '\\ea76', fontId: 'codicon' },
      },
    };
    const theme = parseVsCodeIconTheme(codicons, 'codicons.json', []);
    expect(theme.kind).toBe('product');
    expect(theme.icons).toEqual([]);
    expect(theme.preserved).toHaveLength(3);
    const exported = serializeVsCodeProductIconTheme({
      customIcons: [{ id: 'mine', name: 'Mine', svg: svg('<path d="M0 0"/>') }],
      panelIconMappings: { files: 'custom:mine', git: 'brand:git' },
      preserved: theme.document,
    });
    expect(exported.dockflowOnly).toEqual(['git']);
    const definitions = exported.document.iconDefinitions as Record<string, unknown>;
    expect(definitions.files).toEqual(codicons.iconDefinitions.files);
    expect(definitions.mine).toEqual({ iconPath: './icons/mine.svg' });
    const reimported = parseVsCodeIconTheme(exported.document, 'x.json', []);
    expect(reimported.panelMappings.files).toEqual({ icon: 'custom:mine' });
    expect(reimported.panelMappings.git).toEqual({ icon: 'brand:git' });
  });

  test('product export generates a WOFF glyph font from SVG definitions (D2)', async () => {
    const exported = serializeVsCodeProductIconTheme({
      customIcons: [
        { id: 'box', name: 'Box', svg: svg('<path d="M2 2h12v12H2z"/>') },
        {
          id: 'check',
          name: 'Check',
          svg: svg(
            '<path d="M13 4 6 11 3 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
          ),
        },
        {
          id: 'grad',
          name: 'Grad',
          svg: svg('<rect x="2" y="2" width="12" height="12" fill="url(#g)"/>'),
        },
      ],
      panelIconMappings: { files: 'custom:box' },
    });
    const definitions = exported.document.iconDefinitions as Record<string, unknown>;
    // Deterministic PUA codepoints in sorted id order; the gradient
    // icon cannot become a single-colour glyph and stays SVG-only.
    expect(definitions.box).toEqual({ fontCharacter: '\\E000', fontId: 'dockflow' });
    expect(definitions.check).toEqual({ fontCharacter: '\\E001', fontId: 'dockflow' });
    expect(definitions.grad).toEqual({ iconPath: './icons/grad.svg' });
    expect(exported.warnings).toEqual([
      'grad: gradient/pattern paint cannot become a glyph; exported as SVG only',
    ]);
    expect(exported.document.fonts).toEqual([
      {
        id: 'dockflow',
        src: [{ path: './dockflow.woff', format: 'woff' }],
        weight: 'normal',
        style: 'normal',
        size: '100%',
      },
    ]);
    const woffAsset = exported.assets.find((asset) => asset.path === 'dockflow.woff');
    if (!woffAsset) throw new Error('dockflow.woff asset');
    const woff = Uint8Array.from(atob(woffAsset.text.split(',')[1] ?? ''), (c) => c.charCodeAt(0));
    expect(String.fromCharCode(...woff.slice(0, 4))).toBe('wOFF');
    const view = new DataView(woff.buffer, woff.byteOffset, woff.byteLength);
    expect(view.getUint32(8)).toBe(woff.length);
    const tags: string[] = [];
    for (let i = 0; i < view.getUint16(12); i++) {
      tags.push(String.fromCharCode(...woff.slice(44 + i * 20, 48 + i * 20)));
    }
    expect(tags).toContain('glyf');
    expect(tags).toContain('cmap');
    // The font is structurally loadable, not just tagged: cmap
    // format 4 maps exactly the exported PUA codepoints, and every
    // mapped glyph has a non-empty outline in glyf (loca spans),
    // while glyph 0 (.notdef) stays empty.
    const table = (tag: string) => {
      const index = tags.indexOf(tag);
      const base = 44 + index * 20;
      return { offset: view.getUint32(base + 4), length: view.getUint32(base + 8) };
    };
    const cmap = table('cmap');
    const cmapSub = cmap.offset + view.getUint32(cmap.offset + 8);
    expect(view.getUint16(cmapSub)).toBe(4);
    const segCount = view.getUint16(cmapSub + 6) / 2;
    const endCodes = Array.from({ length: segCount }, (_, i) =>
      view.getUint16(cmapSub + 14 + i * 2),
    );
    expect(endCodes).toEqual([0xe000, 0xe001, 0xffff]);
    const maxp = table('maxp');
    expect(view.getUint16(maxp.offset + 4)).toBe(3);
    const head = table('head');
    const loca = table('loca');
    const glyf = table('glyf');
    const shortLoca = view.getInt16(head.offset + 50) === 0;
    const locaOffsets = Array.from({ length: 4 }, (_, i) =>
      shortLoca ? view.getUint16(loca.offset + i * 2) * 2 : view.getUint32(loca.offset + i * 4),
    );
    expect(locaOffsets[0]).toBe(0);
    expect(locaOffsets[1]).toBe(0);
    expect(locaOffsets[2]).toBeGreaterThan(0);
    expect(locaOffsets[3]).toBeGreaterThan(locaOffsets[2] ?? 0);
    expect(locaOffsets[3]).toBeLessThanOrEqual(glyf.length);
    // Each mapped glyph declares at least one contour.
    expect(view.getInt16(glyf.offset + (locaOffsets[1] ?? 0))).toBeGreaterThan(0);
    expect(view.getInt16(glyf.offset + (locaOffsets[2] ?? 0))).toBeGreaterThan(0);
    // Deterministic bytes, and the zip carries the real font file.
    const again = serializeVsCodeProductIconTheme({
      customIcons: [
        { id: 'box', name: 'Box', svg: svg('<path d="M2 2h12v12H2z"/>') },
        {
          id: 'check',
          name: 'Check',
          svg: svg(
            '<path d="M13 4 6 11 3 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
          ),
        },
      ],
      panelIconMappings: {},
    });
    expect(again.assets.find((asset) => asset.path === 'dockflow.woff')?.text).toBe(woffAsset.text);
    const files: Record<string, string> = {
      'dockflow-product-icon-theme.json': JSON.stringify(exported.document),
    };
    for (const asset of exported.assets) files[asset.path] = asset.text;
    const roundTripped = await unzipFiles(zipFiles(files));
    expect(roundTripped['dockflow.woff']).toBe(woffAsset.text);
    // Re-import: the rich SVG form wins in Dockflow, mappings return.
    const reimported = parseVsCodeIconTheme(exported.document, 'x.json', [
      { name: 'dockflow.woff', text: woffAsset.text },
    ]);
    expect(reimported.icons.find((icon) => icon.id === 'box')?.svg).toContain('M2 2h12v12H2z');
    expect(reimported.panelMappings.files).toEqual({ icon: 'custom:box' });
  });

  test('resolution: filename, longest extension, language, variant fallthrough', () => {
    const mappings = {
      ts: { icon: 'custom:ts' },
      'd.ts': { icon: 'custom:dts' },
      'package.json': { icon: 'custom:json' },
      'packages/client/package.json': { icon: 'custom:client-json' },
      'language:typescript': { icon: 'custom:lang' },
      'light:ts': { icon: 'custom:ts-light' },
      file: { icon: 'custom:file' },
    };
    expect(resolveFileIconMapping(mappings, 'a.d.ts')?.icon).toBe('custom:dts');
    expect(resolveFileIconMapping(mappings, 'a.ts')?.icon).toBe('custom:ts');
    expect(resolveFileIconMapping(mappings, 'a.ts', { variant: 'light' })?.icon).toBe(
      'custom:ts-light',
    );
    expect(resolveFileIconMapping(mappings, 'a.d.ts', { variant: 'light' })?.icon).toBe(
      'custom:dts',
    );
    expect(
      resolveFileIconMapping(mappings, 'package.json', {
        path: 'packages/client/package.json',
      })?.icon,
    ).toBe('custom:client-json');
    expect(resolveFileIconMapping(mappings, 'noext', { languageId: 'typescript' })?.icon).toBe(
      'custom:lang',
    );
    expect(resolveFileIconMapping(mappings, 'noext')?.icon).toBe('custom:file');
    expect(resolveFileIconMapping(mappings, 'noext', { includeGeneric: false })).toBeUndefined();
  });

  test('seeded round-trip: generated themes survive import → export → import', () => {
    let seed = 42;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let round = 0; round < 25; round++) {
      const definitions: Record<string, { iconPath: string }> = {};
      const extensions: Record<string, string> = {};
      const files: { name: string; text: string }[] = [];
      const count = 1 + Math.floor(rand() * 8);
      for (let i = 0; i < count; i++) {
        definitions[`_icon${i}`] = { iconPath: `./icons/icon${i}.svg` };
        extensions[`ext${i}`] = `_icon${i}`;
        files.push({ name: `icons/icon${i}.svg`, text: svg(`<path d="M${i} ${i}"/>`) });
      }
      const doc = { iconDefinitions: definitions, fileExtensions: extensions };
      const theme = parseVsCodeIconTheme(doc, 'gen.json', files);
      const exported = serializeVsCodeFileIconTheme({
        customIcons: theme.icons,
        fileIconMappings: Object.fromEntries(
          Object.entries(theme.fileMappings).map(([key, m]) => [key, m.icon]),
        ),
        preserved: theme.document,
      });
      const reimported = parseVsCodeIconTheme(exported.document, 'gen.json', []);
      expect(reimported.fileMappings).toEqual(theme.fileMappings);
      expect(Object.keys(exported.document.fileExtensions as object).sort()).toEqual(
        Object.keys(extensions).sort(),
      );
    }
  });
  test('font glyphs render when the theme font file is selected (PLAN 29)', () => {
    const fontUri = 'data:font/woff;base64,d09GRg==';
    const theme = parseVsCodeIconTheme(fileTheme, 'fixture.json', [
      ...assets,
      { name: 'seti.woff', text: fontUri },
    ]);
    const glyph = theme.icons.find((icon) => icon.id === 'glyph');
    expect(glyph?.svg).toContain('font-family="\'dockflow-vscode-seti\'"');
    expect(glyph?.svg).toContain('&#xe001;');
    expect(glyph?.svg).toContain('fill="#519aba"');
    expect(theme.preserved.some((entry) => entry.includes('font glyph'))).toBe(false);
    // The font is stored once in the preserved document and registers
    // as a font face; re-import without the font file still renders.
    const faces = iconThemeFontFaces({ file: theme.document });
    expect(faces).toEqual([
      { family: 'dockflow-vscode-seti', dataUri: fontUri, weight: 'normal', style: 'normal' },
    ]);
    const reimported = parseVsCodeIconTheme(theme.document, 'fixture.json', assets);
    expect(reimported.icons.some((icon) => icon.id === 'glyph')).toBe(true);
  });

  test('glyph icon builder and hidesExplorerArrows are junk-tolerant', () => {
    expect(fontGlyphIcon({ fontCharacter: '\\ea83', fontId: 'codicon' })).toContain('&#xea83;');
    expect(fontGlyphIcon({ fontCharacter: 'ab', fontId: 'codicon' })).toBeNull();
    expect(
      fontGlyphIcon({ fontCharacter: 'x', fontId: 'f', fontColor: 'red;evil', fontSize: '150%' }),
    ).toContain('fill="currentColor"');
    expect(hidesExplorerArrows({ file: { hidesExplorerArrows: true } })).toBe(true);
    expect(hidesExplorerArrows({ file: { hidesExplorerArrows: false } })).toBe(false);
    expect(hidesExplorerArrows(null)).toBe(false);
    expect(
      iconThemeFontFaces({
        file: { dockflow: { fontFaces: { x: 'data:text/html;base64,AA==' } } },
      }),
    ).toEqual([]);
  });
});
