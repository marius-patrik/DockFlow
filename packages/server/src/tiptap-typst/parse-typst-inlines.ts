import { characterFormatFromOpenTypeFeatures } from '@dockflow/client/lib/document/character-format-from-open-type-features';
import { parseContentControlTypstMarker } from '@dockflow/client/lib/document/parse-content-control-typst-marker';
import { normalizeStyleId } from '@dockflow/client/lib/document/styles';
import { normalizeEquation } from '@dockflow/client/lib/document/symbols';
import { underlineStyleFromTypstDash } from '@dockflow/client/lib/document/underline-style-from-typst-dash';
import type { TiptapNode } from '@dockflow/client/lib/document-types';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { TiptapNode } from '@dockflow/lib/document-types';
import { getActiveCatalogue } from './active-catalogue';
import { textNode } from './text-node';
import { unescapeTypst } from './unescape-typst';

/** Parse inline Typst markup into text nodes with marks. */
export function parseTypstInlines(input: string): TiptapNode[] {
  const out: TiptapNode[] = [];
  let rest = input;
  const push = (text: string, marks?: TiptapNode['marks']) => {
    const clean = unescapeTypst(text);
    if (clean) out.push(textNode(clean, marks));
  };
  while (rest.length > 0) {
    const patterns: Array<{
      re: RegExp;
      handle: (m: RegExpExecArray) => void;
    }> = [
      {
        // Tab character spacing emitted by the serializer.
        re: /^#h\(1\.27cm\)/,
        handle: () => out.push(textNode('\t')),
      },
      {
        // Bookmark anchor emitted by the serializer.
        re: /^#metadata\(none\) <([\p{L}_][\p{L}\p{N}_]*)>/u,
        handle: (m) => out.push({ type: 'bookmark', attrs: { name: m[1] } }),
      },
      {
        // Equation emitted by the serializer: metadata marker with the
        // linear source, then the rendered math span (consumed).
        re: /^#metadata\("dockflow-equation:([^"]*)"\)\s*\$[^$]*\$/,
        handle: (m) => {
          try {
            const equation = normalizeEquation(JSON.parse(decodeURIComponent(m[1] ?? '')));
            if (equation.source) out.push({ type: 'equation', attrs: { ...equation } });
          } catch {
            // Malformed marker: drop it rather than leak markup.
          }
        },
      },
      {
        // Content control emitted by the serializer: box wrapping the
        // metadata marker plus the rendered value (consumed).
        re: /^#box\[#metadata\("dockflow-content-control:([^"]*)"\)(?:#image\("[^"]*"(?:,\s*alt:\s*"[^"]*")?\)|(?:\\.|[^\\\]])*)\]/,
        handle: (m) => {
          const control = parseContentControlTypstMarker(m[0]);
          if (control) out.push({ type: 'contentControl', attrs: { control } });
        },
      },
      {
        // Plain Typst math typed in source becomes an equation whose
        // source is the math text.
        re: /^\$\s*([^$]+?)\s*\$/,
        handle: (m) => {
          const source = (m[1] ?? '').trim();
          if (source) out.push({ type: 'equation', attrs: { source, display: false } });
        },
      },
      {
        // External link, or place link to a heading/bookmark label;
        // the ScreenTip tooltip rides a marker comment.
        re: /^#link\((?:"((?:[^"\\]|\\.)*)"|<([\p{L}_][\p{L}\p{N}_-]*)>)\)\[(?:\/\* link-title: ([^*]*) \*\/)?([^\]]*)\]/u,
        handle: (m) => {
          const href = m[1] ?? `#${m[2]}`;
          let title: string | undefined;
          if (m[3]) {
            try {
              title = decodeURIComponent(m[3].trim());
            } catch (error) {
              ignoreCaughtError(
                'push in parse typst inlines',
                error,
                'malformed or absent input is an expected validation outcome',
              );
              title = undefined;
            }
          }
          out.push(
            ...parseTypstInlines(m[4] ?? '').map((node) => ({
              ...node,
              marks: [
                ...(node.marks ?? []),
                { type: 'link', attrs: title ? { href, title } : { href } },
              ],
            })),
          );
        },
      },
      {
        // Character style call emitted by the serializer.
        re: /^#dockflow-style-([a-z0-9-]+)\[((?:[^[\]]|\[(?:[^[\]]|\[[^\]]*\])*\])*)\]/,
        handle: (m) => {
          const styleId = normalizeStyleId(m[1], 'character', getActiveCatalogue());
          out.push(
            ...parseTypstInlines(m[2] ?? '').map((node) =>
              styleId
                ? {
                    ...node,
                    marks: [...(node.marks ?? []), { type: 'characterStyle', attrs: { styleId } }],
                  }
                : node,
            ),
          );
        },
      },
      {
        re: /^#strike\[#strike\[([^\]]*)\]\]/,
        handle: (m) =>
          out.push(
            ...parseTypstInlines(m[1] ?? '').map((node) => ({
              ...node,
              marks: [...(node.marks ?? []), { type: 'doubleStrike' }],
            })),
          ),
      },
      {
        re: /^#(underline|strike|highlight|sub|super|upper|smallcaps|hide)\[([^\]]*)\]/,
        handle: (m) => {
          const type =
            m[1] === 'sub'
              ? 'subscript'
              : m[1] === 'super'
                ? 'superscript'
                : m[1] === 'upper'
                  ? 'allCaps'
                  : m[1] === 'smallcaps'
                    ? 'smallCaps'
                    : m[1] === 'hide'
                      ? 'hiddenText'
                      : (m[1] ?? 'underline');
          out.push(
            ...parseTypstInlines(m[2] ?? '').map((node) => ({
              ...node,
              marks: [...(node.marks ?? []), { type }],
            })),
          );
        },
      },
      {
        // Styled underline emitted by the serializer (double = nested
        // offset underline; wavy = marker comment inside).
        re: /^#underline\(offset: [0-9.]+pt\)\[#underline(?:\(stroke: \(((?:[^()]|\([^)]*\))*)\)\))?\[([^\]]*)\]\]/,
        handle: (m) => {
          const colour = /paint: rgb\("(#[0-9a-fA-F]{6})"\)/.exec(m[1] ?? '')?.[1];
          out.push(
            ...parseTypstInlines(m[2] ?? '').map((node) => ({
              ...node,
              marks: [
                ...(node.marks ?? []),
                { type: 'underline' },
                {
                  type: 'characterFormat',
                  attrs: {
                    fontFamily: null,
                    fontSizePt: null,
                    underlineStyle: 'double',
                    underlineColor: colour?.toLowerCase() ?? null,
                  },
                },
              ],
            })),
          );
        },
      },
      {
        re: /^#underline\(stroke: \(((?:[^()]|\([^)]*\))*)\)\)\[(?:\/\* underline-style: wavy \*\/)?((?:[^[\]]|\[[^\]]*\])*)\]/,
        handle: (m) => {
          const colour = /paint: rgb\("(#[0-9a-fA-F]{6})"\)/.exec(m[1] ?? '')?.[1];
          const dash = /dash: "([a-z-]+)"/.exec(m[1] ?? '')?.[1] ?? null;
          const wavy = m[0].includes('underline-style: wavy');
          out.push(
            ...parseTypstInlines(m[2] ?? '').map((node) => ({
              ...node,
              marks: [
                ...(node.marks ?? []),
                { type: 'underline' },
                {
                  type: 'characterFormat',
                  attrs: {
                    fontFamily: null,
                    fontSizePt: null,
                    underlineStyle: wavy ? 'wavy' : underlineStyleFromTypstDash(dash),
                    underlineColor: colour?.toLowerCase() ?? null,
                  },
                },
              ],
            })),
          );
        },
      },
      {
        // #text(font: "…", size: Npt, fill: rgb("…"))[…] in any subset/order.
        re: /^#text\(((?:[^()]|\([^)]*\))*)\)\[((?:[^[\]]|\[(?:[^[\]]|\[[^\]]*\])*\])*)\]/,
        handle: (m) => {
          const font = /font: "((?:[^"\\]|\\.)*)"/.exec(m[1] ?? '')?.[1];
          const size = /size: ([0-9.]+)pt/.exec(m[1] ?? '')?.[1];
          const tracking = /tracking: (-?[0-9.]+)pt/.exec(m[1] ?? '')?.[1];
          const kerning = /kerning: true/.test(m[1] ?? '');
          const fill = /fill: rgb\("(#[0-9a-fA-F]{6})"\)/.exec(m[1] ?? '')?.[1];
          const featureDict = /features: \(([^)]*)\)/.exec(m[1] ?? '')?.[1];
          const featureMap: Record<string, number> = {};
          if (featureDict) {
            for (const entry of featureDict.matchAll(/"([a-z0-9]{4})":\s*([01])/g)) {
              featureMap[entry[1] ?? ''] = Number(entry[2]);
            }
          }
          const openType = characterFormatFromOpenTypeFeatures(featureMap);
          const lang = /lang: "([a-z]{2,3})"/.exec(m[1] ?? '')?.[1];
          const region = /region: "([A-Z]{2})"/.exec(m[1] ?? '')?.[1];
          const language = lang ? (region ? `${lang}-${region}` : lang) : null;
          out.push(
            ...parseTypstInlines(m[2] ?? '').map((node) => {
              const marks = [...(node.marks ?? [])];
              if (font || size || tracking || kerning || featureDict || language) {
                marks.push({
                  type: 'characterFormat',
                  attrs: {
                    fontFamily: font ? unescapeTypst(font) : null,
                    fontSizePt: size ? Number(size) : null,
                    underlineStyle: null,
                    underlineColor: null,
                    spacingPt: tracking ? Number(tracking) : null,
                    // Typst kerning is boolean; Word's size threshold
                    // re-imports as the 12pt dialog default.
                    kerningPt: kerning ? 12 : null,
                    ...openType,
                    language,
                  },
                });
              }
              if (fill) marks.push({ type: 'textColour', attrs: { color: fill } });
              return { ...node, marks };
            }),
          );
        },
      },
      {
        re: /^#(highlight|text)\(fill: rgb\("(#[0-9a-fA-F]{6})"\)\)\[([^\]]*)\]/,
        handle: (m) =>
          out.push(
            ...parseTypstInlines(m[3] ?? '').map((node) => ({
              ...node,
              marks:
                m[1] === 'highlight'
                  ? [...(node.marks ?? []), { type: 'highlight', attrs: { color: m[2] } }]
                  : [...(node.marks ?? []), { type: 'textColour', attrs: { color: m[2] } }],
            })),
          ),
      },
      {
        re: /^#image\("((?:[^"\\]|\\.)*)"(?:\s*,\s*alt:\s*"((?:[^"\\]|\\.)*)")?\)/,
        handle: (m) => out.push({ type: 'image', attrs: { src: m[1], alt: m[2] ?? '' } }),
      },
      {
        re: /^\*([^*]+)\*/,
        handle: (m) =>
          out.push(
            ...parseTypstInlines(m[1] ?? '').map((node) => ({
              ...node,
              marks: [...(node.marks ?? []), { type: 'bold' }],
            })),
          ),
      },
      {
        re: /^_([^_]+)_/,
        handle: (m) =>
          out.push(
            ...parseTypstInlines(m[1] ?? '').map((node) => ({
              ...node,
              marks: [...(node.marks ?? []), { type: 'italic' }],
            })),
          ),
      },
      {
        re: /^`([^`]+)`/,
        handle: (m) => out.push(textNode(m[1] ?? '', [{ type: 'code' }])),
      },
    ];
    // Character-advanced wrappers (#box effect/shading/border, #scale,
    // #move) nest arbitrarily deep, so scan balanced brackets instead
    // of matching content with a regex.
    const wrapperHead = /^#(box|scale|move|par)/.exec(rest);
    let wrapper: { name: string; args: string; open: number } | null = null;
    if (wrapperHead) {
      let i = wrapperHead[0].length;
      let args = '';
      if (rest[i] === '(') {
        let parenDepth = 0;
        const start = i;
        for (; i < rest.length; i++) {
          if (rest[i] === '(') parenDepth++;
          else if (rest[i] === ')' && --parenDepth === 0) {
            i++;
            break;
          }
        }
        args = rest.slice(start, i);
      }
      if (rest[i] === '[') wrapper = { name: wrapperHead[1] ?? '', args, open: i };
    }
    if (wrapper) {
      const open = wrapper.open;
      let depth = 0;
      let close = -1;
      for (let i = open; i < rest.length; i++) {
        if (rest[i] === '[') depth++;
        else if (rest[i] === ']' && --depth === 0) {
          close = i;
          break;
        }
      }
      if (close > open) {
        let inner = rest.slice(open + 1, close);
        const args = wrapper.args;
        let attrs: Record<string, unknown> | null = null;
        const effect =
          /^\/\* text-effect: (outline|shadow|reflection|glow) (#[0-9a-fA-F]{6}) \*\//.exec(inner);
        const enclose = /^\/\* enclose: (circle|box|triangle|diamond) (shrink|enlarge) \*\//.exec(
          inner,
        );
        const ruby = /^\/\* ruby: (left|center|right|distributed) (\S+) \*\//.exec(inner);
        const eastAsian = /^\/\* east-asian: (horizontal-in-vertical|combine-characters) \*\//.exec(
          inner,
        );
        if (wrapper.name === 'par') {
          // Fit Text justification wrapper: transparent inline.
          attrs = {};
        } else if (wrapper.name === 'box' && ruby) {
          // Inner is the serializer's guide stack; the base run is
          // its last content argument. Scan balanced brackets from
          // the stack's opening paren, splitting top-level commas.
          const stack = inner.slice(ruby[0].length);
          const openParen = stack.indexOf('(');
          let base = stack;
          if (stack.startsWith('#stack') && openParen > 0) {
            let paren = 0;
            let bracket = 0;
            let argStart = openParen + 1;
            const argsList: string[] = [];
            for (let i = openParen; i < stack.length; i++) {
              const ch = stack[i];
              if (ch === '(') paren++;
              else if (ch === ')') {
                if (--paren === 0) {
                  argsList.push(stack.slice(argStart, i));
                  break;
                }
              } else if (ch === '[') bracket++;
              else if (ch === ']') bracket--;
              else if (ch === ',' && paren === 1 && bracket === 0) {
                argsList.push(stack.slice(argStart, i));
                argStart = i + 1;
              }
            }
            const last = (argsList[argsList.length - 1] ?? '').trim();
            if (last.startsWith('[') && last.endsWith(']')) base = last.slice(1, -1);
          }
          attrs = { rubyText: decodeURIComponent(ruby[2] ?? ''), rubyAlign: ruby[1] };
          inner = base;
        } else if (wrapper.name === 'box' && eastAsian) {
          attrs = { eastAsianLayout: eastAsian[1] };
          inner = inner.slice(eastAsian[0].length);
        } else if (wrapper.name === 'box' && enclose) {
          attrs = { enclose: enclose[1], encloseStyle: enclose[2] };
          inner = inner.slice(enclose[0].length);
        } else if (wrapper.name === 'box' && effect) {
          attrs = { textEffect: effect[1], effectColor: effect[2]!.toLowerCase() };
          inner = inner.slice(effect[0].length);
        } else if (wrapper.name === 'box' && args) {
          const fill = /fill: rgb\("(#[0-9a-fA-F]{6})"\)/.exec(args)?.[1];
          const stroke = /stroke: \(paint: rgb\("(#[0-9a-fA-F]{6})"\)/.exec(args)?.[1];
          const fitWidth = /width: ([0-9.]+)cm/.exec(args)?.[1];
          if (fill || stroke || fitWidth) {
            attrs = {
              shadingColor: fill?.toLowerCase() ?? null,
              borderColor: stroke?.toLowerCase() ?? null,
              fitTextWidthCm: fitWidth ? Number(fitWidth) : null,
            };
          }
        } else if (wrapper.name === 'scale') {
          const scale = /x: ([0-9.]+)%/.exec(args)?.[1];
          if (scale) attrs = { scalePercent: Number(scale) };
        } else if (wrapper.name === 'move') {
          const dy = /dy: (-?[0-9.]+)pt/.exec(args)?.[1];
          if (dy) attrs = { positionPt: -Number(dy) };
        }
        if (attrs) {
          out.push(
            ...parseTypstInlines(inner).map((node) => ({
              ...node,
              marks: [...(node.marks ?? []), { type: 'characterFormat', attrs }],
            })),
          );
          rest = rest.slice(close + 1);
          continue;
        }
      }
    }
    let matched = false;
    for (const { re, handle } of patterns) {
      const m = re.exec(rest);
      if (m) {
        handle(m);
        rest = rest.slice(m[0].length);
        matched = true;
        break;
      }
    }
    if (matched) continue;
    // Consume up to the next markup starter.
    const next = rest.slice(1).search(/(?<!\\)[#*_`$]/);
    const take = next === -1 ? rest.length : next + 1;
    push(rest.slice(0, take));
    rest = rest.slice(take);
  }
  // Nested #text/#underline wrappers each contribute a characterFormat
  // mark; merge them into one (non-null attrs win) per text node.
  return out.map((node) => {
    const character = (node.marks ?? []).filter((mark) => mark.type === 'characterFormat');
    if (character.length < 2) return node;
    const merged: Record<string, unknown> = {};
    for (const mark of character) {
      for (const [key, value] of Object.entries(mark.attrs ?? {})) {
        if (value !== null && value !== undefined) merged[key] = value;
      }
    }
    return {
      ...node,
      marks: [
        ...(node.marks ?? []).filter((mark) => mark.type !== 'characterFormat'),
        { type: 'characterFormat', attrs: merged },
      ],
    };
  });
}
