import { describe, expect, test } from 'bun:test';
import { buildIconPack } from '@/lib/icon-pack/build-icon-pack';
import { mergeIconPack } from '@/lib/icon-pack/merge-icon-pack';
import { parseIconPack } from '@/lib/icon-pack/parse-icon-pack';
import { resolveFolderIconMapping } from '@/lib/icon-pack/resolve-folder-icon-mapping';

const svg = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${body}</svg>`;

describe('icon pack (STYLING-ENGINE §F)', () => {
  test('native pack: slugify, dedupe, sanitise, junk dropped', () => {
    const pack = parseIconPack([
      {
        name: 'mine.json',
        text: JSON.stringify({
          format: 'dockflow-icon-pack',
          version: 1,
          label: 'Mine',
          icons: [
            { id: 'Rust File!', name: 'Rust', svg: svg('<path d="M1 1h2" onclick="x()"/>') },
            { id: 'rust-file', name: 'Rust 2', svg: svg('<circle r="2"/>') },
            { id: 'broken', svg: 'not svg' },
            { id: 42, svg: svg('<rect/>') },
          ],
          panelMappings: { Files: 'custom:rust-file', junk: 7 },
          fileMappings: {
            RS: { icon: 'custom:rust-file', color: '#dea584' },
            'folder:Src': 'custom:rust-file',
          },
        }),
      },
    ]);
    expect(pack?.source).toBe('dockflow');
    expect(pack?.label).toBe('Mine');
    expect(pack?.icons).toHaveLength(1);
    expect(pack?.icons[0]?.name).toBe('Rust 2');
    expect(pack?.panelMappings).toEqual({ files: { icon: 'custom:rust-file' } });
    expect(pack?.fileMappings.rs).toEqual({ icon: 'custom:rust-file', color: '#dea584' });
    expect(pack?.fileMappings['folder:src']).toEqual({ icon: 'custom:rust-file' });
    expect(pack?.skipped.some((entry) => entry.includes('broken'))).toBe(true);
  });

  test('native pack: scripts never survive sanitising', () => {
    const pack = parseIconPack([
      {
        name: 'evil.json',
        text: JSON.stringify({
          format: 'dockflow-icon-pack',
          icons: [{ id: 'x', svg: svg('<script>alert(1)</script><path d="M0 0"/>') }],
        }),
      },
    ]);
    expect(pack?.icons[0]?.svg.match(/<\w+/g)).toEqual(['<svg', '<path']);
    expect(pack?.icons[0]?.svg).toContain('<path');
  });

  test('VS Code file theme (Seti shape): extensions, names, folders, generic', () => {
    const pack = parseIconPack([
      {
        name: 'seti.json',
        text: JSON.stringify({
          iconDefinitions: {
            _typescript: { iconPath: './icons/typescript.svg' },
            _json: { iconPath: './icons/json.svg' },
            _folder: { iconPath: './icons/folder.svg' },
            _folder_open: { iconPath: './icons/folder-open.svg' },
            _src: { iconPath: './icons/src.svg' },
            _file: { iconPath: './icons/file.svg' },
            _missing: { iconPath: './icons/missing.svg' },
          },
          fileExtensions: { ts: '_typescript', '.mts': '_typescript', xyz: '_missing' },
          fileNames: { 'package.json': '_json' },
          folderNames: { src: '_src' },
          folderNamesExpanded: { src: '_folder_open' },
          file: '_file',
          folder: '_folder',
          folderExpanded: '_folder_open',
          languageIds: { typescript: '_typescript' },
          light: { fileExtensions: { ts: '_json' } },
        }),
      },
      { name: 'icons/typescript.svg', text: svg('<path d="M1 1"/>') },
      { name: 'json.svg', text: svg('<path d="M2 2"/>') },
      { name: 'folder.svg', text: svg('<path d="M3 3"/>') },
      { name: 'folder-open.svg', text: svg('<path d="M4 4"/>') },
      { name: 'src.svg', text: svg('<path d="M5 5"/>') },
      { name: 'file.svg', text: svg('<path d="M6 6"/>') },
    ]);
    expect(pack?.source).toBe('vscode-file');
    expect(pack?.icons.map((icon) => icon.id).sort()).toEqual([
      'file',
      'folder',
      'folder-open',
      'json',
      'src',
      'typescript',
    ]);
    expect(pack?.fileMappings.ts).toEqual({ icon: 'custom:typescript' });
    expect(pack?.fileMappings.mts).toEqual({ icon: 'custom:typescript' });
    expect(pack?.fileMappings.xyz).toBeUndefined();
    expect(pack?.fileMappings['package.json']).toEqual({ icon: 'custom:json' });
    expect(pack?.fileMappings['folder:src']).toEqual({ icon: 'custom:src' });
    expect(pack?.fileMappings['folder-open:src']).toEqual({ icon: 'custom:folder-open' });
    expect(pack?.fileMappings.file).toEqual({ icon: 'custom:file' });
    expect(pack?.fileMappings.folder).toEqual({ icon: 'custom:folder' });
    expect(pack?.fileMappings['folder-open']).toEqual({ icon: 'custom:folder-open' });
    expect(pack?.skipped.some((entry) => entry.includes('_missing'))).toBe(true);
    expect(pack?.fileMappings['language:typescript']).toEqual({
      icon: 'custom:typescript',
    });
    expect(pack?.fileMappings['light:ts']).toEqual({ icon: 'custom:json' });
    expect(pack?.missingAssets).toEqual(['./icons/missing.svg']);
    expect(pack?.document?.languageIds).toEqual({ typescript: '_typescript' });
  });

  test('VS Code product theme: panel aliases, font glyphs preserved', () => {
    const pack = parseIconPack([
      {
        name: 'codicons.json',
        text: JSON.stringify({
          name: 'Codicons',
          iconDefinitions: {
            files: { iconPath: './files.svg' },
            'source-control': { iconPath: './scm.svg' },
            'settings-gear': { fontCharacter: '\\ea76' },
            'some-unknown': { iconPath: './unknown.svg' },
          },
        }),
      },
      { name: 'files.svg', text: svg('<path d="M1 1"/>') },
      { name: 'scm.svg', text: svg('<path d="M2 2"/>') },
      { name: 'unknown.svg', text: svg('<path d="M3 3"/>') },
    ]);
    expect(pack?.source).toBe('vscode-product');
    expect(pack?.label).toBe('Codicons');
    expect(pack?.panelMappings.files).toEqual({ icon: 'custom:files' });
    expect(pack?.panelMappings.git).toEqual({ icon: 'custom:source-control' });
    expect(pack?.panelMappings.settings).toBeUndefined();
    expect(pack?.icons.some((icon) => icon.id === 'some-unknown')).toBe(true);
    expect(pack?.preserved?.some((entry) => entry.includes('font glyph'))).toBe(true);
  });

  test('unrecognisable selections return null', () => {
    expect(parseIconPack([{ name: 'a.json', text: '{"hello":1}' }])).toBeNull();
    expect(parseIconPack([{ name: 'a.json', text: 'not json' }])).toBeNull();
    expect(parseIconPack([{ name: 'a.svg', text: svg('<path/>') }])).toBeNull();
    expect(parseIconPack([])).toBeNull();
  });

  test('merge replaces by id/key and keeps everything else', () => {
    const pack = parseIconPack([
      {
        name: 'p.json',
        text: JSON.stringify({
          format: 'dockflow-icon-pack',
          icons: [{ id: 'a', name: 'A2', svg: svg('<circle r="1"/>') }],
          panelMappings: { files: 'custom:a' },
          fileMappings: { ts: { icon: 'custom:a', color: '#fff' } },
        }),
      },
    ]);
    if (!pack) throw new Error('pack did not parse');
    const patch = mergeIconPack(
      {
        customIcons: [
          { id: 'a', name: 'A1', svg: svg('<rect/>') },
          { id: 'b', name: 'B', svg: svg('<rect/>') },
          { junk: true },
        ],
        panelIconMappings: { git: 'brand:git', files: 'custom:b' },
        fileIconMappings: { md: 'brand:markdown', ts: 'brand:typescript' },
      },
      pack,
    );
    expect(patch['appearance.customIcons'].map((icon) => icon.id)).toEqual(['a', 'b']);
    expect(patch['appearance.customIcons'][0]?.name).toBe('A2');
    expect(patch['appearance.panelIconMappings']).toEqual({
      git: 'brand:git',
      files: 'custom:a',
    });
    expect(patch['appearance.fileIconMappings']).toEqual({
      md: 'brand:markdown',
      ts: { icon: 'custom:a', color: '#fff' },
    });
  });

  test('export → import round-trips', () => {
    const document = buildIconPack({
      customIcons: [{ id: 'a', name: 'A', svg: svg('<path d="M0 0"/>') }],
      panelIconMappings: { files: 'custom:a' },
      fileIconMappings: { 'folder:src': { icon: 'custom:a', color: '#123456' } },
      label: 'Round trip',
    });
    const pack = parseIconPack([{ name: 'pack.json', text: JSON.stringify(document) }]);
    expect(pack?.label).toBe('Round trip');
    expect(pack?.icons).toEqual(document.icons);
    expect(pack?.panelMappings).toEqual({ files: { icon: 'custom:a' } });
    expect(pack?.fileMappings['folder:src']).toEqual({ icon: 'custom:a', color: '#123456' });
  });

  test('folder resolution: per-name beats generic, open falls back to closed art', () => {
    const mappings = {
      folder: { icon: 'custom:folder' },
      'folder-open': { icon: 'custom:folder-open' },
      'folder:src': { icon: 'custom:src' },
      'folder-open:docs': { icon: 'custom:docs-open' },
    };
    expect(resolveFolderIconMapping(mappings, 'src', false)?.icon).toBe('custom:src');
    expect(resolveFolderIconMapping(mappings, 'SRC', true)?.icon).toBe('custom:src');
    expect(resolveFolderIconMapping(mappings, 'docs', true)?.icon).toBe('custom:docs-open');
    expect(resolveFolderIconMapping(mappings, 'docs', false)?.icon).toBe('custom:folder');
    expect(resolveFolderIconMapping(mappings, 'other', true)?.icon).toBe('custom:folder-open');
    expect(resolveFolderIconMapping(mappings, undefined, false)?.icon).toBe('custom:folder');
    expect(resolveFolderIconMapping({}, 'src', true)).toBeUndefined();
  });
});
