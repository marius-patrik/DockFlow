import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { allGraphicStyles } from '../../../functions/illustrator/all-graphic-styles';
import { GRAPHIC_STYLE_LIBRARIES } from '../../../functions/illustrator/appearance-stack';
import { applyGraphicStyleToNodes } from '../../../functions/illustrator/apply-graphic-style-to-nodes';
import { createGraphicStyle } from '../../../functions/illustrator/create-graphic-style';
import { deleteGraphicStyle } from '../../../functions/illustrator/delete-graphic-style';
import { duplicateGraphicStyle } from '../../../functions/illustrator/duplicate-graphic-style';
import { exportGraphicStyleLibrary } from '../../../functions/illustrator/export-graphic-style-library';
import { filterGraphicStyles } from '../../../functions/illustrator/filter-graphic-styles';
import { importGraphicStyleLibrary } from '../../../functions/illustrator/import-graphic-style-library';
import type {
  GraphicStyle,
  VectorDocument,
  VectorNode,
} from '../../../functions/illustrator/model';
import { openGraphicStyleLibrary } from '../../../functions/illustrator/open-graphic-style-library';
import { paintBaseColor } from '../../../functions/illustrator/paint-base-color';
import { redefineGraphicStyle } from '../../../functions/illustrator/redefine-graphic-style';
import { setGraphicStyleOptions } from '../../../functions/illustrator/set-graphic-style-options';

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
        <ChoiceSelect
          className="h-7 rounded border bg-background px-1 text-xs"
          aria-label="Thumbnail size"
          value={thumbSize}
          onValueChange={(event) => setThumbSize(event as typeof thumbSize)}
        >
          <option value="small">Small thumbnails</option>
          <option value="large">Large thumbnails</option>
          <option value="list">List</option>
        </ChoiceSelect>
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
                    <ChoiceSelect
                      className="h-7 rounded border bg-background px-1 text-xs"
                      aria-label="Graphic style apply scope"
                      value={style.applyScope ?? 'replace'}
                      onValueChange={(event) =>
                        onDoc(
                          setGraphicStyleOptions(doc, style.id, {
                            applyScope: event as 'replace' | 'add',
                          }),
                        )
                      }
                    >
                      <option value="replace">Replace appearance</option>
                      <option value="add">Add to appearance</option>
                    </ChoiceSelect>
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
          <ChoiceSelect
            className="h-7 rounded border bg-background px-1 text-xs"
            aria-label="Built-in graphic style library"
            value={libraryName}
            onValueChange={(event) => setLibraryName(event)}
          >
            {GRAPHIC_STYLE_LIBRARIES.map((library) => (
              <option key={library.name} value={library.name}>
                {library.name} ({library.styles.length})
              </option>
            ))}
          </ChoiceSelect>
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
        <Textarea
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
