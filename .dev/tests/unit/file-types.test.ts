import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { DOCUMENT_FORMATS, readableFormats } from '@/lib/document/file-formats';
import {
  acceptForPanel,
  DOCUMENT_FILE_EXTENSIONS,
  FILE_TYPE_FAMILIES,
  ILLUSTRATOR_EXTENSIONS,
  IMAGE_EXTENSIONS,
  MUSIC_FILE_EXTENSIONS,
  routeForPath,
  VIDEO_FILE_EXTENSIONS,
} from '@/lib/file-types';
import { AUDIO_FILE_EXTENSIONS } from '@/lib/music-formats';
import { VIDEO_EXTENSIONS } from '@/lib/video-library';

describe('canonical file-type registry (#1818)', () => {
  test('advertised readable document formats are exactly the openable set', () => {
    const advertised = readableFormats().flatMap((format) => format.extensions);
    expect([...DOCUMENT_FILE_EXTENSIONS].sort()).toEqual([...new Set(advertised)].sort());
    // The formerly advertised-but-unopenable family now routes.
    for (const ext of ['docm', 'dotx', 'dotm']) {
      expect(routeForPath(`report.${ext}`)).toBe('document');
    }
    // De-advertised formats say read:'none' and open as code.
    for (const id of ['xml', 'doc', 'rtf', 'mhtml', 'xps', 'wpd', 'wps']) {
      expect(DOCUMENT_FORMATS.find((format) => format.id === id)?.read).toBe('none');
      expect(routeForPath(`file.${id}`)).toBe('editor');
    }
  });

  test('server document extension set mirrors the registry', () => {
    const source = readFileSync('packages/server/src/document/shared-parts/part-01.ts', 'utf8');
    const block = /DOCUMENT_EXTENSIONS = new Set\(\[([^\]]+)\]\)/.exec(source)?.[1] ?? '';
    const serverSet = [...block.matchAll(/'([^']+)'/g)].map((match) => match[1]!);
    expect(serverSet.sort()).toEqual([...DOCUMENT_FILE_EXTENSIONS].sort());
    const binary = /BINARY_EXTENSIONS = new Set\(\[([^\]]+)\]\)/.exec(source)?.[1] ?? '';
    expect([...binary.matchAll(/'([^']+)'/g)].map((match) => match[1]!).sort()).toEqual([
      'docm',
      'docx',
      'dotm',
      'dotx',
      'odt',
      'pdf',
    ]);
  });

  test('illustrator extensions route to the Vector panel', () => {
    expect([...ILLUSTRATOR_EXTENSIONS]).toEqual(['ai', 'ait', 'svg', 'svgz', 'eps', 'dxf', 'dwg']);
    for (const ext of ILLUSTRATOR_EXTENSIONS) {
      expect(routeForPath(`artwork.${ext}`)).toBe('illustrator');
    }
    expect(routeForPath('notes.md')).toBe('document');
    expect(routeForPath('main.ts')).toBe('editor');
    expect(routeForPath('photo.png')).toBe('editor');
  });

  test('music/video/image sets derive from their catalogues', () => {
    expect(MUSIC_FILE_EXTENSIONS).toEqual(AUDIO_FILE_EXTENSIONS);
    expect(VIDEO_FILE_EXTENSIONS).toEqual(
      [...VIDEO_EXTENSIONS].map((ext) => ext.replace(/^\./, '')),
    );
    expect(IMAGE_EXTENSIONS).toContain('png');
    expect(IMAGE_EXTENSIONS.filter((ext) => ext === 'svg')).toEqual([]);
    for (const family of FILE_TYPE_FAMILIES) {
      expect(family.extensions.length).toBeGreaterThan(0);
      expect(acceptForPanel(family.panel)).toBe(
        family.extensions.map((ext) => `.${ext}`).join(','),
      );
    }
  });
});
