import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { Button } from '../../../packages/client/src/components/ui/button';

/**
 * Square icon-button contract (#1903): an icon size is one token,
 * `--square-button-size`, defaulting to that size's density control
 * height so density/touch scaling moves both axes together; width,
 * height, min/max bounds, aspect ratio, flex behaviour and padding
 * derive from it. Caller geometry — unprefixed, variant-prefixed,
 * important, arbitrary-property or inline style — is removed, so no
 * asymmetric override (`h-8 w-6`, `px-2`, `shrink`, `basis-6`,
 * `sm:min-w-0`, `!max-w-none`, `style={{ minWidth: 0 }}`) can make an
 * icon button rectangular or shrink one axis in a chrome row. A
 * different square is requested through the one token (or a legacy
 * square `size-*` class, honoured as the token). Every caller states
 * icon-button geometry only through the token or the icon size
 * variant; the audit below walks all client components, shell chrome
 * included.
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
  'icon-xs': 'var(--density-control-height-xs)',
  'icon-sm': 'var(--density-control-height-sm)',
  icon: 'var(--density-control-height)',
  'icon-lg': 'var(--density-control-height-lg)',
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
      // The cn merge alone lets these through: variant-prefixed and
      // important bounds reopen one axis, basis/grow are not merge
      // conflicts, arbitrary properties bypass utilities entirely.
      'sm:min-w-0 sm:max-w-none hover:h-6 !max-h-none basis-6 grow data-[state=open]:h-6',
      '[width:9rem] [min-height:0] aspect-video',
    ];
    for (const className of overrides) {
      const { classes, style } = rendered({ size: 'icon-sm', className });
      expect(geometryOf(classes)).toEqual(GEOMETRY);
      expect(style).toBe(`--square-button-size:${ICON_SIZES['icon-sm']}`);
    }
    // Non-geometry caller classes and glyph sizing survive.
    const kept = rendered({
      size: 'icon',
      className: 'flex flex-col bg-red-500 [&_svg]:size-3',
    });
    expect(kept.classes).toContain('flex');
    expect(kept.classes).toContain('flex-col');
    expect(kept.classes).toContain('bg-red-500');
    expect(kept.classes.some((name) => name.endsWith(']:size-3'))).toBe(true);
  });

  test('inline geometry style cannot break squareness', () => {
    const { style } = rendered({
      size: 'icon',
      style: {
        minWidth: 0,
        maxWidth: 'none',
        width: 10,
        height: 50,
        flexShrink: 1,
        padding: 8,
        color: 'red',
      },
    });
    expect(style).toBe(`--square-button-size:${ICON_SIZES.icon};color:red`);
  });

  test('function className and style resolve under the same contract', () => {
    const { classes, style } = rendered({
      size: 'icon',
      className: () => 'h-6 w-10 text-blue-500',
      style: () => ({ height: 99, opacity: 0.5 }),
    });
    expect(geometryOf(classes)).toEqual(GEOMETRY);
    expect(classes).toContain('text-blue-500');
    expect(style).toBe(`--square-button-size:${ICON_SIZES.icon};opacity:0.5`);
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

// Audit scope: every Dockflow-owned client component, shell chrome
// included. Vendor libraries (hairline, react-bits) are outside it.
function shellFiles(): string[] {
  const base = 'packages/client/src/components';
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((entry) => {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) {
        return entry === 'hairline' || entry === 'react-bits' ? [] : walk(path);
      }
      return entry.endsWith('.tsx') ? [path] : [];
    });
  return walk(base);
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
  /(?<![\w-])((?:[a-z-]+:)*!?(?:min-|max-)?[hw]-(?:\[[^\]]+\]|\([^)]+\)|[\w./-]+)|(?:[a-z-]+:)*!?p[xytrblse]?-(?:\[[^\]]+\]|\([^)]+\)|[\w./-]+)|(?:[a-z-]+:)*!?size-(?:\[[^\]]+\]|\([^)]+\)|[\w./-]+)|(?:[a-z-]+:)*!?(?:shrink|grow)(?:-0)?|(?:[a-z-]+:)*!?(?:basis|aspect)-[\w./-]+|flex-1)/g;

describe('icon buttons state geometry through the token', () => {
  test('no asymmetric geometry override on an icon Button', () => {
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
              // Labelled branches of a conditional icon button keep
              // their rectangular classes; Button strips geometry in
              // the icon branch at runtime (asserted above).
              if (sizeValue.includes('?') && /'(?:default|xs|sm|lg|xl|none)'/.test(sizeValue))
                continue;
              offenders.push(`${file}:${line} size=${sizeValue} ${name}`);
            }
          }
        }
        // Inline geometry keys are the same asymmetric statement in
        // style form; the token in style is the square form.
        // Conditional labelled/icon buttons state labelled geometry
        // in the labelled branch only, as with classes above.
        const pureIcon = /^['"]?icon(-xs|-sm|-lg)?['"]?$/.test(sizeValue.trim());
        const styleGeometry = tag.match(
          /\b(width|height|minWidth|maxWidth|minHeight|maxHeight|flexBasis|flexShrink|flexGrow|padding[A-Za-z]*|aspectRatio):/,
        );
        if (pureIcon && styleGeometry) {
          offenders.push(`${file}:${line} size=${sizeValue} inline ${styleGeometry[1]}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
