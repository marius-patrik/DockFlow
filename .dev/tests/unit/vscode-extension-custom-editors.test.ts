import { describe, expect, test } from 'bun:test';
import {
  matchCustomEditors,
  matchesFilenamePattern,
  mergeCustomEditors,
  parseCustomEditors,
  reopenWithOptions,
  resolveCustomEditor,
} from '../../../packages/client/src/lib/vscode-extension-custom-editors';

const drawio = {
  customEditors: [
    {
      viewType: 'hediet.vscode-drawio',
      displayName: 'Draw.io Editor',
      selector: [{ filenamePattern: '*.drawio' }, { filenamePattern: '*.dio' }],
      priority: 'default',
    },
    {
      viewType: 'hediet.vscode-drawio-text',
      displayName: 'Draw.io Text Editor',
      selector: [{ filenamePattern: '*.drawio' }],
      priority: 'option',
    },
  ],
};

const svg = {
  customEditors: [
    {
      viewType: 'svg.preview',
      displayName: 'SVG Preview',
      selector: [{ filenamePattern: '**/*.svg' }],
    },
  ],
};

describe('VS Code extension custom editors (PLAN 49)', () => {
  test('parses contributions, priority defaults to option', () => {
    const parsed = parseCustomEditors('hediet.vscode-drawio', drawio);
    expect(parsed.issues).toEqual([]);
    expect(parsed.editors.map((e) => [e.viewType, e.priority])).toEqual([
      ['hediet.vscode-drawio', 'default'],
      ['hediet.vscode-drawio-text', 'option'],
    ]);
    expect(parseCustomEditors('svg.ext', svg).editors[0]?.priority).toBe('option');
    expect(parseCustomEditors('none.ext', {})).toEqual({ editors: [], issues: [] });
    expect(parseCustomEditors('none.ext', undefined)).toEqual({ editors: [], issues: [] });
  });

  test('named issues: invalid entries skipped, valid siblings survive', () => {
    const parsed = parseCustomEditors('bad.ext', {
      customEditors: [
        'nope',
        { displayName: 'No view type', selector: [{ filenamePattern: '*.x' }] },
        { viewType: 'has space', displayName: 'Spaced', selector: [{ filenamePattern: '*.x' }] },
        { viewType: 'bad.noname', selector: [{ filenamePattern: '*.x' }] },
        { viewType: 'bad.noselector', displayName: 'No selector' },
        { viewType: 'bad.emptyselector', displayName: 'Empty', selector: [] },
        { viewType: 'bad.badselector', displayName: 'Bad', selector: [{ filenamePattern: '' }] },
        {
          viewType: 'bad.priority',
          displayName: 'Priority',
          selector: [{ filenamePattern: '*.p' }],
          priority: 'builtin',
        },
        {
          viewType: 'good.one',
          displayName: 'Good',
          selector: [{ filenamePattern: '*.g' }],
          priority: 'default',
        },
      ],
    });
    expect(parsed.editors.map((e) => e.viewType)).toEqual(['bad.priority', 'good.one']);
    expect(parsed.editors[0]?.priority).toBe('option');
    expect(parsed.issues.map((i) => i.code)).toEqual([
      'not-an-object',
      'missing-view-type',
      'invalid-view-type',
      'missing-display-name',
      'missing-selector',
      'missing-selector',
      'invalid-selector',
      'invalid-priority',
    ]);
    expect(parseCustomEditors('', drawio).issues.map((i) => i.code)).toEqual([
      'missing-extension-id',
    ]);
    expect(parseCustomEditors('x.y', { customEditors: 'no' }).issues.map((i) => i.code)).toEqual([
      'not-an-object',
    ]);
  });

  test('merge: duplicate viewType across extensions, first wins', () => {
    const merged = mergeCustomEditors([
      parseCustomEditors('a.ext', drawio),
      parseCustomEditors('b.ext', drawio),
      parseCustomEditors('svg.ext', svg),
    ]);
    expect(merged.editors.map((e) => e.viewType)).toEqual([
      'hediet.vscode-drawio',
      'hediet.vscode-drawio-text',
      'svg.preview',
    ]);
    expect(merged.issues.map((i) => i.code)).toEqual([
      'duplicate-view-type',
      'duplicate-view-type',
    ]);
  });

  test('glob matching: *, **, ?, braces, basename, case', () => {
    expect(matchesFilenamePattern('*.drawio', 'diagram.drawio')).toBe(true);
    expect(matchesFilenamePattern('*.drawio', 'a/b/diagram.DRAWIO')).toBe(true);
    expect(matchesFilenamePattern('*.drawio', 'diagram.drawio.png')).toBe(false);
    expect(matchesFilenamePattern('**/*.svg', 'icon.svg')).toBe(true);
    expect(matchesFilenamePattern('**/*.svg', 'assets/icons/icon.svg')).toBe(true);
    expect(matchesFilenamePattern('assets/*.svg', 'assets/icons/icon.svg')).toBe(false);
    expect(matchesFilenamePattern('assets/**', 'assets/icons/icon.svg')).toBe(true);
    expect(matchesFilenamePattern('*.{png,jpg}', 'photo.JPG')).toBe(true);
    expect(matchesFilenamePattern('*.{png,jpg}', 'photo.gif')).toBe(false);
    expect(matchesFilenamePattern('file?.txt', 'file1.txt')).toBe(true);
    expect(matchesFilenamePattern('file?.txt', 'file12.txt')).toBe(false);
    expect(matchesFilenamePattern('*.tar.gz', 'a.tar.gz')).toBe(true);
    expect(matchesFilenamePattern('*.tar.gz', 'aXtar.gz')).toBe(false);
  });

  test('resolution: priority, option never unasked, switch off', () => {
    const { editors } = mergeCustomEditors([
      parseCustomEditors('hediet.vscode-drawio', drawio),
      parseCustomEditors('svg.ext', svg),
    ]);
    const opened = resolveCustomEditor(editors, 'diagram.drawio');
    expect(opened.kind).toBe('custom');
    if (opened.kind === 'custom') {
      expect(opened.editor.viewType).toBe('hediet.vscode-drawio');
      expect(opened.via).toBe('priority');
    }
    // svg.preview is option-priority: not opened unasked.
    expect(resolveCustomEditor(editors, 'icon.svg')).toEqual({
      kind: 'default',
      reason: 'no-match',
      issues: [],
    });
    expect(resolveCustomEditor(editors, 'notes.txt')).toEqual({
      kind: 'default',
      reason: 'no-match',
      issues: [],
    });
    expect(resolveCustomEditor(editors, 'diagram.drawio', { enabled: false })).toEqual({
      kind: 'default',
      reason: 'disabled',
      issues: [],
    });
    expect(matchCustomEditors(editors, 'diagram.drawio').map((e) => e.viewType)).toEqual([
      'hediet.vscode-drawio',
      'hediet.vscode-drawio-text',
    ]);
  });

  test('resolution: user associations beat priority, later key wins', () => {
    const { editors } = mergeCustomEditors([parseCustomEditors('hediet.vscode-drawio', drawio)]);
    const viaAssociation = resolveCustomEditor(editors, 'diagram.drawio', {
      associations: { '*.drawio': 'hediet.vscode-drawio-text' },
    });
    expect(viaAssociation.kind).toBe('custom');
    if (viaAssociation.kind === 'custom') expect(viaAssociation.via).toBe('association');
    expect(
      resolveCustomEditor(editors, 'diagram.drawio', {
        associations: { '*.drawio': 'default' },
      }),
    ).toEqual({ kind: 'default', reason: 'association-default', issues: [] });
    const unknown = resolveCustomEditor(editors, 'diagram.drawio', {
      associations: { '*.drawio': 'gone.extension' },
    });
    expect(unknown.kind).toBe('default');
    if (unknown.kind === 'default') {
      expect(unknown.reason).toBe('association-unknown-view-type');
      expect(unknown.issues.map((i) => i.code)).toEqual(['association-unknown-view-type']);
    }
    const later = resolveCustomEditor(editors, 'diagram.drawio', {
      associations: { '*.drawio': 'default', 'diagram.*': 'hediet.vscode-drawio-text' },
    });
    expect(later.kind).toBe('custom');
  });

  test('reopen-with options mark the resolved default choice', () => {
    const { editors } = mergeCustomEditors([
      parseCustomEditors('hediet.vscode-drawio', drawio),
      parseCustomEditors('svg.ext', svg),
    ]);
    expect(reopenWithOptions(editors, 'diagram.drawio')).toEqual([
      { viewType: 'hediet.vscode-drawio', displayName: 'Draw.io Editor', isDefaultChoice: true },
      {
        viewType: 'hediet.vscode-drawio-text',
        displayName: 'Draw.io Text Editor',
        isDefaultChoice: false,
      },
      { viewType: 'default', displayName: 'Text Editor', isDefaultChoice: false },
    ]);
    expect(reopenWithOptions(editors, 'icon.svg')).toEqual([
      { viewType: 'svg.preview', displayName: 'SVG Preview', isDefaultChoice: false },
      { viewType: 'default', displayName: 'Text Editor', isDefaultChoice: true },
    ]);
    expect(reopenWithOptions(editors, 'diagram.drawio', { enabled: false })).toEqual([
      { viewType: 'default', displayName: 'Text Editor', isDefaultChoice: true },
    ]);
  });
});
