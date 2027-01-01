import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { Button } from '../../../packages/client/src/components/ui/button';

/**
 * Square icon-button contract (#1903): an icon size is one token,
 * `--square-button-size`; width, height, min/max bounds, aspect ratio,
 * flex behaviour and padding derive from it, and the geometry merge
 * runs after the caller's className so asymmetric overrides
 * (`h-8 w-6`, `px-2`, `shrink`, `max-w-full`) cannot make an icon
 * button rectangular or shrink one axis in a chrome row. A different
 * square is requested through the one token (or a legacy square
 * `size-*` class, honoured as the token). Shell chrome callers state
 * geometry only through the token or the icon size variant.
 */
const GEOMETRY = [
  'size-(--square-button-size)',
  'min-w-(--square-button-size)',
  'max-w-(--square-button-size)',
  'min-h-(--square-button-size)',
  'max-h-(--square-button-size)',
  'aspect-square',
  'flex-none',
  'shrink-0',
  'p-0',
];
const ICON_SIZES = {
  'icon-xs': 'calc(var(--spacing)*6)',
  'icon-sm': 'calc(var(--spacing)*7)',
  icon: 'calc(var(--spacing)*8)',
  'icon-lg': 'calc(var(--spacing)*9)',
} as const;

function rendered(props: Record<string, unknown>): { classes: string[]; style: string } {
  const html = renderToString(createElement(Button, props, 'x'));
  return {
    classes: (html.match(/class="([^"]*)"/)?.[1] ?? '').split(' '),
    style: html.match(/style="([^"]*)"/)?.[1] ?? '',
  };
}

const geometryOf = (classes: string[]) =>
  classes.filter((name) =>
    /^(size-|min-w-|max-w-|min-h-|max-h-|aspect-|flex-none|shrink|p[xy]?-)/.test(name),
  );

describe('square icon-button geometry', () => {
  test('every icon size derives both axes from the one token', () => {
    for (const [size, token] of Object.entries(ICON_SIZES)) {
      const { classes, style } = rendered({ size });
      expect(geometryOf(classes)).toEqual(GEOMETRY);
      expect(style).toBe(`--square-button-size:${token}`);
    }
  });

  test('asymmetric caller overrides cannot break squareness', () => {
    const overrides = [
      'h-8 w-6 shrink px-2 py-1 max-w-full flex-1',
      'w-full h-full min-w-0 p-1.5',
      'h-[var(--chrome-element-height)] w-6',
    ];
    for (const className of overrides) {
      const { classes, style } = rendered({ size: 'icon-sm', className });
      expect(geometryOf(classes)).toEqual(GEOMETRY);
      expect(style).toBe(`--square-button-size:${ICON_SIZES['icon-sm']}`);
    }
  });

  test('a caller square is honoured as the one token', () => {
    const cases: Array<[string, string]> = [
      ['size-7', 'calc(var(--spacing)*7)'],
      ['size-(--activitybar-button-size)', 'var(--activitybar-button-size)'],
      ['[--square-button-size:var(--chrome-element-height)]', 'var(--chrome-element-height)'],
      [
        '[--square-button-size:calc(var(--chrome-element-height)_-_2px)]',
        'calc(var(--chrome-element-height) - 2px)',
      ],
      // Glyph sizing is not button sizing: the variant token stands.
      ['[&_svg]:size-3', ICON_SIZES.icon],
    ];
    for (const [className, token] of cases) {
      const { classes, style } = rendered({ size: 'icon', className });
      expect(geometryOf(classes)).toEqual(GEOMETRY);
      expect(style).toBe(`--square-button-size:${token}`);
    }
    const styled = rendered({
      size: 'icon',
      style: { '--square-button-size': '40px' },
    });
    expect(styled.style).toBe('--square-button-size:40px');
  });

  test('labelled sizes keep their rectangular form', () => {
    const { classes, style } = rendered({ size: 'sm', className: 'h-7 px-2' });
    expect(classes).toContain('h-7');
    expect(classes).toContain('px-2');
    expect(style).toBe('');
  });
});

// Shell chrome scope: the surfaces the maintainer verdict named.
const SHELL_FILES = [
  'ConnectionBanner.tsx',
  'ContextMenuEditor.tsx',
  'DockviewTab.tsx',
  'GlobalToolbar.tsx',
  'GlobalToolbar-toolbar-button.tsx',
  'GlobalToolbar-toolbar-row.tsx',
  'GroupHeaderActions.tsx',
  'GroupHeaderActions-new-tab-menu.tsx',
  'LayoutControls.tsx',
  'Omnibar-omnibar-bar.tsx',
  'SidebarSection.tsx',
  'activity-bar-omnibar.tsx',
  'command-centre.tsx',
  'floating-omnibar.tsx',
  'group-header-actions.tsx',
  'shell-settings-button.tsx',
];
const SHELL_DIRS = ['shell-elements', 'PinnedApps', 'AuthControls'];

function shellFiles(): string[] {
  const base = 'packages/client/src/components';
  const fromDirs = SHELL_DIRS.flatMap((dir) =>
    readdirSync(join(base, dir))
      .filter((entry) => entry.endsWith('.tsx'))
      .map((entry) => join(base, dir, entry)),
  );
  return [...SHELL_FILES.map((file) => join(base, file)), ...fromDirs].filter((file) =>
    statSync(file).isFile(),
  );
}

function openingTag(source: string, start: number): string {
  let depth = 0;
  let quote = '';
  for (let i = start; i < Math.min(source.length, start + 2500); i++) {
    const char = source[i] ?? '';
    if (quote) {
      if (char === quote) quote = '';
    } else if (char === '"' || char === "'" || char === '`') quote = char;
    else if (char === '{') depth++;
    else if (char === '}') depth--;
    else if (char === '>' && depth === 0) return source.slice(start, i + 1);
  }
  return source.slice(start, start + 2500);
}

/** Quoted strings inside the className expression only: glyph classes
 * on children and label text are not button geometry. */
function classStrings(tag: string): string[] {
  const start = tag.indexOf('className=');
  if (start === -1) return [];
  let depth = 0;
  let quote = '';
  let end = tag.length;
  for (let i = start + 'className='.length; i < tag.length; i++) {
    const char = tag[i] ?? '';
    if (quote) {
      if (char === quote) quote = '';
    } else if (char === '"' || char === "'" || char === '`') quote = char;
    else if (char === '{') depth++;
    else if (char === '}') {
      depth--;
      if (depth === 0) {
        end = i + 1;
        break;
      }
    } else if (depth === 0 && /\s/.test(char) && i > start + 'className="'.length) {
      end = i;
      break;
    }
  }
  const expression = tag.slice(start, end);
  return [...expression.matchAll(/'([^']*)'|"([^"]*)"|`([^`]*)`/g)].map(
    (entry) => entry[1] ?? entry[2] ?? entry[3] ?? '',
  );
}

const ASYMMETRIC =
  /(?<![\w-])((?:min-|max-)?[hw]-(?:\[[^\]]+\]|\([^)]+\)|[\w./-]+)|p[xytrblse]?-(?:\[[^\]]+\]|\([^)]+\)|[\w./-]+)|size-(?:\[[^\]]+\]|\([^)]+\)|[\w./-]+)|shrink(?:-0)?|flex-1)/g;

describe('shell chrome icon buttons state geometry through the token', () => {
  test('no asymmetric geometry override on a shell chrome Button', () => {
    const offenders: string[] = [];
    for (const file of shellFiles()) {
      const source = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const match of source.matchAll(/<Button\b/g)) {
        const tag = openingTag(source, match.index);
        const line = source.slice(0, match.index).split('\n').length;
        const size = tag.match(/size=(?:"([^"]+)"|\{([^}]+)\})/);
        const sizeValue = size?.[1] ?? size?.[2] ?? 'default';
        const strings = classStrings(tag);
        // Icon buttons: geometry only through the token/variant.
        // Any Button: a square `size-*` class on a labelled size leaks
        // that size's min-height/padding into one axis (the toolbar
        // root cause), so it belongs on an icon size instead.
        const iconSized = /icon/.test(sizeValue);
        for (const text of strings) {
          for (const token of text.matchAll(ASYMMETRIC)) {
            const name = token[1] ?? '';
            if (iconSized || name.startsWith('size-')) {
              // Labelled branches of a conditional icon button
              // (showLabel/activity/label) keep their rectangular
              // classes; the icon branch is geometry-free.
              if (/showLabel|activity|label|className/.test(sizeValue)) continue;
              offenders.push(`${file}:${line} size=${sizeValue} ${name}`);
            }
          }
        }
        // Inline width+height is the same asymmetric statement in
        // style form; the token in style is the square form.
        if (
          /\bwidth:/.test(tag) &&
          /\bheight:/.test(tag) &&
          !tag.includes('--square-button-size')
        ) {
          offenders.push(`${file}:${line} size=${sizeValue} inline width+height`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
