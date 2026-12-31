import { Button } from '@dockflow/lib/components/ui/button';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { promptText } from '@dockflow/lib/prompt/prompt-text';
import { useEffect, useState } from 'react';
import { breakThread } from '../../functions/illustrator/break-thread';
import { convertTextMode } from '../../functions/illustrator/convert-text-mode';
import { createOutlines } from '../../functions/illustrator/create-outlines';
import { linkThread } from '../../functions/illustrator/link-thread';
import { loadVectorPreferences } from '../../functions/illustrator/load-vector-preferences';
import {
  type CharacterAttrs,
  newId,
  type ParagraphAlign,
  type ParagraphAttrs,
  type TextNode,
} from '../../functions/illustrator/model';
import {
  VECTOR_PREFERENCES_EVENT,
  vectorTypePreferences,
} from '../../functions/illustrator/preferences';
import { redefineCharacterStyle } from '../../functions/illustrator/redefine-character-style';
import { redefineParagraphStyle } from '../../functions/illustrator/redefine-paragraph-style';
import { Check } from './check';
import { Section } from './section';
import { FEATURES, type TypePanelReadyCtx } from './type-panel-state';
import { Num } from './type-panel-state-num';
import { Sel } from './type-panel-state-sel';

/** Type object, Character, Paragraph, OpenType and Styles sections.
 * Split from TypePanel.tsx (ratchet god-file split). */
export function TypePanelSectionsA({ ctx }: { ctx: TypePanelReadyCtx }) {
  const {
    doc,
    node,
    onDoc,
    onApplyText,
    onStatus,
    character,
    paragraph,
    setChar,
    setPara,
    setText,
    replaceNode,
    fonts,
    availableFeatures,
    axes,
    areaSelection,
  } = ctx;
  // Type preferences (increments + font preview size), refreshed live
  // when Workspace -> Preferences edits them.
  const [typePrefs, setTypePrefs] = useState(() => vectorTypePreferences(loadVectorPreferences()));
  useEffect(() => {
    const reload = () => setTypePrefs(vectorTypePreferences(loadVectorPreferences()));
    window.addEventListener(VECTOR_PREFERENCES_EVENT, reload);
    return () => window.removeEventListener(VECTOR_PREFERENCES_EVENT, reload);
  }, []);
  return (
    <>
      <Section title="Type object">
        <Textarea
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
                const [firstArea, secondArea] = areaSelection;
                if (!firstArea || !secondArea) return;
                onApplyText(linkThread(doc, firstArea.id, secondArea.id), firstArea.id);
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
        <p
          aria-hidden="true"
          className="truncate leading-ui text-muted-foreground"
          style={{ fontFamily: character.fontFamily, fontSize: typePrefs.fontPreviewPx }}
        >
          {character.fontFamily}
        </p>
        <Num
          label="Size (pt)"
          value={character.fontSize}
          step={typePrefs.sizeStep}
          onCommit={(v) => setChar({ fontSize: v })}
        />
        <Num
          label="Leading (0=auto)"
          value={character.leading}
          step={typePrefs.leadingStep}
          onCommit={(v) => setChar({ leading: v })}
        />
        <Num
          label="Tracking (‰ em)"
          value={character.tracking}
          step={typePrefs.trackingStep}
          onCommit={(v) => setChar({ tracking: v })}
        />
        <Num
          label="Baseline shift"
          value={character.baselineShift}
          step={typePrefs.baselineShiftStep}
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
            onClick={async () => {
              const name = await promptText({ title: 'Character style name' });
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
            onClick={async () => {
              const name = await promptText({ title: 'Paragraph style name' });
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
            <Button
              variant="plain"
              size="none"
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
            </Button>
            <Button
              variant="ghost"
              size="default"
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
            </Button>
          </div>
        ))}
        {doc.paragraphStyles.map((style) => (
          <div key={style.id} className="flex items-center justify-between text-xs">
            <Button
              variant="plain"
              size="none"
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
            </Button>
            <Button
              variant="ghost"
              size="default"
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
            </Button>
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
    </>
  );
}
