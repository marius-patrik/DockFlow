import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { changeCase } from '../../functions/illustrator/change-case';
import { defaultHyphenationOptions } from '../../functions/illustrator/default-hyphenation-options';
import { defaultJustificationOptions } from '../../functions/illustrator/default-justification-options';
import { defaultKeepOptions } from '../../functions/illustrator/default-keep-options';
import { defaultTypeAreaOptions } from '../../functions/illustrator/default-type-area-options';
import { fitHeadlineSize } from '../../functions/illustrator/fit-headline-size';
import { nodeSubpaths, type ParagraphAttrs } from '../../functions/illustrator/model';
import { setTouchTypeChar } from '../../functions/illustrator/set-touch-type-char';
import { smartPunctuation } from '../../functions/illustrator/smart-punctuation';
import { spellcheck } from '../../functions/illustrator/spellcheck';
import { threadPorts } from '../../functions/illustrator/thread-ports';
import { Check } from './check';
import { Section } from './section';
import type { TypePanelReadyCtx } from './type-panel-state';
import { Num } from './type-panel-state-num';
import { Sel } from './type-panel-state-sel';

/** Text, type area, composer, story, spellcheck and glyphs sections.
 * Split from TypePanel.tsx (ratchet god-file split). */
export function TypePanelSectionsB({ ctx }: { ctx: TypePanelReadyCtx }) {
  const {
    doc,
    node,
    selection,
    onStatus,
    glyphQuery,
    setGlyphQuery,
    paragraph,
    glyphsQuery,
    setChar,
    setPara,
    setText,
    replaceNode,
  } = ctx;
  return (
    <>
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
        <Input
          className="w-full rounded border bg-transparent px-1.5 py-1 text-sm"
          placeholder="Search character or U+XXXX"
          value={glyphQuery}
          onChange={(e) => setGlyphQuery(e.target.value)}
          aria-label="Search glyphs"
        />
        <div className="grid grid-cols-8 gap-0.5 pt-1">
          {(glyphsQuery.data?.glyphs ?? []).map((glyph) => (
            <Tip key={glyph.codepoint} content={glyph.name}>
              <Button
                variant="ghost"
                size="default"
                type="button"
                aria-label={glyph.name}
                className="rounded border py-1 text-base hover:bg-accent"
                onClick={() => setText(node.text + glyph.char)}
              >
                {glyph.char}
              </Button>
            </Tip>
          ))}
        </div>
        {!glyphsQuery.data && (
          <p className="text-xs text-muted-foreground">Sign in for the glyph browser.</p>
        )}
      </Section>
    </>
  );
}
