import { describe, expect, test } from 'bun:test';
import {
  buildIconRegistry,
  iconFontFaces,
  isValidIconId,
  parseIconContributions,
  parseIconReferences,
  resolveIconReference,
  serializeIconContributions,
} from '../../../packages/client/src/lib/vscode-extension-icons';

const distroIcons = {
  'distro-ubuntu': {
    description: 'Ubuntu icon',
    default: { fontPath: './distroicons.woff', fontCharacter: '\\E001' },
  },
  'distro-fedora': {
    description: 'Fedora icon',
    default: { fontPath: './distroicons.woff', fontCharacter: '\\E002' },
  },
  'distro-generic': { description: 'Generic distro icon', default: 'distro-ubuntu' },
};

describe('parseIconContributions', () => {
  test('parses font glyphs and aliases', () => {
    const result = parseIconContributions('acme.distro', distroIcons);
    expect(result.issues).toEqual([]);
    expect(result.contributions).toEqual([
      {
        extensionId: 'acme.distro',
        id: 'distro-ubuntu',
        description: 'Ubuntu icon',
        default: {
          kind: 'font',
          fontPath: './distroicons.woff',
          format: 'woff',
          fontCharacter: '\\E001',
          codePoint: 0xe001,
        },
      },
      {
        extensionId: 'acme.distro',
        id: 'distro-fedora',
        description: 'Fedora icon',
        default: {
          kind: 'font',
          fontPath: './distroicons.woff',
          format: 'woff',
          fontCharacter: '\\E002',
          codePoint: 0xe002,
        },
      },
      {
        extensionId: 'acme.distro',
        id: 'distro-generic',
        description: 'Generic distro icon',
        default: { kind: 'alias', iconId: 'distro-ubuntu' },
      },
    ]);
  });

  test('a missing contribution is empty and issue-free', () => {
    expect(parseIconContributions('acme.distro', undefined)).toEqual({
      contributions: [],
      issues: [],
    });
  });

  test('a non-object contribution is refused by name', () => {
    const result = parseIconContributions('acme.distro', ['distro-ubuntu']);
    expect(result.contributions).toEqual([]);
    expect(result.issues.map((issue) => issue.code)).toEqual(['not-an-object']);
  });

  test('malformed entries are refused by name, valid ones survive', () => {
    const result = parseIconContributions('acme.distro', {
      'bad id': { description: 'x', default: 'check' },
      'not-object': 'check',
      'no-description': { default: 'check' },
      'blank-description': { description: '  ', default: 'check' },
      'no-default': { description: 'x' },
      'self-alias': { description: 'x', default: 'self-alias' },
      'bad-alias': { description: 'x', default: '$(check)' },
      'no-font-path': { description: 'x', default: { fontCharacter: '\\E001' } },
      'remote-font': {
        description: 'x',
        default: { fontPath: 'https://example.com/i.woff', fontCharacter: '\\E001' },
      },
      'escaping-font': {
        description: 'x',
        default: { fontPath: '../i.woff', fontCharacter: '\\E001' },
      },
      'absolute-font': {
        description: 'x',
        default: { fontPath: '/i.woff', fontCharacter: '\\E001' },
      },
      'wrong-format': {
        description: 'x',
        default: { fontPath: './i.svg', fontCharacter: '\\E001' },
      },
      'bad-character': {
        description: 'x',
        default: { fontPath: './i.woff2', fontCharacter: 'E001' },
      },
      'zero-character': {
        description: 'x',
        default: { fontPath: './i.ttf', fontCharacter: '\\0' },
      },
      good: { description: 'Good icon', default: 'check' },
    });
    expect(result.contributions.map((contribution) => contribution.id)).toEqual(['good']);
    expect(result.issues.map((issue) => [issue.iconId, issue.code])).toEqual([
      ['bad id', 'invalid-icon-id'],
      ['not-object', 'invalid-entry'],
      ['no-description', 'missing-description'],
      ['blank-description', 'missing-description'],
      ['no-default', 'missing-default'],
      ['self-alias', 'invalid-default'],
      ['bad-alias', 'invalid-default'],
      ['no-font-path', 'invalid-font-path'],
      ['remote-font', 'invalid-font-path'],
      ['escaping-font', 'font-path-escapes-extension'],
      ['absolute-font', 'font-path-escapes-extension'],
      ['wrong-format', 'invalid-font-format'],
      ['bad-character', 'invalid-font-character'],
      ['zero-character', 'invalid-font-character'],
    ]);
  });

  test('nested font paths that stay inside the extension are accepted', () => {
    const result = parseIconContributions('acme.distro', {
      nested: {
        description: 'Nested',
        default: { fontPath: 'assets/../icons/i.WOFF2', fontCharacter: '\\e900' },
      },
    });
    expect(result.issues).toEqual([]);
    expect(result.contributions[0]?.default).toEqual({
      kind: 'font',
      fontPath: 'assets/../icons/i.WOFF2',
      format: 'woff2',
      fontCharacter: '\\e900',
      codePoint: 0xe900,
    });
  });
});

describe('isValidIconId', () => {
  test('accepts kebab, dotted and underscored ids, refuses reference breakers', () => {
    for (const id of ['check', 'distro-ubuntu', 'acme.icon_1', 'a1']) {
      expect(isValidIconId(id)).toBe(true);
    }
    for (const id of ['', '-check', 'check-', 'check~spin', '$(check)', 'a b', 'a..b']) {
      expect(isValidIconId(id)).toBe(false);
    }
  });
});

describe('buildIconRegistry', () => {
  test('first definition of an id wins, later duplicates are reported', () => {
    const registry = buildIconRegistry([
      { extensionId: 'acme.distro', icons: distroIcons },
      {
        extensionId: 'other.distro',
        icons: {
          'distro-ubuntu': { description: 'Impostor', default: 'alert' },
          'other-icon': { description: 'Other', default: 'check' },
        },
      },
    ]);
    expect(registry.contributions.map((contribution) => contribution.id)).toEqual([
      'distro-ubuntu',
      'distro-fedora',
      'distro-generic',
      'other-icon',
    ]);
    expect(registry.byId.get('distro-ubuntu')?.extensionId).toBe('acme.distro');
    expect(registry.issues.map((issue) => issue.code)).toEqual(['duplicate-icon-id']);
  });

  test('iconFontFaces groups glyphs by extension font', () => {
    const registry = buildIconRegistry([
      { extensionId: 'acme.distro', icons: distroIcons },
      {
        extensionId: 'other.distro',
        icons: {
          extra: {
            description: 'Extra',
            default: { fontPath: './distroicons.woff', fontCharacter: '\\E003' },
          },
        },
      },
    ]);
    expect(iconFontFaces(registry)).toEqual([
      {
        extensionId: 'acme.distro',
        fontPath: './distroicons.woff',
        format: 'woff',
        iconIds: ['distro-ubuntu', 'distro-fedora'],
      },
      {
        extensionId: 'other.distro',
        fontPath: './distroicons.woff',
        format: 'woff',
        iconIds: ['extra'],
      },
    ]);
  });
});

describe('icon references', () => {
  test('parses references with modifiers and skips escaped literals', () => {
    expect(parseIconReferences('$(distro-ubuntu) ready $(loading~spin) \\$(not-an-icon)')).toEqual([
      { raw: '$(distro-ubuntu)', id: 'distro-ubuntu', index: 0 },
      { raw: '$(loading~spin)', id: 'loading', modifier: 'spin', index: 23 },
    ]);
    expect(parseIconReferences('no icons here')).toEqual([]);
  });

  test('resolves references and bare ids through aliases to the glyph', () => {
    const registry = buildIconRegistry([{ extensionId: 'acme.distro', icons: distroIcons }]);
    expect(resolveIconReference(registry, '$(distro-generic)')?.contribution.id).toBe(
      'distro-ubuntu',
    );
    expect(resolveIconReference(registry, 'distro-fedora')?.contribution.id).toBe('distro-fedora');
    expect(resolveIconReference(registry, '$(distro-ubuntu~spin)')?.reference.modifier).toBe(
      'spin',
    );
  });

  test('unknown, malformed and cyclic references do not resolve', () => {
    const registry = buildIconRegistry([
      {
        extensionId: 'acme.distro',
        icons: {
          ...distroIcons,
          'cycle-a': { description: 'A', default: 'cycle-b' },
          'cycle-b': { description: 'B', default: 'cycle-a' },
          dangling: { description: 'Dangling', default: 'check' },
        },
      },
    ]);
    expect(resolveIconReference(registry, '$(missing)')).toBeUndefined();
    expect(resolveIconReference(registry, '$(distro-ubuntu) trailing')).toBeUndefined();
    expect(resolveIconReference(registry, 'not an id')).toBeUndefined();
    expect(resolveIconReference(registry, '$(cycle-a)')).toBeUndefined();
    // An alias to a built-in id the registry does not define stays unresolved
    // here; the caller's built-in set provides that glyph.
    expect(resolveIconReference(registry, 'dangling')).toBeUndefined();
  });
});

describe('serializeIconContributions', () => {
  test('round-trips through the manifest shape', () => {
    const parsed = parseIconContributions('acme.distro', distroIcons);
    expect(serializeIconContributions(parsed.contributions)).toEqual(distroIcons);
  });
});
