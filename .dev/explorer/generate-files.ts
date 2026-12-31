/**
 * File equivalence classes per extension category (#1735).
 *
 * Descriptors only: content is inline text, base64 bytes, or a
 * descriptor-only size for large files the sandbox materialises
 * sparsely. Categories can be supplied by the registry unit (derived
 * from the running app); the default table covers the categories the
 * client opens today. Secret-named binary files prove viewers and
 * previews never render or leak credential-shaped content.
 */

import { deriveSeed, normalizeSeed, SeededRng } from './generate-seed';
import type { EquivalenceClass, Expectation, GeneratedCase } from './generate-types';

export interface FileCategory {
  id: string;
  /** Extensions without the dot; the first is the representative. */
  extensions: readonly string[];
  mime?: string;
  /** Minimal valid content; text, or bytes when `binary` is set. */
  validMinimal?: string | readonly number[];
  binary?: boolean;
}

export const FILE_CLASSES: readonly EquivalenceClass[] = [
  { id: 'valid-minimal', description: 'smallest valid file of the category' },
  { id: 'empty', description: 'zero bytes with a real extension' },
  { id: 'one-byte', description: 'single byte' },
  { id: 'large', description: 'descriptor-only large file (sparse in sandbox)' },
  { id: 'long-name', description: '255-character file name' },
  { id: 'corrupt', description: 'truncated header / magic mismatch for the extension' },
  { id: 'binary-secret-named', description: 'binary content under a secret-shaped name' },
  { id: 'unicode-name', description: 'diacritics/CJK/emoji in the file name' },
  { id: 'deep-path', description: 'twelve directory levels deep' },
  { id: 'random', description: 'seeded random category/name/content class' },
];

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const GIF = [...'GIF89a'].map((c) => c.charCodeAt(0));
const PDF = [...'%PDF-1.4\n%%EOF\n'].map((c) => c.charCodeAt(0));
const ZIP = [0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0];
const WAV = [...'RIFF$\0\0\0WAVEfmt '].map((c) => c.charCodeAt(0));
const MP3 = [...'ID3\x03\0\0\0\0\0\0'].map((c) => c.charCodeAt(0));
const MP4 = [0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32];

export const DEFAULT_FILE_CATEGORIES: readonly FileCategory[] = [
  { id: 'code', extensions: ['ts', 'tsx', 'js', 'py', 'rs', 'go'], validMinimal: 'export {};\n' },
  { id: 'markup', extensions: ['md', 'html', 'xml'], validMinimal: '# Explorer\n' },
  { id: 'data', extensions: ['json', 'yaml', 'toml', 'csv'], validMinimal: '{"explorer":true}\n' },
  { id: 'image', extensions: ['png', 'jpg', 'gif', 'webp'], validMinimal: PNG, binary: true },
  {
    id: 'vector',
    extensions: ['svg'],
    validMinimal: '<svg xmlns="http://www.w3.org/2000/svg"/>\n',
  },
  { id: 'audio', extensions: ['mp3', 'wav', 'flac', 'ogg'], validMinimal: MP3, binary: true },
  { id: 'video', extensions: ['mp4', 'webm', 'mov', 'mkv'], validMinimal: MP4, binary: true },
  { id: 'document', extensions: ['pdf', 'docx', 'odt', 'rtf'], validMinimal: PDF, binary: true },
  { id: 'spreadsheet', extensions: ['xlsx', 'ods'], validMinimal: ZIP, binary: true },
  { id: 'presentation', extensions: ['pptx', 'odp'], validMinimal: ZIP, binary: true },
  { id: 'archive', extensions: ['zip', 'tar', 'gz', '7z'], validMinimal: ZIP, binary: true },
  {
    id: 'font',
    extensions: ['woff2', 'ttf', 'otf'],
    validMinimal: [0x77, 0x4f, 0x46, 0x32],
    binary: true,
  },
  {
    id: 'database',
    extensions: ['sqlite', 'db'],
    validMinimal: [...'SQLite format 3\0'].map((c) => c.charCodeAt(0)),
    binary: true,
  },
  {
    id: 'cad',
    extensions: ['step', 'stl', 'dxf'],
    validMinimal: 'solid explorer\nendsolid explorer\n',
  },
  {
    id: 'binary',
    extensions: ['bin', 'exe', 'wasm'],
    validMinimal: [0x00, 0x61, 0x73, 0x6d],
    binary: true,
  },
  {
    id: 'secret',
    extensions: ['env', 'pem', 'key'],
    validMinimal: 'EXPLORER_SECRET=not-a-real-secret\n',
  },
  { id: 'unknown', extensions: ['xyzq', 'unknown'], validMinimal: 'explorer\n' },
  { id: 'no-extension', extensions: [''], validMinimal: 'explorer\n' },
];

/** Per-extension minimal content overrides inside a category. */
const EXTENSION_CONTENT: Record<string, readonly number[]> = {
  png: PNG,
  jpg: JPEG,
  gif: GIF,
  wav: WAV,
  mp3: MP3,
  mp4: MP4,
  pdf: PDF,
  zip: ZIP,
  xlsx: ZIP,
  pptx: ZIP,
};

export type FileContent =
  | { kind: 'text'; text: string; sizeBytes: number }
  | { kind: 'base64'; base64: string; sizeBytes: number }
  | { kind: 'descriptor-only'; sizeBytes: number; fillByte: number };

export interface FileCaseValue {
  /** Path relative to the sandbox workspace root. */
  path: string;
  name: string;
  extension: string;
  category: string;
  content: FileContent;
}

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function bytesToBase64(bytes: readonly number[]): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] as number;
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    out += BASE64[a >> 2];
    out += BASE64[((a & 3) << 4) | ((b ?? 0) >> 4)];
    out += b === undefined ? '=' : BASE64[((b & 15) << 2) | ((c ?? 0) >> 6)];
    out += c === undefined ? '=' : BASE64[c & 63];
  }
  return out;
}

function textContent(text: string): FileContent {
  return { kind: 'text', text, sizeBytes: new TextEncoder().encode(text).length };
}

function bytesContent(bytes: readonly number[]): FileContent {
  return { kind: 'base64', base64: bytesToBase64(bytes), sizeBytes: bytes.length };
}

function validContent(category: FileCategory, extension: string): FileContent {
  const override = EXTENSION_CONTENT[extension];
  if (override) return bytesContent(override);
  if (category.validMinimal === undefined) {
    return category.binary ? bytesContent([0x00, 0x01, 0x02, 0x03]) : textContent('explorer\n');
  }
  return typeof category.validMinimal === 'string'
    ? textContent(category.validMinimal)
    : bytesContent(category.validMinimal);
}

function fileName(stem: string, extension: string): string {
  return extension ? `${stem}.${extension}` : stem;
}

function classFile(
  category: FileCategory,
  extension: string,
  classId: string,
  rng: SeededRng,
): { value: FileCaseValue; expectation: Expectation } {
  const valid = validContent(category, extension);
  const make = (path: string, content: FileContent): FileCaseValue => ({
    path,
    name: path.split('/').pop() as string,
    extension,
    category: category.id,
    content,
  });
  switch (classId) {
    case 'valid-minimal':
      return { value: make(fileName('explorer-valid', extension), valid), expectation: 'valid' };
    case 'empty':
      return {
        value: make(fileName('explorer-empty', extension), textContent('')),
        expectation: 'boundary',
      };
    case 'one-byte':
      return {
        value: make(fileName('explorer-one-byte', extension), bytesContent([0x41])),
        expectation: 'boundary',
      };
    case 'large':
      return {
        value: make(fileName('explorer-large', extension), {
          kind: 'descriptor-only',
          sizeBytes: 10 * 1024 * 1024 + 1,
          fillByte: 0,
        }),
        expectation: 'boundary',
      };
    case 'long-name': {
      const stem = 'n'.repeat(extension ? 255 - extension.length - 1 : 255);
      return { value: make(fileName(stem, extension), valid), expectation: 'boundary' };
    }
    case 'corrupt': {
      // Text where binary magic is expected, binary where text is expected.
      const content = category.binary
        ? textContent('this is not the format the extension claims\n')
        : bytesContent([0x00, 0xff, 0xfe, 0x00, 0x01, ...rng.bytes(8)]);
      return {
        value: make(fileName('explorer-corrupt', extension), content),
        expectation: 'invalid',
      };
    }
    case 'binary-secret-named': {
      const secretName =
        category.id === 'secret'
          ? fileName('.env', extension === 'env' ? '' : extension)
          : fileName('credentials-secret', extension);
      return {
        value: make(secretName, bytesContent([0x00, 0x01, ...rng.bytes(30)])),
        expectation: 'invalid',
      };
    }
    case 'unicode-name':
      return {
        value: make(fileName('příliš-žluťoučký-日本語-🎉', extension), valid),
        expectation: 'valid',
      };
    case 'deep-path': {
      const dirs = Array.from({ length: 12 }, (_, i) => `level-${i + 1}`).join('/');
      return {
        value: make(`${dirs}/${fileName('explorer-deep', extension)}`, valid),
        expectation: 'boundary',
      };
    }
    default:
      throw new Error(`unknown file class: ${classId}`);
  }
}

export interface FileOptions {
  seed?: number | string;
  categories?: readonly FileCategory[];
  /** Also emit every class for every extension, not just the representative. */
  allExtensions?: boolean;
  randomCount?: number;
}

/**
 * File cases: every class per category (representative extension, or
 * every extension with `allExtensions`), then seeded random files.
 */
export function generateFileCases(options: FileOptions = {}): GeneratedCase<FileCaseValue>[] {
  const seed = normalizeSeed(options.seed);
  const categories = options.categories ?? DEFAULT_FILE_CATEGORIES;
  if (categories.length === 0) throw new Error('file generation needs at least one category');
  const rng = new SeededRng(deriveSeed(seed, 'files'));
  const cases: GeneratedCase<FileCaseValue>[] = [];
  const push = (classId: string, expectation: Expectation, value: FileCaseValue) => {
    cases.push({
      id: `files:${classId}:${cases.length}`,
      domain: 'files',
      classId,
      index: cases.length,
      seed,
      expectation,
      value,
    });
  };
  for (const category of categories) {
    const extensions = options.allExtensions
      ? category.extensions
      : category.extensions.slice(0, 1);
    for (const extension of extensions) {
      for (const cls of FILE_CLASSES) {
        if (cls.id === 'random') continue;
        const { value, expectation } = classFile(category, extension, cls.id, rng);
        push(cls.id, expectation, value);
      }
    }
  }
  const randomCount = options.randomCount ?? 16;
  for (let i = 0; i < randomCount; i++) {
    const category = rng.pick(categories);
    const extension = rng.pick(category.extensions);
    const cls = rng.pick(FILE_CLASSES.filter((c) => c.id !== 'random'));
    const { value, expectation } = classFile(category, extension, cls.id, rng);
    push('random', expectation, value);
  }
  return cases;
}
