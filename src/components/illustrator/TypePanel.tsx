import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { NumericInput } from '@/components/NumericInput';
import { Button } from '@/components/ui/button';
import {
  type CharacterAttrs,
  newId,
  nodeSubpaths,
  type ParagraphAlign,
  type ParagraphAttrs,
  type TextNode,
  type VectorDocument,
} from '@/lib/illustrator/model';
import {
  breakThread,
  changeCase,
  convertTextMode,
  createOutlines,
  linkThread,
  resolveTextAttrs,
  smartPunctuation,
} from '@/lib/illustrator/text';
import {
  defaultHyphenationOptions,
  defaultJustificationOptions,
  defaultKeepOptions,
  defaultTypeAreaOptions,
  fitHeadlineSize,
  redefineCharacterStyle,
  redefineParagraphStyle,
  setTouchTypeChar,
  spellcheck,
  threadPorts,
} from '@/lib/illustrator/type-system';
import { useTRPC } from '@/lib/trpc';
import { panelHeading, panelSection } from './panel-controls';

const FEATURES: [string, string][] = [
  ['liga', 'Standard ligatures'],
  ['dlig', 'Discretionary ligatures'],
  ['calt', 'Contextual alternates'],
  ['swsh', 'Swash'],
  ['salt', 'Stylistic alternates'],
  ['titl', 'Titling alternates'],
  ['ordn', 'Ordinals'],
  ['frac', 'Fractions'],
  ['zero', 'Slashed zero'],
  ['tnum', 'Tabular figures'],
  ['pnum', 'Proportional figures'],
  ['lnum', 'Lining figures'],
  ['onum', 'Oldstyle figures'],
  ['sups', 'Superscript'],
  ['subs', 'Subscript'],
  ['numr', 'Numerator'],
  ['dnom', 'Denominator'],
  ['sinf', 'Scientific inferiors'],
  ['ss01', 'Stylistic set 1'],
  ['ss02', 'Stylistic set 2'],
  ['ss03', 'Stylistic set 3'],
  ['ss04', 'Stylistic set 4'],
  ['ss05', 'Stylistic set 5'],
  ...Array.from({ length: 15 }, (_, i) => {
    const n = i + 6;
    return [`ss${String(n).padStart(2, '0')}`, `Stylistic set ${n}`] as [string, string];
  }),
];

function Num({
  label,
  value,
  step = 1,
  onCommit,
}: {
  label: string;
  value: number;
  step?: number | undefined;
  onCommit: (v: number) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex items-center justify-between gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <NumericInput
        id={id}
        aria-label={label}
        step={step}
        value={value}
        className="h-7 w-20 px-1 py-0.5 text-right text-xs"
        onChange={(v) => {
          if (v !== value) onCommit(v);
        }}
      />
    </label>
  );
}
function Sel({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: [string, string][];
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <select
        value={value}
        className="max-w-36 rounded border bg-transparent px-1 py-0.5"
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}
function Check({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-(--inspector-row-gap) text-(length:--inspector-label-font-size)">
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}
const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className={`${panelSection} border-b`}>
    <div className={panelHeading}>{title}</div>
    {children}
  </div>
);

export function TypePanel({
  doc,
  node,
  selection,
  onDoc,
  onApplyText,
  onStatus,
}: {
  doc: VectorDocument;
  node: TextNode | null;
  selection: { id: string; kind: string }[];
  onDoc: (doc: VectorDocument) => void;
  onApplyText: (doc: VectorDocument, nodeId: string) => void;
  onStatus: (status: string) => void;
}) {
  const trpc = useTRPC();
  const fontsQuery = useQuery({ ...trpc.illustrator.fonts.queryOptions(), retry: false });
  const [glyphQuery, setGlyphQuery] = useState('');
  const { character, paragraph } = node
    ? resolveTextAttrs(doc, node)
    : { character: null, paragraph: null };
  const glyphsQuery = useQuery({
    ...trpc.illustrator.glyphs.queryOptions({
      fontFamily: character?.fontFamily ?? 'Noto Sans',
      query: glyphQuery,
      offset: 0,
      limit: 96,
    }),
    retry: false,
    enabled: Boolean(node),
  });
  if (!node || !character || !paragraph) {
    return (
      <p className="p-3 text-sm text-muted-foreground">
        Select a type object, or use the Type tool (T): click for point type, drag for area type.
      </p>
    );
  }
  const setChar = (patch: Partial<CharacterAttrs>) =>
    onApplyText(
      {
        ...doc,
        nodes: doc.nodes.map((n) =>
          n.id === node.id && n.kind === 'text'
            ? {
                ...n,
                fontSize: patch.fontSize ?? n.fontSize,
                character: { ...n.character, ...patch },
                glyphSubpaths: undefined,
              }
            : n,
        ),
      },
      node.id,
    );
  const setPara = (patch: Partial<ParagraphAttrs>) =>
    onApplyText(
      {
        ...doc,
        nodes: doc.nodes.map((n) =>
          n.id === node.id && n.kind === 'text'
            ? { ...n, paragraph: { ...n.paragraph, ...patch }, glyphSubpaths: undefined }
            : n,
        ),
      },
      node.id,
    );
  const setText = (text: string) =>
    onApplyText(
      {
        ...doc,
        nodes: doc.nodes.map((n) =>
          n.id === node.id && n.kind === 'text'
            ? { ...n, text, name: text.slice(0, 24) || n.name, glyphSubpaths: undefined }
            : n,
        ),
      },
      node.id,
    );
  const replaceNode = (next: TextNode) =>
    onApplyText({ ...doc, nodes: doc.nodes.map((n) => (n.id === node.id ? next : n)) }, node.id);
  const fonts = fontsQuery.data ?? [{ family: 'Noto Sans', styles: ['Regular'] }];
  const availableFeatures = new Set(glyphsQuery.data?.features ?? []);
  const axes = (glyphsQuery.data?.axes ?? {}) as Record<
    string,
    { min: number; max: number; default: number }
  >;
  const areaSelection = selection.filter((s) => s.kind === 'text');

  return (
    <div>
      <Section title="Type object">
        <textarea
          className="w-full rounded border bg-transparent p-1.5 text-sm"
          rows={3}
          defaultValue={node.text}
          key={node.id + node.text}
          aria-label="Text content"
          onBlur={(e) => e.target.value !== node.text && setText(e.target.value)}
        />
        <Sel
          label="Mode"
          value={node.mode ?? 'point'}
          options={[
            ['point', 'Point type'],
            ['area', 'Area type'],
            ['path', 'Type on a path'],
            ['vertical', 'Vertical type'],
          ]}
          onChange={(v) =>
            replaceNode({ ...node, mode: v as TextNode['mode'], glyphSubpaths: undefined })
          }
        />
        {(node.mode ?? 'point') === 'area' && (
          <>
            <Num
              label="Width"
              value={node.width ?? 300}
              onCommit={(v) => replaceNode({ ...node, width: v })}
            />
            <Num
              label="Height"
              value={node.height ?? 200}
              onCommit={(v) => replaceNode({ ...node, height: v })}
            />
            {node.overflowText && (
              <p className="text-xs text-destructive">Overset text: “{node.overflowText}”</p>
            )}
          </>
        )}
        {(node.mode ?? 'point') === 'path' && (
          <>
            <Sel
              label="Effect"
              value={node.pathEffect ?? 'rainbow'}
              options={[
                ['rainbow', 'Rainbow'],
                ['skew', 'Skew'],
                ['ribbon', '3D ribbon'],
                ['stair', 'Stair step'],
                ['gravity', 'Gravity'],
              ]}
              onChange={(v) =>
                replaceNode({
                  ...node,
                  pathEffect: v as TextNode['pathEffect'],
                  glyphSubpaths: undefined,
                })
              }
            />
            <Check
              label="Flip across path"
              value={Boolean(node.pathFlip)}
              onChange={(v) => replaceNode({ ...node, pathFlip: v, glyphSubpaths: undefined })}
            />
            <Num
              label="Spacing"
              value={node.pathSpacing ?? 0}
              onCommit={(v) => replaceNode({ ...node, pathSpacing: v, glyphSubpaths: undefined })}
            />
            <Num
              label="Start bracket"
              value={node.pathStartBracket ?? 0}
              onCommit={(v) =>
                replaceNode({ ...node, pathStartBracket: v, glyphSubpaths: undefined })
              }
            />
            <Num
              label="End bracket"
              value={node.pathEndBracket ?? 0}
              onCommit={(v) =>
                replaceNode({ ...node, pathEndBracket: v, glyphSubpaths: undefined })
              }
            />
            <Num
              label="Start offset"
              value={node.pathStartOffset ?? 0}
              onCommit={(v) =>
                replaceNode({ ...node, pathStartOffset: v, glyphSubpaths: undefined })
              }
            />
          </>
        )}
        <div className="flex flex-wrap gap-1 pt-1">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              onDoc({
                ...doc,
                nodes: doc.nodes.map((n) => (n.id === node.id ? createOutlines(node) : n)),
              });
              onStatus('Created outlines');
            }}
          >
            Create outlines
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              replaceNode(
                convertTextMode(node, (node.mode ?? 'point') === 'area' ? 'point' : 'area'),
              )
            }
          >
            Convert to {(node.mode ?? 'point') === 'area' ? 'point' : 'area'} type
          </Button>
          {areaSelection.length === 2 && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                onApplyText(
                  linkThread(doc, areaSelection[0].id, areaSelection[1].id),
                  areaSelection[0].id,
                );
                onStatus('Threaded text linked');
              }}
            >
              Link thread
            </Button>
          )}
          {node.threadNextId && (
            <Button size="sm" variant="outline" onClick={() => onDoc(breakThread(doc, node.id))}>
              Break thread
            </Button>
          )}
        </div>
      </Section>

      <Section title="Character">
        <Sel
          label="Font"
          value={character.fontFamily}
          options={fonts.map((f) => [f.family, f.family])}
          onChange={(v) => setChar({ fontFamily: v })}
        />
        <Sel
          label="Style"
          value={character.fontStyle ?? 'Regular'}
          options={(
            fonts.find((f) => f.family === character.fontFamily)?.styles ?? ['Regular']
          ).map((style) => [style, style])}
          onChange={(v) => setChar({ fontStyle: v })}
        />
        <Num
          label="Size (pt)"
          value={character.fontSize}
          onCommit={(v) => setChar({ fontSize: v })}
        />
        <Num
          label="Leading (0=auto)"
          value={character.leading}
          onCommit={(v) => setChar({ leading: v })}
        />
        <Num
          label="Tracking (‰ em)"
          value={character.tracking}
          step={10}
          onCommit={(v) => setChar({ tracking: v })}
        />
        <Num
          label="Baseline shift"
          value={character.baselineShift}
          onCommit={(v) => setChar({ baselineShift: v })}
        />
        <Num
          label="Horizontal scale %"
          value={character.horizontalScale}
          onCommit={(v) => setChar({ horizontalScale: v })}
        />
        <Num
          label="Vertical scale %"
          value={character.verticalScale}
          onCommit={(v) => setChar({ verticalScale: v })}
        />
        <Num
          label="Character rotation°"
          value={character.rotation}
          onCommit={(v) => setChar({ rotation: v })}
        />
        <Sel
          label="Caps"
          value={character.caps}
          options={[
            ['none', 'Normal'],
            ['all', 'All caps'],
            ['small', 'Small caps'],
          ]}
          onChange={(v) => setChar({ caps: v as CharacterAttrs['caps'] })}
        />
        <Sel
          label="Position"
          value={character.position}
          options={[
            ['normal', 'Normal'],
            ['superscript', 'Superscript'],
            ['subscript', 'Subscript'],
          ]}
          onChange={(v) => setChar({ position: v as CharacterAttrs['position'] })}
        />
        <Sel
          label="Kerning"
          value={character.kerning}
          options={[
            ['metrics', 'Metrics'],
            ['optical', 'Optical'],
            ['manual', 'Manual (off)'],
          ]}
          onChange={(v) => setChar({ kerning: v as CharacterAttrs['kerning'] })}
        />
        <div className="flex gap-4">
          <Check
            label="Underline"
            value={character.underline}
            onChange={(v) => setChar({ underline: v })}
          />
          <Check
            label="Strikethrough"
            value={character.strikethrough}
            onChange={(v) => setChar({ strikethrough: v })}
          />
        </div>
        <Num
          label="Underline offset"
          value={character.underlineOffset ?? 2}
          step={0.5}
          onCommit={(v) => setChar({ underlineOffset: v })}
        />
        <Num
          label="Strikethrough offset"
          value={character.strikethroughOffset ?? 0}
          step={0.5}
          onCommit={(v) => setChar({ strikethroughOffset: v })}
        />
        {Object.entries(axes).map(([tag, axis]) => (
          <label key={tag} className="flex items-center justify-between gap-2 text-xs">
            <span className="text-muted-foreground">Axis {tag}</span>
            <input
              type="range"
              min={axis.min}
              max={axis.max}
              defaultValue={character.variations[tag] ?? axis.default}
              onMouseUp={(e) =>
                setChar({
                  variations: {
                    ...character.variations,
                    [tag]: Number((e.target as HTMLInputElement).value),
                  },
                })
              }
            />
          </label>
        ))}
      </Section>

      <Section title="Paragraph">
        <Sel
          label="Align"
          value={paragraph.align}
          options={[
            ['left', 'Left'],
            ['center', 'Centre'],
            ['right', 'Right'],
            ['justify-last-left', 'Justify, last left'],
            ['justify-last-center', 'Justify, last centre'],
            ['justify-last-right', 'Justify, last right'],
            ['justify-all', 'Justify all'],
          ]}
          onChange={(v) => setPara({ align: v as ParagraphAlign })}
        />
        <Num
          label="First-line indent"
          value={paragraph.firstLineIndent}
          onCommit={(v) => setPara({ firstLineIndent: v })}
        />
        <Num
          label="Left indent"
          value={paragraph.leftIndent}
          onCommit={(v) => setPara({ leftIndent: v })}
        />
        <Num
          label="Right indent"
          value={paragraph.rightIndent}
          onCommit={(v) => setPara({ rightIndent: v })}
        />
        <Num
          label="Space before"
          value={paragraph.spaceBefore}
          onCommit={(v) => setPara({ spaceBefore: v })}
        />
        <Num
          label="Space after"
          value={paragraph.spaceAfter}
          onCommit={(v) => setPara({ spaceAfter: v })}
        />
        <Sel
          label="List"
          value={paragraph.list}
          options={[
            ['none', 'None'],
            ['bullet', 'Bullets'],
            ['number', 'Numbering'],
          ]}
          onChange={(v) => setPara({ list: v as ParagraphAttrs['list'] })}
        />
        <Sel
          label="Language"
          value={paragraph.language}
          options={[
            ['en', 'English'],
            ['cs', 'Čeština'],
            ['sk', 'Slovenčina'],
            ['de', 'Deutsch'],
          ]}
          onChange={(v) => setPara({ language: v })}
        />
        <div className="flex gap-4">
          <Check
            label="Hyphenate"
            value={paragraph.hyphenate}
            onChange={(v) => setPara({ hyphenate: v })}
          />
          <Check
            label="Hanging punctuation"
            value={paragraph.hangingPunctuation}
            onChange={(v) => setPara({ hangingPunctuation: v })}
          />
        </div>
      </Section>

      <Section title="OpenType">
        <div className="grid grid-cols-1 gap-1">
          {FEATURES.filter(
            ([tag]) => availableFeatures.size === 0 || availableFeatures.has(tag),
          ).map(([tag, label]) => (
            <Check
              key={tag}
              label={`${label} (${tag})`}
              value={Boolean(character.features[tag])}
              onChange={(v) => setChar({ features: { ...character.features, [tag]: v } })}
            />
          ))}
        </div>
      </Section>

      <Section title="Styles">
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const name = window.prompt('Character style name');
              if (!name) return;
              const id = newId('charstyle');
              onDoc({
                ...doc,
                characterStyles: [...doc.characterStyles, { id, name, attrs: { ...character } }],
                nodes: doc.nodes.map((n) =>
                  n.id === node.id && n.kind === 'text' ? { ...n, characterStyleId: id } : n,
                ),
              });
            }}
          >
            New character style
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const name = window.prompt('Paragraph style name');
              if (!name) return;
              const id = newId('parastyle');
              onDoc({
                ...doc,
                paragraphStyles: [
                  ...doc.paragraphStyles,
                  { id, name, attrs: { ...paragraph }, character: { ...character } },
                ],
                nodes: doc.nodes.map((n) =>
                  n.id === node.id && n.kind === 'text' ? { ...n, paragraphStyleId: id } : n,
                ),
              });
            }}
          >
            New paragraph style
          </Button>
        </div>
        {doc.characterStyles.map((style) => (
          <div key={style.id} className="flex items-center justify-between text-xs">
            <button
              type="button"
              className="hover:underline"
              onClick={() =>
                replaceNode({
                  ...node,
                  characterStyleId: style.id,
                  character: undefined,
                  glyphSubpaths: undefined,
                })
              }
            >
              {style.name}
              {node.characterStyleId === style.id ? (node.character ? ' +' : ' ✓') : ''}
            </button>
            <button
              type="button"
              aria-label={`Delete ${style.name}`}
              onClick={() =>
                onDoc({
                  ...doc,
                  characterStyles: doc.characterStyles.filter((s) => s.id !== style.id),
                })
              }
            >
              ×
            </button>
          </div>
        ))}
        {doc.paragraphStyles.map((style) => (
          <div key={style.id} className="flex items-center justify-between text-xs">
            <button
              type="button"
              className="hover:underline"
              onClick={() =>
                replaceNode({
                  ...node,
                  paragraphStyleId: style.id,
                  paragraph: undefined,
                  character: undefined,
                  glyphSubpaths: undefined,
                })
              }
            >
              ¶ {style.name}
              {node.paragraphStyleId === style.id ? (node.paragraph ? ' +' : ' ✓') : ''}
            </button>
            <button
              type="button"
              aria-label={`Delete ${style.name}`}
              onClick={() =>
                onDoc({
                  ...doc,
                  paragraphStyles: doc.paragraphStyles.filter((s) => s.id !== style.id),
                })
              }
            >
              ×
            </button>
          </div>
        ))}
        {(node.characterStyleId || node.paragraphStyleId) && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              replaceNode({
                ...node,
                character: undefined,
                paragraph: undefined,
                glyphSubpaths: undefined,
              })
            }
          >
            Clear overrides
          </Button>
        )}
        <div className="flex flex-wrap gap-1">
          {node.characterStyleId && (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onApplyText(
                  redefineCharacterStyle(doc, node.characterStyleId ?? '', node.id),
                  node.id,
                )
              }
            >
              Redefine character style
            </Button>
          )}
          {node.paragraphStyleId && (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onApplyText(
                  redefineParagraphStyle(doc, node.paragraphStyleId ?? '', node.id),
                  node.id,
                )
              }
            >
              Redefine paragraph style
            </Button>
          )}
        </div>
      </Section>

      <Section title="Text">
        <div className="flex flex-wrap gap-1">
          {(
            [
              ['upper', 'UPPER'],
              ['lower', 'lower'],
              ['title', 'Title Case'],
              ['sentence', 'Sentence case'],
            ] as const
          ).map(([mode, label]) => (
            <Button
              key={mode}
              size="sm"
              variant="outline"
              onClick={() => setText(changeCase(node.text, mode))}
            >
              {label}
            </Button>
          ))}
          <Button size="sm" variant="outline" onClick={() => setText(smartPunctuation(node.text))}>
            Smart punctuation
          </Button>
        </div>
      </Section>

      <Section title="Type area & wrap">
        {(() => {
          const area = node.typeArea ?? defaultTypeAreaOptions();
          const setArea = (patch: Partial<typeof area>) =>
            replaceNode({ ...node, typeArea: { ...area, ...patch }, glyphSubpaths: undefined });
          const ports = threadPorts(doc).find((port) => port.nodeId === node.id);
          return (
            <>
              <Num
                label="Rows"
                value={area.rows}
                onCommit={(v) => setArea({ rows: Math.max(1, v) })}
              />
              <Num
                label="Columns"
                value={area.columns}
                onCommit={(v) => setArea({ columns: Math.max(1, v) })}
              />
              <Num
                label="Row gutter"
                value={area.rowGutter}
                onCommit={(v) => setArea({ rowGutter: v })}
              />
              <Num
                label="Column gutter"
                value={area.columnGutter}
                onCommit={(v) => setArea({ columnGutter: v })}
              />
              <Num
                label="Inset spacing"
                value={area.insetSpacing}
                onCommit={(v) => setArea({ insetSpacing: v })}
              />
              <Sel
                label="First baseline"
                value={area.firstBaseline}
                options={[
                  ['ascent', 'Ascent'],
                  ['cap-height', 'Cap height'],
                  ['leading', 'Leading'],
                  ['x-height', 'x-height'],
                  ['em-box', 'Em box'],
                  ['fixed', 'Fixed'],
                ]}
                onChange={(v) => setArea({ firstBaseline: v as typeof area.firstBaseline })}
              />
              <Sel
                label="Auto-size"
                value={area.autoSize}
                options={[
                  ['none', 'None'],
                  ['height', 'Height'],
                  ['width', 'Width'],
                  ['both', 'Both'],
                ]}
                onChange={(v) => setArea({ autoSize: v as typeof area.autoSize })}
              />
              <Sel
                label="Text flow"
                value={area.flow}
                options={[
                  ['columns-first', 'Columns first'],
                  ['rows-first', 'Rows first'],
                ]}
                onChange={(v) => setArea({ flow: v as typeof area.flow })}
              />
              <div className="flex flex-wrap gap-1 pt-1">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const size = fitHeadlineSize(
                      node.text,
                      node.width ?? 300,
                      (s) => (t) => t.length * s * 0.52,
                    );
                    setChar({ fontSize: size });
                    onStatus(`Fit headline: ${size}pt`);
                  }}
                >
                  Fit headline
                </Button>
                {selection.some((sel) => sel.id !== node.id) && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const host = doc.nodes.find(
                        (n) => n.id !== node.id && selection.some((sel) => sel.id === n.id),
                      );
                      if (host)
                        replaceNode({
                          ...node,
                          mode: 'area',
                          areaPathSubpaths: nodeSubpaths(host),
                          glyphSubpaths: undefined,
                        });
                      onStatus('Area type inside selected path');
                    }}
                  >
                    Type inside selected path
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    replaceNode({
                      ...node,
                      wrap: node.wrap
                        ? undefined
                        : {
                            offset: 6,
                            invert: false,
                            aroundNodeId: selection.find((sel) => sel.id !== node.id)?.id,
                          },
                    })
                  }
                >
                  {node.wrap ? 'Release text wrap' : 'Make text wrap'}
                </Button>
              </div>
              {node.wrap && (
                <>
                  <Num
                    label="Wrap offset"
                    value={node.wrap.offset}
                    onCommit={(v) =>
                      replaceNode({
                        ...node,
                        wrap: {
                          aroundNodeId: node.wrap?.aroundNodeId,
                          offset: v,
                          invert: node.wrap?.invert ?? false,
                        },
                      })
                    }
                  />
                  <Check
                    label="Invert wrap"
                    value={node.wrap.invert}
                    onChange={(v) =>
                      replaceNode({
                        ...node,
                        wrap: {
                          aroundNodeId: node.wrap?.aroundNodeId,
                          offset: node.wrap?.offset ?? 6,
                          invert: v,
                        },
                      })
                    }
                  />
                </>
              )}
              {ports && (
                <p className="text-xs text-muted-foreground">
                  Thread ports: in {ports.inPort} · out {ports.outPort}
                </p>
              )}
            </>
          );
        })()}
      </Section>

      <Section title="Composer, hyphenation & justification">
        <Sel
          label="Composer"
          value={paragraph.composer ?? 'paragraph'}
          options={[
            ['paragraph', 'Paragraph (optimum-fit)'],
            ['single-line', 'Single-line'],
          ]}
          onChange={(v) => setPara({ composer: v as ParagraphAttrs['composer'] })}
        />
        {(() => {
          const h = paragraph.hyphenation ?? defaultHyphenationOptions();
          const setH = (patch: Partial<typeof h>) => setPara({ hyphenation: { ...h, ...patch } });
          const j = paragraph.justification ?? defaultJustificationOptions();
          const setJ = (patch: Partial<typeof j>) => setPara({ justification: { ...j, ...patch } });
          const keep = paragraph.keep ?? defaultKeepOptions();
          const setKeep = (patch: Partial<typeof keep>) => setPara({ keep: { ...keep, ...patch } });
          return (
            <>
              <Num
                label="Words longer than"
                value={h.wordsLongerThan}
                onCommit={(v) => setH({ wordsLongerThan: v })}
              />
              <Num
                label="After first letters"
                value={h.afterFirst}
                onCommit={(v) => setH({ afterFirst: v })}
              />
              <Num
                label="Before last letters"
                value={h.beforeLast}
                onCommit={(v) => setH({ beforeLast: v })}
              />
              <Num
                label="Hyphen limit"
                value={h.hyphenLimit}
                onCommit={(v) => setH({ hyphenLimit: v })}
              />
              <Num
                label="Hyphenation zone"
                value={h.hyphenationZone}
                onCommit={(v) => setH({ hyphenationZone: v })}
              />
              <Num
                label="Spacing↔hyphens (0–1)"
                value={h.slider}
                step={0.1}
                onCommit={(v) => setH({ slider: Math.max(0, Math.min(1, v)) })}
              />
              <Check
                label="Hyphenate capitalised"
                value={h.hyphenateCapitalised}
                onChange={(v) => setH({ hyphenateCapitalised: v })}
              />
              <Num
                label="Word spacing min %"
                value={j.wordSpacingMin}
                onCommit={(v) => setJ({ wordSpacingMin: v })}
              />
              <Num
                label="Word spacing desired %"
                value={j.wordSpacingDesired}
                onCommit={(v) => setJ({ wordSpacingDesired: v })}
              />
              <Num
                label="Word spacing max %"
                value={j.wordSpacingMax}
                onCommit={(v) => setJ({ wordSpacingMax: v })}
              />
              <Num
                label="Letter spacing max %"
                value={j.letterSpacingMax}
                onCommit={(v) => setJ({ letterSpacingMax: v })}
              />
              <Num
                label="Glyph scaling min %"
                value={j.glyphScalingMin}
                onCommit={(v) => setJ({ glyphScalingMin: v })}
              />
              <Num
                label="Glyph scaling max %"
                value={j.glyphScalingMax}
                onCommit={(v) => setJ({ glyphScalingMax: v })}
              />
              <Num
                label="Auto leading %"
                value={j.autoLeadingPercent}
                onCommit={(v) => setJ({ autoLeadingPercent: v })}
              />
              <Num
                label="Keep with next (lines)"
                value={keep.keepWithNext}
                onCommit={(v) => setKeep({ keepWithNext: v })}
              />
              <Num
                label="Widow control"
                value={keep.widowControl}
                onCommit={(v) => setKeep({ widowControl: v })}
              />
              <Num
                label="Orphan control"
                value={keep.orphanControl}
                onCommit={(v) => setKeep({ orphanControl: v })}
              />
              <Check
                label="Keep lines together"
                value={keep.keepLinesTogether}
                onChange={(v) => setKeep({ keepLinesTogether: v })}
              />
            </>
          );
        })()}
      </Section>

      <Section title="Story, tabs & Touch Type">
        <Sel
          label="Text direction"
          value={node.story?.textDirection ?? 'ltr'}
          options={[
            ['ltr', 'Left to right'],
            ['rtl', 'Right to left'],
          ]}
          onChange={(v) =>
            replaceNode({
              ...node,
              story: {
                opticalAlignment: node.story?.opticalAlignment ?? false,
                storyDirection: node.story?.storyDirection ?? 'horizontal',
                textDirection: v as 'ltr' | 'rtl',
              },
            })
          }
        />
        <Check
          label="Optical margin alignment"
          value={node.story?.opticalAlignment ?? paragraph.hangingPunctuation}
          onChange={(v) =>
            replaceNode({
              ...node,
              story: {
                textDirection: node.story?.textDirection ?? 'ltr',
                storyDirection: node.story?.storyDirection ?? 'horizontal',
                opticalAlignment: v,
              },
            })
          }
        />
        <p className="text-xs text-muted-foreground">
          Tabs: {(paragraph.tabs ?? []).length} stop(s)
          {(paragraph.tabs ?? [])
            .map((t) => ` ${t.align}@${t.position}${t.leader ? ` leader ${t.leader}` : ''}`)
            .join(' ·')}
        </p>
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              setPara({
                tabs: [
                  ...(paragraph.tabs ?? []),
                  { position: ((paragraph.tabs?.length ?? 0) + 1) * 72, align: 'left' },
                ],
              })
            }
          >
            Add tab stop
          </Button>
          <Button size="sm" variant="outline" onClick={() => setPara({ tabs: [] })}>
            Clear all tabs
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Touch Type: {(node.touchType ?? []).length} adjusted character(s). Adjust first character:
        </p>
        <Num
          label="Char 0 rotation°"
          value={node.touchType?.find((c) => c.index === 0)?.rotation ?? 0}
          onCommit={(v) => replaceNode(setTouchTypeChar(node, 0, { rotation: v }))}
        />
        <Num
          label="Char 0 scale X %"
          value={node.touchType?.find((c) => c.index === 0)?.scaleX ?? 100}
          onCommit={(v) => replaceNode(setTouchTypeChar(node, 0, { scaleX: v }))}
        />
        <Num
          label="Char 0 baseline dy"
          value={node.touchType?.find((c) => c.index === 0)?.dy ?? 0}
          onCommit={(v) => replaceNode(setTouchTypeChar(node, 0, { dy: v }))}
        />
      </Section>

      <Section title="Spellcheck">
        {(() => {
          const issues = spellcheck(node.text, paragraph.language);
          return issues.length ? (
            <ul className="space-y-0.5 text-xs">
              {issues.map((issue) => (
                <li key={issue.start}>
                  <span className="text-destructive">{issue.word}</span>
                  {issue.suggestions.length ? ` → ${issue.suggestions.join(', ')}` : ''}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">
              No spelling issues ({paragraph.language}).
            </p>
          );
        })()}
      </Section>

      <Section title={`Glyphs${glyphsQuery.data ? ` (${glyphsQuery.data.total})` : ''}`}>
        <input
          className="w-full rounded border bg-transparent px-1.5 py-1 text-sm"
          placeholder="Search character or U+XXXX"
          value={glyphQuery}
          onChange={(e) => setGlyphQuery(e.target.value)}
          aria-label="Search glyphs"
        />
        <div className="grid grid-cols-8 gap-0.5 pt-1">
          {(glyphsQuery.data?.glyphs ?? []).map((glyph) => (
            <button
              key={glyph.codepoint}
              type="button"
              title={glyph.name}
              className="rounded border py-1 text-base hover:bg-accent"
              onClick={() => setText(node.text + glyph.char)}
            >
              {glyph.char}
            </button>
          ))}
        </div>
        {!glyphsQuery.data && (
          <p className="text-xs text-muted-foreground">Sign in for the glyph browser.</p>
        )}
      </Section>
    </div>
  );
}
