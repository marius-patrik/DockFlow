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
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ColorPicker } from '@/components/ColorPicker';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import type { HarmonyRule } from '@/lib/illustrator/colour';
import {
  COLOR_MODES,
  colorValues,
  colourVariations,
  convertColors,
  createColorGroup,
  createTintSwatch,
  defineColor,
  deleteColorGroup,
  duplicateSwatch,
  editColors,
  ensureRegistrationAndNone,
  exportSwatchLibrary,
  gamutWarning,
  importSwatchLibrary,
  limitToSwatches,
  mergeSwatches,
  openSwatchLibrary,
  randomiseColors,
  recolorAssign,
  reduceColors,
  renameColorGroup,
  resolveSwatchColor,
  SWATCH_LIBRARIES,
  setGroupHarmony,
  setPersistentLibrary,
  setSwatchOptions,
  sortSwatches,
  type VariationKind,
} from '../../functions/illustrator/colour-system';
import { importColourBook } from '../../functions/illustrator/import-ase-colour-book';
import {
  type Appearance,
  newId,
  type Paint,
  type Swatch,
  type SwatchColorMode,
  solidPaint,
  type VectorDocument,
  type VectorNode,
} from '@/lib/illustrator/model';
import { paintBaseColor } from '@/lib/illustrator/paint-base-color';
import { proxyPaint } from '@/lib/illustrator/proxy-paint';
import { setProxyPaint } from '@/lib/illustrator/set-proxy-paint';
import { usedColors } from '@/lib/illustrator/used-colors';
import { MODE_CHANNELS, MODE_LABELS } from './colour-panel-modes';
import { panelHeading, panelSection } from './panel-controls';
import { Num } from './panel-controls-num';
import { Sel } from './panel-controls-sel';

const btn = 'h-7 text-xs';
/**
 * Colour sidebar (parity §8): swatch browser views, colour definition
 * in every mode with spectrum + gamut warning, tint slider, swatch
 * libraries/groups, Colour Guide variations, Recolor + Edit Colours.
 */
export function ColourPanel({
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
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [thumb, setThumb] = useState<'small' | 'medium' | 'large'>('medium');
  const [sort, setSort] = useState<'name' | 'kind' | 'none'>('none');
  const [selectedSwatchId, setSelectedSwatchId] = useState<string | null>(null);
  const [mode, setMode] = useState<SwatchColorMode>('cmyk');
  const fillPaint = node ? proxyPaint(node.appearance, 'fill') : null;
  const fillColor = (fillPaint && paintBaseColor(fillPaint, doc.swatches)) || '#4f8ff7';
  const [values, setValues] = useState<number[] | null>(null);
  const shownValues = values ?? colorValues(fillColor, mode);
  const defined = defineColor(mode, shownValues);
  const [spot, setSpot] = useState(false);
  const [globalSwatch, setGlobalSwatch] = useState(true);
  const { t } = useTranslation();
  const [libraryJson, setLibraryJson] = useState('');
  const [librarySubmitted, setLibrarySubmitted] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [variation, setVariation] = useState<VariationKind>('tints-shades');
  const [limitGuide, setLimitGuide] = useState(false);
  const [reduceCount, setReduceCount] = useState(8);
  const [assignFrom, setAssignFrom] = useState('#e03131');
  const [assignTo, setAssignTo] = useState('#1971c2');
  const [preserveTints, setPreserveTints] = useState(true);
  const [preserveSpot, setPreserveSpot] = useState(true);
  const [tint, setTint] = useState(100);

  const libraryErrors = librarySubmitted
    ? validateRequiredText(
        [
          {
            fieldId: 'illustrator-swatch-library-json',
            label: 'Swatch library JSON',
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
          fieldId: 'illustrator-swatch-library-json',
          label: 'Swatch library JSON',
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
      onDoc(importSwatchLibrary(doc, libraryJson));
      onStatus('Swatch library imported');
      setLibrarySubmitted(false);
    } catch (error) {
      onStatus(error instanceof Error ? error.message : 'Import failed');
    }
  };
  const colourBookInputRef = useRef<HTMLInputElement>(null);
  const importColourBookFile = async (file: File) => {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const result = importColourBook(doc, file.name, bytes);
      onDoc(result.document);
      onStatus(
        result.added > 0
          ? `Imported ${result.added} swatch(es) from ${file.name}`
          : `${file.name}: every swatch is already in this document`,
      );
    } catch (error) {
      onStatus(
        `${file.name}: ${error instanceof Error ? error.message : 'colour book import failed'}`,
      );
    }
  };
  const swatches = sortSwatches(doc.swatches, sort);
  const selectedSwatch = doc.swatches.find((s) => s.id === selectedSwatchId) ?? null;
  const applyPaint = (paint: Paint, target: 'fill' | 'stroke') => {
    if (!node) {
      onStatus('Select artwork to apply colour');
      return;
    }
    onAppearance(setProxyPaint(node.appearance, target, paint));
  };
  const applySwatch = (swatch: Swatch, target: 'fill' | 'stroke') => {
    setSelectedSwatchId(swatch.id);
    if (swatch.name === 'None' && !swatch.global) {
      applyPaint({ type: 'none' }, target);
      return;
    }
    const paint: Paint =
      swatch.kind === 'gradient' || swatch.kind === 'pattern'
        ? (swatch.paint ?? solidPaint(swatch.color))
        : {
            type: 'solid',
            color: resolveSwatchColor(doc, swatch),
            swatchId: swatch.id,
            tint: swatch.tintOf ? 100 : tint,
          };
    applyPaint(paint, target);
  };
  const guideBase = usedColors(doc)[0] ?? fillColor;
  const variationRows = colourVariations(guideBase, variation).map((row) =>
    limitGuide ? limitToSwatches(row, doc.swatches) : row,
  );
  const warning = gamutWarning(defined);

  return (
    <div className={panelSection}>
      <h3 className={panelHeading}>Swatches</h3>
      <div className="flex flex-wrap items-center gap-1">
        <Sel
          label="View"
          value={view}
          options={[
            ['grid', 'Grid'],
            ['list', 'List'],
          ]}
          onCommit={setView}
        />
        <Sel
          label="Thumbnails"
          value={thumb}
          options={[
            ['small', 'Small'],
            ['medium', 'Medium'],
            ['large', 'Large'],
          ]}
          onCommit={setThumb}
        />
        <Sel
          label="Sort"
          value={sort}
          options={[
            ['none', 'Manual'],
            ['name', 'By name'],
            ['kind', 'By kind'],
          ]}
          onCommit={setSort}
        />
      </div>
      {view === 'grid' ? (
        <div
          className="grid gap-1"
          style={{
            gridTemplateColumns: `repeat(${thumb === 'small' ? 8 : thumb === 'large' ? 4 : 6}, minmax(0,1fr))`,
          }}
        >
          {swatches.map((swatch) => (
            <Tip
              key={swatch.id}
              content={`${swatch.name} (${swatch.kind}${swatch.registration ? ', registration' : ''}${swatch.tintOf ? `, tint ${swatch.tint ?? 100}%` : ''}) — click fill, Alt-click stroke`}
            >
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-label={`Swatch ${swatch.name}`}
                aria-pressed={selectedSwatchId === swatch.id}
                className="relative aspect-square rounded border aria-pressed:ring-2 aria-pressed:ring-ring"
                style={{
                  background:
                    swatch.kind === 'gradient' && swatch.paint?.type === 'gradient'
                      ? `linear-gradient(90deg, ${swatch.paint.stops.map((s) => s.color).join(', ')})`
                      : resolveSwatchColor(doc, swatch),
                }}
                onClick={(event) => applySwatch(swatch, event.altKey ? 'stroke' : 'fill')}
              >
                {swatch.global && (
                  <span className="absolute right-0 bottom-0 size-1.5 rounded-full bg-white ring-(length:--border-width) ring-black/40" />
                )}
                {swatch.registration && (
                  <span className="absolute inset-0 grid place-items-center text-mini font-bold text-white mix-blend-difference">
                    R
                  </span>
                )}
              </Button>
            </Tip>
          ))}
        </div>
      ) : (
        <ul className="space-y-0.5">
          {swatches.map((swatch) => (
            <li key={swatch.id}>
              <Button
                variant="row"
                size="sm"
                type="button"
                aria-label={`Swatch ${swatch.name}`}
                className="flex w-full items-center gap-2 rounded px-1 py-0.5 text-start text-xs hover:bg-accent"
                onClick={(event) => applySwatch(swatch, event.altKey ? 'stroke' : 'fill')}
              >
                <span
                  className="size-4 shrink-0 rounded border"
                  style={{ background: resolveSwatchColor(doc, swatch) }}
                />
                <span className="min-w-0 flex-1 truncate">{swatch.name}</span>
                <span className="text-muted-foreground">{swatch.kind}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          className={btn}
          onClick={() => onDoc(ensureRegistrationAndNone(doc))}
        >
          Registration + None
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className={btn}
          disabled={!selectedSwatch}
          onClick={() => selectedSwatch && onDoc(duplicateSwatch(doc, selectedSwatch.id))}
        >
          Duplicate
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className={btn}
          disabled={!selectedSwatch}
          onClick={() => {
            if (!selectedSwatch) return;
            const others = doc.swatches.filter(
              (s) =>
                s.id !== selectedSwatch.id &&
                s.color.toLowerCase() === selectedSwatch.color.toLowerCase(),
            );
            if (others.length === 0) {
              onStatus('No same-colour swatches to merge');
              return;
            }
            onDoc(
              mergeSwatches(
                doc,
                selectedSwatch.id,
                others.map((s) => s.id),
              ),
            );
            onStatus(`Merged ${others.length} swatch(es) into ${selectedSwatch.name}`);
          }}
        >
          Merge same colour
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className={btn}
          disabled={
            !selectedSwatch ||
            selectedSwatch.kind === 'gradient' ||
            selectedSwatch.kind === 'pattern'
          }
          onClick={() => {
            if (!selectedSwatch) return;
            const result = createTintSwatch(doc, selectedSwatch.id, tint);
            onDoc(result.document);
            if (result.swatch) setSelectedSwatchId(result.swatch.id);
          }}
        >
          New tint swatch
        </Button>
      </div>
      <label className="flex items-center gap-2 text-xs">
        <span className="text-muted-foreground">Tint {tint}%</span>
        <input
          type="range"
          min={0}
          max={100}
          value={tint}
          aria-label="Tint percentage"
          className="flex-1"
          onChange={(event) => {
            const next = Number(event.target.value);
            setTint(next);
            if (node && fillPaint?.type === 'solid' && fillPaint.swatchId)
              onAppearance(setProxyPaint(node.appearance, 'fill', { ...fillPaint, tint: next }));
          }}
        />
      </label>

      <h3 className={panelHeading}>Colour definition</h3>
      <Sel
        label="Mode"
        value={mode}
        options={COLOR_MODES.map((m) => [m, MODE_LABELS[m]] as [SwatchColorMode, string])}
        onCommit={(next) => {
          setMode(next);
          setValues(colorValues(defined, next));
        }}
      />
      {MODE_CHANNELS[mode].map(([label, min, max], index) => (
        <label key={label} className="flex items-center gap-2 text-xs">
          <span className="w-4 text-muted-foreground">{label}</span>
          <input
            type="range"
            min={min}
            max={max}
            value={shownValues[index] ?? 0}
            aria-label={`${MODE_LABELS[mode]} ${label}`}
            className="flex-1"
            onChange={(event) => {
              const next = [...shownValues];
              next[index] = Number(event.target.value);
              setValues(next);
            }}
          />
          <span className="w-10 text-end tabular-nums">{Math.round(shownValues[index] ?? 0)}</span>
        </label>
      ))}
      <Button
        variant="plain"
        size="none"
        type="button"
        aria-label="Spectrum bar"
        className="h-4 w-full rounded border"
        style={{
          background: 'linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)',
        }}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          const hue = ((event.clientX - rect.left) / rect.width) * 360;
          const color = defineColor('hsb', [hue, 100, 100]);
          setValues(colorValues(color, mode));
        }}
      />
      <div className="flex items-center gap-2 text-xs">
        <span className="size-6 rounded border" style={{ background: defined }} />
        <Input
          value={defined}
          aria-label="Hex colour"
          className="h-7 w-24 text-xs"
          onChange={(event) => {
            if (/^#[0-9a-f]{6}$/i.test(event.target.value))
              setValues(colorValues(event.target.value, mode));
          }}
        />
        <ColorPicker
          value={defined}
          label="Pick colour"
          onChange={(color) => setValues(colorValues(color, mode))}
        />
      </div>
      {warning && <p className="text-xs text-warning">⚠ {warning}</p>}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={spot} onChange={(e) => setSpot(e.target.checked)} />
          Spot
        </label>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={globalSwatch}
            onChange={(e) => setGlobalSwatch(e.target.checked)}
          />
          Global
        </label>
        <Button
          size="sm"
          variant="outline"
          className={btn}
          onClick={() => applyPaint(solidPaint(defined), 'fill')}
        >
          Apply to fill
        </Button>
        <Button
          size="sm"
          variant="outline"
          className={btn}
          onClick={() => {
            const lab = colorValues(defined, 'lab');
            onDoc({
              ...doc,
              swatches: [
                ...doc.swatches,
                {
                  id: newId('swatch'),
                  name: defined.toUpperCase(),
                  color: defined,
                  kind: spot ? 'spot' : 'process',
                  global: globalSwatch || spot,
                  colorMode: mode,
                  values: shownValues,
                  ...(spot ? { alternate: { mode: 'lab' as const, values: lab } } : {}),
                },
              ],
            });
          }}
        >
          New swatch
        </Button>
        {selectedSwatch && (
          <Button
            size="sm"
            variant="ghost"
            className={btn}
            onClick={() =>
              onDoc(
                setSwatchOptions(doc, selectedSwatch.id, {
                  colorMode: mode,
                  values: shownValues,
                  kind: spot ? 'spot' : 'process',
                  global: globalSwatch || spot,
                }),
              )
            }
          >
            Redefine selected
          </Button>
        )}
      </div>

      <h3 className={panelHeading}>Swatch libraries</h3>
      <ul className="space-y-0.5">
        {SWATCH_LIBRARIES.map((library) => {
          const persistent = (doc.persistentSwatchLibraries ?? []).includes(library.name);
          return (
            <li key={library.id} className="flex items-center gap-2 text-xs">
              <span className="min-w-0 flex-1 truncate">
                {library.name}{' '}
                <span className="text-muted-foreground">({library.swatches.length})</span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                className={btn}
                onClick={() => onDoc(openSwatchLibrary(doc, library.id))}
              >
                Open
              </Button>
              <label className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={persistent}
                  aria-label={`Keep ${library.name} open`}
                  onChange={(e) => onDoc(setPersistentLibrary(doc, library.name, e.target.checked))}
                />
                Persistent
              </label>
            </li>
          );
        })}
      </ul>
      <FormErrorSummary errors={libraryErrors} />
      <div className="flex gap-1">
        <Button
          size="sm"
          variant="ghost"
          className={btn}
          onClick={() => setLibraryJson(exportSwatchLibrary(doc))}
        >
          Export library
        </Button>
        <Button size="sm" variant="ghost" className={btn} onClick={submitImportLibrary}>
          Import library
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className={btn}
          onClick={() => colourBookInputRef.current?.click()}
        >
          Import colour book (.ase/.acb/.aco)…
        </Button>
        <input
          ref={colourBookInputRef}
          type="file"
          accept=".ase,.acb,.aco"
          aria-label="Colour book file (.ase, .acb or .aco)"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            // Reset so picking the same book again re-runs the import.
            event.target.value = '';
            if (file) void importColourBookFile(file);
          }}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Licensed colour books are import-only: supply your own .ase, .acb or .aco book file and its
        exact spot/process definitions become swatches. Nothing licensed is bundled.
      </p>
      <label htmlFor="illustrator-swatch-library-json" className="text-xs">
        Swatch library JSON
        <RequiredMark />
      </label>
      <textarea
        id="illustrator-swatch-library-json"
        value={libraryJson}
        aria-required
        aria-invalid={libraryJsonError ? true : undefined}
        aria-describedby={libraryJsonError ? 'illustrator-swatch-library-json-error' : undefined}
        placeholder="dockflow-swatch-library JSON"
        className="h-16 w-full rounded border bg-transparent p-1 text-xs"
        onChange={(event) => setLibraryJson(event.target.value)}
      />
      {libraryJsonError ? (
        <p id="illustrator-swatch-library-json-error" className="text-xs text-destructive">
          {libraryJsonError}
        </p>
      ) : null}

      <h3 className={panelHeading}>Colour groups</h3>
      <div className="flex gap-1">
        <Input
          value={groupName}
          aria-label="New colour group name"
          placeholder="Group name"
          className="h-7 flex-1 text-xs"
          onChange={(event) => setGroupName(event.target.value)}
        />
        <Button
          size="sm"
          variant="outline"
          className={btn}
          onClick={() => {
            const result = createColorGroup(
              doc,
              groupName || 'Colour group',
              selectedSwatch ? [selectedSwatch.id] : doc.swatches.slice(0, 5).map((s) => s.id),
            );
            onDoc(result.document);
            setGroupName('');
          }}
        >
          New group
        </Button>
      </div>
      {(doc.colorGroups ?? []).map((group) => (
        <div key={group.id} className="flex flex-wrap items-center gap-1 text-xs">
          <span className="min-w-0 flex-1 truncate">
            {group.name} <span className="text-muted-foreground">({group.swatchIds.length})</span>
          </span>
          <select
            aria-label={`Harmony link for ${group.name}`}
            className="h-7 rounded border bg-background px-1 text-xs"
            value={group.harmony ?? ''}
            onChange={(event) =>
              onDoc(
                setGroupHarmony(
                  doc,
                  group.id,
                  event.target.value ? (event.target.value as HarmonyRule) : null,
                ),
              )
            }
          >
            <option value="">No harmony</option>
            {['complementary', 'analogous', 'monochromatic', 'triad', 'tetrad', 'shades'].map(
              (rule) => (
                <option key={rule} value={rule}>
                  {rule}
                </option>
              ),
            )}
          </select>
          <Button
            size="sm"
            variant="ghost"
            className={btn}
            onClick={() => onDoc(renameColorGroup(doc, group.id, `${group.name} copy`))}
          >
            Rename
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className={btn}
            onClick={() => onDoc(deleteColorGroup(doc, group.id))}
          >
            Delete
          </Button>
        </div>
      ))}

      <h3 className={panelHeading}>Colour Guide variations</h3>
      <p className="text-xs text-muted-foreground">Base from artwork: {guideBase}</p>
      <Sel
        label="Variations"
        value={variation}
        options={[
          ['tints-shades', 'Tints / shades'],
          ['warm-cool', 'Warm / cool'],
          ['vivid-muted', 'Vivid / muted'],
        ]}
        onCommit={setVariation}
      />
      <label className="flex items-center gap-1 text-xs">
        <input
          type="checkbox"
          checked={limitGuide}
          onChange={(e) => setLimitGuide(e.target.checked)}
        />
        Limit to swatch library
      </label>
      {variationRows.map((row) => (
        <div key={row.join('|')} className="flex gap-1">
          {row.map((color) => (
            <Tip key={color} content={color}>
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-label={`Variation colour ${color}`}
                className="h-6 flex-1 rounded border"
                style={{ background: color }}
                onClick={() => applyPaint(solidPaint(color), 'fill')}
              />
            </Tip>
          ))}
        </div>
      ))}

      <h3 className={panelHeading}>Recolor artwork</h3>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-muted-foreground">Assign</span>
        <ColorPicker value={assignFrom} label="Assign from" onChange={setAssignFrom} />
        <span>→</span>
        <ColorPicker value={assignTo} label="Assign to" onChange={setAssignTo} />
        <Button
          size="sm"
          variant="outline"
          className={btn}
          onClick={() =>
            onDoc(
              recolorAssign(
                doc,
                { [assignFrom]: assignTo },
                {
                  preserveTints,
                  preserveSpotGlobal: preserveSpot,
                },
              ),
            )
          }
        >
          Apply
        </Button>
      </div>
      <div className="flex flex-wrap gap-2 text-xs">
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={preserveTints}
            onChange={(e) => setPreserveTints(e.target.checked)}
          />
          Preserve tints
        </label>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={preserveSpot}
            onChange={(e) => setPreserveSpot(e.target.checked)}
          />
          Preserve spot/global
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <Num label="Reduce to" value={reduceCount} min={1} max={64} onCommit={setReduceCount} />
        <Button
          size="sm"
          variant="outline"
          className={btn}
          onClick={() => {
            const result = reduceColors(doc, reduceCount);
            onDoc(result.document);
            onStatus(`Reduced: ${Object.keys(result.mapping).length} colour(s) merged`);
          }}
        >
          Reduce colours
        </Button>
      </div>
      <div className="flex flex-wrap gap-1">
        {(
          [
            ['grayscale', 'To grayscale'],
            ['spot', 'To spot'],
            ['process', 'To process'],
          ] as const
        ).map(([target, label]) => (
          <Button
            key={target}
            size="sm"
            variant="ghost"
            className={btn}
            onClick={() => onDoc(convertColors(doc, target))}
          >
            {label}
          </Button>
        ))}
        {(
          [
            ['order', 'Randomise order'],
            ['brightness', 'Randomise brightness'],
            ['saturation', 'Randomise saturation'],
          ] as const
        ).map(([randomMode, label]) => (
          <Button
            key={randomMode}
            size="sm"
            variant="ghost"
            className={btn}
            onClick={() => onDoc(randomiseColors(doc, randomMode, Date.now() % 100000))}
          >
            {label}
          </Button>
        ))}
      </div>

      <h3 className={panelHeading}>Edit colours</h3>
      <div className="flex flex-wrap gap-1">
        {(
          [
            [{ op: 'adjust-balance', red: 20, green: 0, blue: -20 }, 'Warm balance'],
            [{ op: 'adjust-balance', red: -20, green: 0, blue: 20 }, 'Cool balance'],
            [{ op: 'blend-front-to-back' }, 'Blend front to back'],
            [{ op: 'blend-horizontal' }, 'Blend horizontally'],
            [{ op: 'blend-vertical' }, 'Blend vertically'],
            [{ op: 'convert-cmyk' }, 'Convert to CMYK'],
            [{ op: 'convert-rgb' }, 'Convert to RGB'],
            [{ op: 'convert-grayscale' }, 'Convert to grayscale'],
            [{ op: 'invert' }, 'Invert colours'],
            [{ op: 'saturate', amount: 25 }, 'Saturate'],
            [{ op: 'saturate', amount: -25 }, 'Desaturate'],
            [{ op: 'overprint-black', threshold: 95 }, 'Overprint black'],
          ] as const
        ).map(([edit, label]) => (
          <Button
            key={label}
            size="sm"
            variant="ghost"
            className={btn}
            onClick={() => onDoc(editColors(doc, edit))}
          >
            {label}
          </Button>
        ))}
      </div>
    </div>
  );
}
