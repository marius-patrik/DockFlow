import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  type CharacterAttrs,
  newId,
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
  return (
    <label className="flex items-center justify-between gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <input
        type="number"
        step={step}
        defaultValue={value}
        key={value}
        className="w-20 rounded border bg-transparent px-1 py-0.5 text-right"
        onBlur={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v) && v !== value) onCommit(v);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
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
