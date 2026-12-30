/** Part 3 of 3 — split from ../AppearancePanel.tsx; entry re-exports all parts. */

import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ColorPicker } from '@/components/ColorPicker';
import { FormErrorSummary, focusFormField, RequiredMark } from '@/components/FormErrorSummary';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { allGraphicStyles } from '@/lib/illustrator/all-graphic-styles';
import { GRAPHIC_STYLE_LIBRARIES } from '@/lib/illustrator/appearance-stack';
import { applyGraphicStyleToNodes } from '@/lib/illustrator/apply-graphic-style-to-nodes';
import type { HarmonyRule } from '@/lib/illustrator/colour';
import { createGraphicStyle } from '@/lib/illustrator/create-graphic-style';
import { deleteGraphicStyle } from '@/lib/illustrator/delete-graphic-style';
import { duplicateGraphicStyle } from '@/lib/illustrator/duplicate-graphic-style';
import { exportGraphicStyleLibrary } from '@/lib/illustrator/export-graphic-style-library';
import { filterGraphicStyles } from '@/lib/illustrator/filter-graphic-styles';
import { harmonyColors } from '@/lib/illustrator/harmony-colors';
import { importGraphicStyleLibrary } from '@/lib/illustrator/import-graphic-style-library';
import {
  type Appearance,
  type GraphicStyle,
  newId,
  type Paint,
  type Swatch,
  solidPaint,
  type VectorDocument,
  type VectorNode,
} from '@/lib/illustrator/model';
import { openGraphicStyleLibrary } from '@/lib/illustrator/open-graphic-style-library';
import { paintBaseColor } from '@/lib/illustrator/paint-base-color';
import { proxyPaint } from '@/lib/illustrator/proxy-paint';
import { redefineGraphicStyle } from '@/lib/illustrator/redefine-graphic-style';
import { setGraphicStyleOptions } from '@/lib/illustrator/set-graphic-style-options';
import { setProxyPaint } from '@/lib/illustrator/set-proxy-paint';
import { ColourReadout, HARMONY_RULES } from './part-01';

export function SwatchesPanel({
  doc,
  node,
  onDoc,
  onAppearance,
  onStatus,
}: {
  doc: VectorDocument;
  node: VectorNode | null;
  onDoc: (doc: VectorDocument) => void;
  onAppearance: (appearance: Appearance) => void;
  onStatus: (status: string) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sortByName, setSortByName] = useState(false);
  const swatches = sortByName
    ? [...doc.swatches].sort((a, b) => a.name.localeCompare(b.name))
    : doc.swatches;
  const applySwatch = (swatch: Swatch, target: 'fill' | 'stroke') => {
    if (!node) {
      onStatus('Select artwork to apply a swatch');
      return;
    }
    const paint: Paint =
      swatch.kind === 'gradient' || swatch.kind === 'pattern'
        ? (swatch.paint ?? solidPaint(swatch.color))
        : { type: 'solid', color: swatch.color, swatchId: swatch.id, tint: 100 };
    onAppearance(setProxyPaint(node.appearance, target, paint));
  };
  return (
    <div className="space-y-2 p-2">
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={() => {
            const fill = node
              ? paintBaseColor(proxyPaint(node.appearance, 'fill'), doc.swatches)
              : null;
            const color = fill ?? '#4f8ff7';
            onDoc({
              ...doc,
              swatches: [
                ...doc.swatches,
                {
                  id: newId('swatch'),
                  name: color.toUpperCase(),
                  color,
                  kind: 'process',
                  global: true,
                },
              ],
            });
          }}
        >
          New global swatch
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          aria-pressed={sortByName}
          onClick={() => setSortByName(!sortByName)}
        >
          Sort by name
        </Button>
      </div>
      {doc.recentColors.length > 0 && (
        <div>
          <p className="mb-1 text-xs text-muted-foreground">Recent</p>
          <div className="flex flex-wrap gap-1">
            {doc.recentColors.map((color) => (
              <Tip key={color} content={color}>
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  aria-label={`Recent colour ${color}`}
                  className="size-6 rounded border"
                  style={{ background: color }}
                  onClick={() => {
                    if (node)
                      onAppearance(setProxyPaint(node.appearance, 'fill', solidPaint(color)));
                  }}
                />
              </Tip>
            ))}
          </div>
        </div>
      )}
      <div className="grid grid-cols-5 gap-1">
        {swatches.map((swatch) => (
          <Tip
            key={swatch.id}
            content={`${swatch.name}${swatch.global ? ' (global)' : ''}${swatch.kind === 'spot' ? ' (spot)' : ''} — click fill, Alt-click stroke, double-click edit`}
          >
            <Button
              variant="plain"
              size="none"
              type="button"
              aria-label={`Swatch ${swatch.name}`}
              className="relative aspect-square rounded border"
              style={{
                background:
                  swatch.kind === 'gradient' && swatch.paint?.type === 'gradient'
                    ? `linear-gradient(90deg, ${swatch.paint.stops.map((s) => s.color).join(', ')})`
                    : swatch.color,
              }}
              onClick={(event) => applySwatch(swatch, event.altKey ? 'stroke' : 'fill')}
              onDoubleClick={() => setEditingId(editingId === swatch.id ? null : swatch.id)}
            >
              {swatch.global && (
                <span className="absolute end-0 bottom-0 size-1.5 rounded-full bg-white ring-(length:--border-width) ring-black/40" />
              )}
            </Button>
          </Tip>
        ))}
      </div>
      {editingId &&
        (() => {
          const swatch = doc.swatches.find((s) => s.id === editingId);
          if (!swatch) return null;
          const patch = (next: Partial<Swatch>) =>
            onDoc({
              ...doc,
              swatches: doc.swatches.map((s) => (s.id === swatch.id ? { ...s, ...next } : s)),
            });
          return (
            <div className="space-y-2 rounded border p-2">
              <Input
                value={swatch.name}
                aria-label="Swatch name"
                className="h-7 text-xs"
                onChange={(event) => patch({ name: event.target.value })}
              />
              <ColorPicker
                value={swatch.color}
                label="Swatch colour"
                onChange={(color) => patch({ color })}
              />
              <ColourReadout color={swatch.color} />
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={swatch.global}
                    onChange={(event) => patch({ global: event.target.checked })}
                  />
                  Global
                </label>
                <select
                  className="h-7 rounded border bg-background px-1 text-xs"
                  aria-label="Swatch kind"
                  value={swatch.kind}
                  onChange={(event) => patch({ kind: event.target.value as Swatch['kind'] })}
                >
                  <option value="process">Process</option>
                  <option value="spot">Spot</option>
                  <option value="gradient">Gradient</option>
                  <option value="pattern">Pattern</option>
                </select>
                <Input
                  value={swatch.group ?? ''}
                  placeholder="Group"
                  aria-label="Swatch group"
                  className="h-7 w-24 text-xs"
                  onChange={(event) => patch({ group: event.target.value || undefined })}
                />
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs"
                  onClick={() =>
                    onDoc({
                      ...doc,
                      swatches: [
                        ...doc.swatches,
                        { ...swatch, id: newId('swatch'), name: `${swatch.name} copy` },
                      ],
                    })
                  }
                >
                  Duplicate
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs"
                  onClick={() => {
                    onDoc({ ...doc, swatches: doc.swatches.filter((s) => s.id !== swatch.id) });
                    setEditingId(null);
                  }}
                >
                  Delete
                </Button>
              </div>
            </div>
          );
        })()}
      <ColourGuide doc={doc} node={node} onAppearance={onAppearance} />
    </div>
  );
}

export function ColourGuide({
  doc,
  node,
  onAppearance,
}: {
  doc: VectorDocument;
  node: VectorNode | null;
  onAppearance: (appearance: Appearance) => void;
}) {
  const [rule, setRule] = useState<HarmonyRule>('complementary');
  const base =
    (node && paintBaseColor(proxyPaint(node.appearance, 'fill'), doc.swatches)) || '#4f8ff7';
  const colors = harmonyColors(base, rule);
  return (
    <div className="space-y-1 border-t pt-2">
      <div className="flex items-center gap-2">
        <p className="text-xs font-medium">Colour Guide</p>
        <select
          className="h-7 rounded border bg-background px-1 text-xs capitalize"
          aria-label="Harmony rule"
          value={rule}
          onChange={(event) => setRule(event.target.value as HarmonyRule)}
        >
          {HARMONY_RULES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </div>
      <div className="flex gap-1">
        {colors.map((color) => (
          <Tip key={color} content={color}>
            <Button
              variant="plain"
              size="none"
              type="button"
              aria-label={`Harmony colour ${color}`}
              className="h-8 flex-1 rounded border"
              style={{ background: color }}
              onClick={() => {
                if (node) onAppearance(setProxyPaint(node.appearance, 'fill', solidPaint(color)));
              }}
            />
          </Tip>
        ))}
      </div>
    </div>
  );
}

export function GraphicStylesPanel({
  doc,
  node,
  onDoc,
  onNode,
  onStatus,
}: {
  doc: VectorDocument;
  node: VectorNode | null;
  onDoc: (doc: VectorDocument) => void;
  onNode: (node: VectorNode) => void;
  onStatus: (status: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [thumbSize, setThumbSize] = useState<'small' | 'large' | 'list'>('large');
  const [libraryName, setLibraryName] = useState(GRAPHIC_STYLE_LIBRARIES[0].name);
  const { t } = useTranslation();
  const [libraryJson, setLibraryJson] = useState('');
  const [librarySubmitted, setLibrarySubmitted] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const libraryErrors = librarySubmitted
    ? validateRequiredText(
        [
          {
            fieldId: 'illustrator-style-library-json',
            label: 'Graphic style library JSON',
            value: libraryJson,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const libraryJsonError = libraryErrors[0]?.message;
  const submitImportLibrary = () => {
    setLibrarySubmitted(true);
    const errors = validateRequiredText(
      [
        {
          fieldId: 'illustrator-style-library-json',
          label: 'Graphic style library JSON',
          value: libraryJson,
        },
      ],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) {
      focusFormField(first);
      return;
    }
    try {
      onDoc(importGraphicStyleLibrary(doc, libraryJson));
      onStatus('Imported graphic style library');
      setLibrarySubmitted(false);
    } catch (error) {
      onStatus(error instanceof Error ? error.message : 'Import failed');
    }
  };
  const styles = filterGraphicStyles(allGraphicStyles(doc), query);
  const apply = (style: GraphicStyle, alt: boolean) => {
    if (!node) {
      onStatus('Select artwork to apply a graphic style');
      return;
    }
    const scope = style.applyScope ?? 'replace';
    const mode = alt ? (scope === 'replace' ? 'add' : 'replace') : undefined;
    onDoc(applyGraphicStyleToNodes(doc, style.id, [node.id], mode));
    onStatus(`Applied style “${style.name}” (${mode ?? scope})`);
  };
  void onNode;
  return (
    <div className="space-y-2 p-2">
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          disabled={!node}
          onClick={() => {
            if (node) onDoc(createGraphicStyle(doc, node.id));
          }}
        >
          New style from selection
        </Button>
        <select
          className="h-7 rounded border bg-background px-1 text-xs"
          aria-label="Thumbnail size"
          value={thumbSize}
          onChange={(event) => setThumbSize(event.target.value as typeof thumbSize)}
        >
          <option value="small">Small thumbnails</option>
          <option value="large">Large thumbnails</option>
          <option value="list">List</option>
        </select>
      </div>
      <Input
        value={query}
        placeholder="Search graphic styles…"
        aria-label="Search graphic styles"
        className="h-7 text-xs"
        onChange={(event) => setQuery(event.target.value)}
      />
      <p className="text-caption text-muted-foreground">
        Click applies the style's scope, Alt-click inverts it (replace ↔ add).
      </p>
      {styles.length === 0 && (
        <p className="text-sm text-muted-foreground">No graphic styles match “{query}”.</p>
      )}
      <div className={thumbSize === 'list' ? 'space-y-1' : 'grid grid-cols-2 gap-1'}>
        {styles.map((style) => {
          const fill = style.appearance.items.find((i) => i.kind === 'fill');
          const stroke = style.appearance.items.find((i) => i.kind === 'stroke');
          const editing = editingId === style.id;
          return (
            <div key={style.id} className="rounded border p-1">
              <Button
                variant="row"
                size="sm"
                type="button"
                className="w-full text-start"
                aria-label={`Graphic style ${style.name}${style.library ? `, library ${style.library}` : ''}`}
                onClick={(event) => apply(style, event.altKey)}
              >
                <span
                  className={`block rounded ${thumbSize === 'small' ? 'h-5' : thumbSize === 'list' ? 'h-3' : 'h-10'}`}
                  style={{
                    background: fill
                      ? fill.paint.type === 'gradient'
                        ? `linear-gradient(90deg, ${fill.paint.stops.map((s) => s.color).join(', ')})`
                        : fill.paint.type === 'pattern'
                          ? `repeating-linear-gradient(45deg, ${fill.paint.foreground} 0 4px, ${fill.paint.background ?? 'transparent'} 4px 8px)`
                          : (paintBaseColor(fill.paint, doc.swatches) ?? 'transparent')
                      : 'transparent',
                    border: stroke
                      ? `${Math.min(stroke.stroke?.weight ?? 1, 6)}px solid ${paintBaseColor(stroke.paint, doc.swatches) ?? 'transparent'}`
                      : undefined,
                    opacity: style.appearance.opacity,
                  }}
                />
                <span className="mt-1 block truncate text-xs">
                  {style.name}
                  {style.library ? ` · ${style.library}` : ''}
                  {(style.applyScope ?? 'replace') === 'add' ? ' · adds' : ''}
                </span>
              </Button>
              <div className="flex flex-wrap gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 px-1 text-caption"
                  onClick={() => onDoc(duplicateGraphicStyle(doc, style.id))}
                >
                  Duplicate
                </Button>
                {!style.builtin && (
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-1 text-caption"
                      aria-expanded={editing}
                      onClick={() => setEditingId(editing ? null : style.id)}
                    >
                      Options
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-1 text-caption"
                      disabled={!node}
                      onClick={() => {
                        if (node) {
                          onDoc(redefineGraphicStyle(doc, style.id, node.id));
                          onStatus(`Redefined style “${style.name}” from selection`);
                        }
                      }}
                    >
                      Redefine
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-1 text-caption"
                      onClick={() => onDoc(deleteGraphicStyle(doc, style.id))}
                    >
                      Delete
                    </Button>
                  </>
                )}
              </div>
              {editing && !style.builtin && (
                <div className="space-y-1 border-t pt-1">
                  <Input
                    value={style.name}
                    aria-label="Graphic style name"
                    className="h-7 text-xs"
                    onChange={(event) =>
                      onDoc(setGraphicStyleOptions(doc, style.id, { name: event.target.value }))
                    }
                  />
                  <label className="flex items-center gap-1 text-xs text-muted-foreground">
                    Apply
                    <select
                      className="h-7 rounded border bg-background px-1 text-xs"
                      aria-label="Graphic style apply scope"
                      value={style.applyScope ?? 'replace'}
                      onChange={(event) =>
                        onDoc(
                          setGraphicStyleOptions(doc, style.id, {
                            applyScope: event.target.value as 'replace' | 'add',
                          }),
                        )
                      }
                    >
                      <option value="replace">Replace appearance</option>
                      <option value="add">Add to appearance</option>
                    </select>
                  </label>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="space-y-1 border-t pt-2">
        <p className="text-xs font-medium">Style libraries</p>
        <div className="flex flex-wrap items-center gap-1">
          <select
            className="h-7 rounded border bg-background px-1 text-xs"
            aria-label="Built-in graphic style library"
            value={libraryName}
            onChange={(event) => setLibraryName(event.target.value)}
          >
            {GRAPHIC_STYLE_LIBRARIES.map((library) => (
              <option key={library.name} value={library.name}>
                {library.name} ({library.styles.length})
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            onClick={() => {
              onDoc(openGraphicStyleLibrary(doc, libraryName));
              onStatus(`Opened ${libraryName} style library into the document`);
            }}
          >
            Open library
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={() => setLibraryJson(exportGraphicStyleLibrary(doc))}
          >
            Export library JSON
          </Button>
        </div>
        <FormErrorSummary errors={libraryErrors} />
        <label htmlFor="illustrator-style-library-json" className="text-xs">
          Graphic style library JSON
          <RequiredMark />
        </label>
        <textarea
          id="illustrator-style-library-json"
          value={libraryJson}
          aria-required
          aria-invalid={libraryJsonError ? true : undefined}
          aria-describedby={libraryJsonError ? 'illustrator-style-library-json-error' : undefined}
          placeholder="Paste a dockflow-graphic-styles library JSON to import…"
          className="h-20 w-full rounded border bg-background p-1 text-caption"
          onChange={(event) => setLibraryJson(event.target.value)}
        />
        {libraryJsonError ? (
          <p id="illustrator-style-library-json-error" className="text-xs text-destructive">
            {libraryJsonError}
          </p>
        ) : null}
        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={submitImportLibrary}>
          Import library
        </Button>
      </div>
    </div>
  );
}
