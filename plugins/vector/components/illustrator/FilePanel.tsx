import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { Button } from '@dockflow/lib/components/ui/button';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import { useEffect, useMemo, useState } from 'react';

import { addVersion } from '../../functions/illustrator/add-version';
import { applyDocumentSetup } from '../../functions/illustrator/apply-document-setup';
import { bestClipboardFormat } from '../../functions/illustrator/best-clipboard-format';
import { builtinTemplates } from '../../functions/illustrator/builtin-templates';
import { changeColourProfile } from '../../functions/illustrator/change-colour-profile';
import { clearRecents } from '../../functions/illustrator/clear-recents';
import { compareVersions } from '../../functions/illustrator/compare-versions';
import { contentHash } from '../../functions/illustrator/content-hash';
import { CORE_CATALOGUE } from '../../functions/illustrator/core-engine';
import { corpusCoverage } from '../../functions/illustrator/corpus-coverage';
import { createFromSpec } from '../../functions/illustrator/create-from-spec';
import { defaultAutosave } from '../../functions/illustrator/default-autosave';
import { defaultSaveOptions } from '../../functions/illustrator/default-save-options';
import { deterministicExport } from '../../functions/illustrator/deterministic-export';
import { documentFonts } from '../../functions/illustrator/document-fonts';
import { documentSetup } from '../../functions/illustrator/document-setup';
import { CLIPBOARD_FORMATS, FORMAT_MATRIX } from '../../functions/illustrator/format-fidelity';
import { formatLength } from '../../functions/illustrator/format-length';
import { instantiateTemplate } from '../../functions/illustrator/instantiate-template';
import { intentPresets } from '../../functions/illustrator/intent-presets';
import {
  COLOUR_PROFILES,
  DOCUMENT_UNITS,
  type DocumentIntent,
  type DocumentSession,
  type DocumentUnit,
  INTENT_PRESETS,
  SAVE_FORMATS,
  type SaveFormat,
  type SaveOptions,
} from '../../functions/illustrator/lifecycle';
import { replaceFont } from '../../functions/illustrator/lifecycle-replace-font';
import type {
  DocumentVersion,
  RecentEntry,
  TemplateDef,
} from '../../functions/illustrator/lifecycle-templates';
import { makeUserTemplate } from '../../functions/illustrator/make-user-template';
import type { VectorDocument } from '../../functions/illustrator/model';
import { normalizeRecents } from '../../functions/illustrator/normalize-recents';
import { normalizeTemplates } from '../../functions/illustrator/normalize-templates';
import { normalizeVersions } from '../../functions/illustrator/normalize-versions';
import { performanceBudget } from '../../functions/illustrator/performance-budget';
import { performanceFixture } from '../../functions/illustrator/performance-fixture';
import { placedFileMatrix } from '../../functions/illustrator/placed-file-matrix';
import { planSave } from '../../functions/illustrator/plan-save';
import { pointsToUnit } from '../../functions/illustrator/points-to-unit';
import { reconcileRecents } from '../../functions/illustrator/reconcile-recents';
import { recordRecent } from '../../functions/illustrator/record-recent';
import { removeRecent } from '../../functions/illustrator/remove-recent';
import { roundTripDiff } from '../../functions/illustrator/round-trip-diff';
import { roundTripHarness } from '../../functions/illustrator/round-trip-harness';
import { sceneGraphAudit } from '../../functions/illustrator/scene-graph-audit';
import { spatialIndex } from '../../functions/illustrator/spatial-index';
import { specFromPreset } from '../../functions/illustrator/spec-from-preset';
import { templateCategories } from '../../functions/illustrator/template-categories';
import { toggleRecentPin } from '../../functions/illustrator/toggle-recent-pin';
import { unitToPoints } from '../../functions/illustrator/unit-to-points';
import { REGRESSION_SUITE } from '../../functions/illustrator/verification';
import { virtualisationPlan } from '../../functions/illustrator/virtualisation-plan';
import { panelHeading, panelSection } from './panel-controls';
import { Num } from './panel-controls-num';
import { Sel } from './panel-controls-sel';

const RECENTS_KEY = 'dockflow:illustrator:recents';
const TEMPLATES_KEY = 'dockflow:illustrator:templates';
const VERSIONS_KEY = 'dockflow:illustrator:versions';
const AUTOSAVE_KEY = 'dockflow:illustrator:autosave';
const load = <T,>(key: string, fallback: T): T => {
  try {
    const raw = readScopedMirror(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
const btn = 'rounded border px-2 py-1 text-xs hover:bg-accent disabled:opacity-50';
const input = 'w-full rounded border bg-transparent px-1 py-0.5 text-xs';

export interface SavedDocSummary {
  id: number;
  name: string;
  document: VectorDocument;
  updatedAt: string;
}

/** File / Home sidebar (parity §1): new, templates, recents, save, versions, setup, fonts. */
export function FilePanel({
  doc,
  session,
  savedDocs,
  onOpen,
  onDoc,
  onSave,
  onStatus,
}: {
  doc: VectorDocument;
  session: DocumentSession;
  savedDocs: SavedDocSummary[];
  onOpen: (
    doc: VectorDocument,
    opts: { id: number | null; readOnly?: boolean; isCopy?: boolean },
  ) => void;
  onDoc: (doc: VectorDocument) => void;
  onSave: (mode: 'save' | 'save-as' | 'save-copy', options: SaveOptions, name: string) => void;
  onStatus: (status: string) => void;
}) {
  const [intent, setIntent] = useState<DocumentIntent>('print');
  const [presetId, setPresetId] = useState('print-a4');
  const preset =
    intentPresets(intent).find((p) => p.id === presetId) ??
    intentPresets(intent)[0] ??
    INTENT_PRESETS[0];
  const [spec, setSpec] = useState(() => specFromPreset(preset));
  const [recents, setRecents] = useState<RecentEntry[]>(() =>
    normalizeRecents(load(RECENTS_KEY, [])),
  );
  const [userTemplates, setUserTemplates] = useState<TemplateDef[]>(() =>
    normalizeTemplates(load(TEMPLATES_KEY, [])),
  );
  const [versions, setVersions] = useState<DocumentVersion[]>(() =>
    normalizeVersions(load(VERSIONS_KEY, [])),
  );
  const [autosave, setAutosave] = useState(() => ({
    ...defaultAutosave(),
    ...load(AUTOSAVE_KEY, {}),
  }));
  const [saveOptions, setSaveOptions] = useState<SaveOptions>(() => defaultSaveOptions());
  const [saveName, setSaveName] = useState(doc.name);
  const [category, setCategory] = useState('All');
  const [fontFrom, setFontFrom] = useState('');
  const [fontTo, setFontTo] = useState('Noto Sans');
  const templates = useMemo(() => [...builtinTemplates(), ...userTemplates], [userTemplates]);
  const fonts = useMemo(() => documentFonts(doc, []), [doc]);
  const setup = documentSetup(doc);
  const plan = planSave(doc, session, 'save-as', saveOptions, saveName);

  useEffect(() => writeScopedMirror(RECENTS_KEY, JSON.stringify(recents)), [recents]);
  useEffect(() => writeScopedMirror(TEMPLATES_KEY, JSON.stringify(userTemplates)), [userTemplates]);
  useEffect(() => writeScopedMirror(VERSIONS_KEY, JSON.stringify(versions)), [versions]);
  useEffect(() => writeScopedMirror(AUTOSAVE_KEY, JSON.stringify(autosave)), [autosave]);
  useEffect(() => setSaveName(doc.name), [doc.name]);
  const reconciled = reconcileRecents(
    recents,
    savedDocs.map((d) => d.id),
  );

  const open = (
    next: VectorDocument,
    id: number | null,
    opts: { readOnly?: boolean; isCopy?: boolean } = {},
  ) => {
    setRecents((r) => recordRecent(r, { documentId: id, name: next.name }));
    onOpen(next, { id, ...opts });
  };

  return (
    <div className={panelSection}>
      <p className="text-xs text-muted-foreground">
        {session.name}
        {session.dirty ? ' • unsaved changes' : ' • saved'}
        {session.readOnly ? ' • read-only' : ''}
        {session.isCopy ? ' • copy' : ''}
      </p>

      <h3 className={panelHeading}>New document</h3>
      <Sel
        label="Intent"
        value={intent}
        options={[
          ['print', 'Print'],
          ['web', 'Web'],
          ['mobile', 'Mobile'],
          ['film-video', 'Film & Video'],
          ['art-illustration', 'Art & Illustration'],
        ]}
        onCommit={(next) => {
          setIntent(next);
          const first = intentPresets(next)[0] ?? INTENT_PRESETS[0];
          setPresetId(first.id);
          setSpec(specFromPreset(first));
        }}
      />
      <Sel
        label="Preset"
        value={preset.id}
        options={intentPresets(intent).map((p) => [p.id, p.name] as [string, string])}
        onCommit={(id) => {
          setPresetId(id);
          const found = intentPresets(intent).find((p) => p.id === id);
          if (found) setSpec(specFromPreset(found));
        }}
      />
      <label className="block text-xs">
        Name
        <input
          className={input}
          value={spec.name}
          onChange={(e) => setSpec({ ...spec, name: e.target.value })}
        />
      </label>
      <Num
        label={`Width (${spec.unit})`}
        value={Math.round(spec.width * 100) / 100}
        step={0.1}
        onCommit={(width) => setSpec({ ...spec, width })}
      />
      <Num
        label={`Height (${spec.unit})`}
        value={Math.round(spec.height * 100) / 100}
        step={0.1}
        onCommit={(height) => setSpec({ ...spec, height })}
      />
      <Sel
        label="Units"
        value={spec.unit}
        options={DOCUMENT_UNITS.map((u) => [u, u] as [DocumentUnit, string])}
        onCommit={(unit) => setSpec({ ...spec, unit })}
      />
      <Sel
        label="Orientation"
        value={spec.orientation}
        options={[
          ['portrait', 'Portrait'],
          ['landscape', 'Landscape'],
        ]}
        onCommit={(orientation) => setSpec({ ...spec, orientation })}
      />
      <Num
        label="Artboards"
        value={spec.artboardCount}
        onCommit={(artboardCount) => setSpec({ ...spec, artboardCount })}
      />
      <Num
        label="Columns (0 = row)"
        value={spec.columns}
        onCommit={(columns) => setSpec({ ...spec, columns })}
      />
      <Num
        label="Spacing (pt)"
        value={spec.spacing}
        onCommit={(spacing) => setSpec({ ...spec, spacing })}
      />
      <Sel
        label="Colour mode"
        value={spec.colorMode}
        options={[
          ['rgb', 'RGB'],
          ['cmyk', 'CMYK'],
        ]}
        onCommit={(colorMode) => setSpec({ ...spec, colorMode })}
      />
      <Num
        label="Raster effects (ppi)"
        value={spec.rasterEffectsResolution}
        step={10}
        onCommit={(rasterEffectsResolution) => setSpec({ ...spec, rasterEffectsResolution })}
      />
      <Sel
        label="Preview"
        value={spec.previewMode}
        options={[
          ['default', 'Default'],
          ['outline', 'Outline'],
          ['pixel', 'Pixel'],
          ['overprint', 'Overprint'],
        ]}
        onCommit={(previewMode) => setSpec({ ...spec, previewMode })}
      />
      <Num
        label="Bleed (pt, linked)"
        value={spec.bleed.top}
        step={0.5}
        onCommit={(top) =>
          setSpec({
            ...spec,
            bleedLinked: true,
            bleed: { top, right: top, bottom: top, left: top },
          })
        }
      />
      <Button
        variant="ghost"
        size="sm"
        type="button"
        className={btn}
        onClick={() => open(createFromSpec(spec), null)}
      >
        Create document
      </Button>

      <h3 className={panelHeading}>Templates</h3>
      <Sel
        label="Category"
        value={category}
        options={[
          ['All', 'All'],
          ...templateCategories(templates).map((c) => [c, c] as [string, string]),
        ]}
        onCommit={setCategory}
      />
      <div className="grid grid-cols-2 gap-1">
        {templates
          .filter((t) => category === 'All' || t.category === category)
          .map((template) => (
            <Button
              variant="ghost"
              size="none"
              key={template.id}
              type="button"
              aria-label={`${template.name} · ${template.category}`}
              className="rounded border p-1 text-start text-xs hover:bg-accent"
              onClick={() => open(instantiateTemplate(template), null)}
            >
              <span
                className="mb-1 flex h-8 overflow-hidden rounded"
                style={{ aspectRatio: String(Math.min(2, Math.max(0.5, template.preview.aspect))) }}
              >
                {template.preview.colors.map((color) => (
                  <span key={color} className="flex-1" style={{ background: color }} />
                ))}
              </span>
              {template.name}
              <span className="block text-muted-foreground">{template.category}</span>
            </Button>
          ))}
      </div>
      <Button
        variant="ghost"
        size="sm"
        type="button"
        className={btn}
        onClick={() => {
          setUserTemplates((t) => [makeUserTemplate(doc, `${doc.name} template`), ...t]);
          onStatus('Saved as template (.ait equivalent)');
        }}
      >
        Save current as template
      </Button>

      <h3 className={panelHeading}>Recent &amp; account documents</h3>
      {reconciled.length === 0 && (
        <p className="text-xs text-muted-foreground">No recent documents.</p>
      )}
      {reconciled.map((recent, index) => (
        <div
          key={`${recent.documentId}-${recent.name}`}
          className="flex items-center gap-1 text-xs"
        >
          <span className="min-w-0 flex-1 truncate">
            {recent.pinned ? '📌 ' : ''}
            {recent.name}
            {recent.missing ? ' (missing)' : ''}
          </span>
          <Button
            variant="ghost"
            size="sm"
            type="button"
            className={btn}
            onClick={() => setRecents(toggleRecentPin(recents, index))}
          >
            {recent.pinned ? 'Unpin' : 'Pin'}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            type="button"
            className={btn}
            onClick={() => setRecents(removeRecent(recents, index))}
          >
            Remove
          </Button>
        </div>
      ))}
      {reconciled.length > 0 && (
        <Button
          variant="ghost"
          size="sm"
          type="button"
          className={btn}
          onClick={() => setRecents(clearRecents(recents))}
        >
          Clear recents (keep pinned)
        </Button>
      )}
      {savedDocs.map((saved) => (
        <div key={saved.id} className="flex flex-wrap items-center gap-1 text-xs">
          <span className="min-w-0 flex-1 truncate">{saved.name}</span>
          <Button
            variant="ghost"
            size="sm"
            type="button"
            className={btn}
            onClick={() => open(saved.document, saved.id)}
          >
            Open
          </Button>
          <Button
            variant="ghost"
            size="sm"
            type="button"
            className={btn}
            onClick={() => open(saved.document, null, { isCopy: true })}
          >
            Copy
          </Button>
          <Button
            variant="ghost"
            size="sm"
            type="button"
            className={btn}
            onClick={() => open(saved.document, saved.id, { readOnly: true })}
          >
            Read-only
          </Button>
        </div>
      ))}

      <h3 className={panelHeading}>Save</h3>
      <label className="block text-xs">
        Name
        <input className={input} value={saveName} onChange={(e) => setSaveName(e.target.value)} />
      </label>
      <Sel
        label="Format"
        value={saveOptions.format}
        options={SAVE_FORMATS.map((f) => [f.id, f.label] as [SaveFormat, string])}
        onCommit={(format) => setSaveOptions({ ...saveOptions, format })}
      />
      <label className="flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          checked={saveOptions.pdfCompatible}
          onChange={(e) => setSaveOptions({ ...saveOptions, pdfCompatible: e.target.checked })}
        />
        PDF-compatible content (.ai)
      </label>
      <label className="flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          checked={saveOptions.embedIccProfile}
          onChange={(e) => setSaveOptions({ ...saveOptions, embedIccProfile: e.target.checked })}
        />
        Embed ICC profile
      </label>
      <label className="flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          checked={saveOptions.includeLinkedFiles}
          onChange={(e) => setSaveOptions({ ...saveOptions, includeLinkedFiles: e.target.checked })}
        />
        Include linked files
      </label>
      <Num
        label="Font subset threshold %"
        value={saveOptions.fontSubsetThreshold}
        onCommit={(fontSubsetThreshold) => setSaveOptions({ ...saveOptions, fontSubsetThreshold })}
      />
      <p className="text-xs text-muted-foreground">
        {plan.filename} · ~{Math.round(plan.estimatedBytes / 1024)} KB
        {plan.notes.map((note) => (
          <span key={note} className="block">
            {note}
          </span>
        ))}
      </p>
      <div className="flex flex-wrap gap-1">
        <Button
          variant="ghost"
          size="sm"
          type="button"
          className={btn}
          disabled={session.readOnly}
          onClick={() => onSave('save', saveOptions, saveName)}
        >
          Save
        </Button>
        <Button
          variant="ghost"
          size="sm"
          type="button"
          className={btn}
          onClick={() => onSave('save-as', saveOptions, saveName)}
        >
          Save As
        </Button>
        <Button
          variant="ghost"
          size="sm"
          type="button"
          className={btn}
          onClick={() => onSave('save-copy', saveOptions, saveName)}
        >
          Save a Copy
        </Button>
      </div>
      <label className="flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          checked={autosave.enabled}
          onChange={(e) => setAutosave({ ...autosave, enabled: e.target.checked })}
        />
        AutoSave
      </label>
      <Num
        label="AutoSave interval (s)"
        value={autosave.intervalSeconds}
        step={10}
        onCommit={(intervalSeconds) => setAutosave({ ...autosave, intervalSeconds })}
      />

      <h3 className={panelHeading}>Version history</h3>
      <Button
        variant="ghost"
        size="sm"
        type="button"
        className={btn}
        onClick={() => {
          setVersions((v) => addVersion(v, doc, `Version ${v.length + 1}`));
          onStatus('Version snapshot saved');
        }}
      >
        Snapshot version
      </Button>
      {versions.map((version) => {
        const diff = compareVersions(version.document, doc);
        return (
          <div key={version.id} className="text-xs">
            <span className="font-medium">{version.label}</span>{' '}
            <span className="text-muted-foreground">
              {new Date(version.savedAt).toLocaleString(getAccountLocale().locale, {
                timeZone: getAccountLocale().timeZone,
              })}{' '}
              · {diff.objectsBefore} → {diff.objectsAfter} objects
              {diff.addedNames.length ? ` · +${diff.addedNames.join(', ')}` : ''}
              {diff.removedNames.length ? ` · −${diff.removedNames.join(', ')}` : ''}
            </span>
            <Button
              variant="ghost"
              size="sm"
              type="button"
              className={`${btn} ms-1`}
              onClick={() => open(version.document, session.documentId)}
            >
              Restore
            </Button>
          </div>
        );
      })}

      <h3 className={panelHeading}>Document info &amp; setup</h3>
      {(['title', 'author', 'description', 'copyrightNotice', 'copyrightUrl'] as const).map(
        (key) => (
          <label key={key} className="block text-xs capitalize">
            {key}
            <input
              className={input}
              value={doc.metadata[key]}
              onChange={(e) =>
                onDoc({ ...doc, metadata: { ...doc.metadata, [key]: e.target.value } })
              }
            />
          </label>
        ),
      )}
      <label className="block text-xs">
        Keywords (comma separated)
        <input
          className={input}
          value={doc.metadata.keywords.join(', ')}
          onChange={(e) =>
            onDoc({
              ...doc,
              metadata: {
                ...doc.metadata,
                keywords: e.target.value
                  .split(',')
                  .map((k) => k.trim())
                  .filter(Boolean),
              },
            })
          }
        />
      </label>
      <Sel
        label="Copyright"
        value={doc.metadata.copyrightStatus}
        options={[
          ['unknown', 'Unknown'],
          ['copyrighted', 'Copyrighted'],
          ['public-domain', 'Public domain'],
        ]}
        onCommit={(copyrightStatus) =>
          onDoc({ ...doc, metadata: { ...doc.metadata, copyrightStatus } })
        }
      />
      <p className="text-xs text-muted-foreground">
        {doc.artboards.length} artboard(s) ·{' '}
        {formatLength(doc.artboards[0]?.width ?? 0, setup.unit)} ×{' '}
        {formatLength(doc.artboards[0]?.height ?? 0, setup.unit)} · {doc.colorMode.toUpperCase()} ·{' '}
        {pointsToUnit(unitToPoints(1, setup.unit), setup.unit)} {setup.unit}
      </p>
      <Num
        label="Bleed (pt)"
        value={setup.bleed.top}
        step={0.5}
        onCommit={(top) =>
          onDoc(
            applyDocumentSetup(doc, {
              bleed: { top, right: top, bottom: top, left: top },
              bleedLinked: true,
            }),
          )
        }
      />
      <Num
        label="Raster effects (ppi)"
        value={setup.rasterEffectsResolution}
        step={10}
        onCommit={(rasterEffectsResolution) =>
          onDoc(applyDocumentSetup(doc, { rasterEffectsResolution }))
        }
      />
      <label className="flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          checked={setup.transparencyGrid.show}
          onChange={(e) =>
            onDoc(
              applyDocumentSetup(doc, {
                transparencyGrid: { ...setup.transparencyGrid, show: e.target.checked },
              }),
            )
          }
        />
        Transparency grid
      </label>
      <div className="flex flex-wrap gap-1">
        <Button
          variant="ghost"
          size="sm"
          type="button"
          className={btn}
          onClick={() => {
            const target = doc.colorMode === 'rgb' ? 'cmyk' : 'rgb';
            const result = changeColourProfile(
              doc,
              { mode: target, profile: COLOUR_PROFILES[target][0] },
              'convert',
            );
            onDoc(result.document);
            onStatus(result.warning);
          }}
        >
          Convert to {doc.colorMode === 'rgb' ? 'CMYK' : 'RGB'}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          type="button"
          className={btn}
          onClick={() => {
            const target = doc.colorMode === 'rgb' ? 'cmyk' : 'rgb';
            const result = changeColourProfile(
              doc,
              { mode: target, profile: COLOUR_PROFILES[target][0] },
              'assign',
            );
            onDoc(result.document);
            onStatus(result.warning);
          }}
        >
          Assign {doc.colorMode === 'rgb' ? 'CMYK' : 'RGB'} profile
        </Button>
      </div>

      <h3 className={panelHeading}>Document fonts</h3>
      {fonts.length === 0 && <p className="text-xs text-muted-foreground">No text objects.</p>}
      {fonts.map((font) => (
        <p key={font.family} className="text-xs">
          {font.family} · {font.uses} use(s){font.missing ? ' · missing' : ''}
        </p>
      ))}
      <label className="block text-xs">
        Find font
        <input
          className={input}
          value={fontFrom}
          onChange={(e) => setFontFrom(e.target.value)}
          placeholder={fonts[0]?.family ?? ''}
          aria-label={fonts[0]?.family ?? ''}
        />
      </label>
      <label className="block text-xs">
        Replace with
        <input className={input} value={fontTo} onChange={(e) => setFontTo(e.target.value)} />
      </label>
      <Button
        variant="ghost"
        size="sm"
        type="button"
        className={btn}
        disabled={!fontFrom || !fontTo}
        onClick={() => {
          const result = replaceFont(doc, fontFrom, fontTo);
          onDoc(result.document);
          onStatus(`Replaced ${result.replaced} text object(s)`);
        }}
      >
        Replace font document-wide
      </Button>

      <h3 className={panelHeading}>Formats &amp; round-trip</h3>
      <p className="text-xs text-muted-foreground">
        {FORMAT_MATRIX.filter((f) => f.read === 'full' && f.write === 'full').length} full
        read/write ·{' '}
        {FORMAT_MATRIX.filter((f) => f.read === 'partial' || f.write === 'partial').length} partial
        · {FORMAT_MATRIX.filter((f) => f.read === 'status-only').length} status-only (decoder
        decisions pending)
      </p>
      {FORMAT_MATRIX.filter((f) => f.gate).map((f) => (
        <p key={f.id} className="text-xs">
          {f.label}: {f.read}/{f.write} — {f.gate}
        </p>
      ))}
      <p className="text-xs text-muted-foreground">
        Deterministic hash {contentHash(doc)} · self-diff fidelity{' '}
        {roundTripDiff(doc, doc).fidelityScore}% · clipboard{' '}
        {CLIPBOARD_FORMATS.map((c) => c.id).join(', ')} (best here:{' '}
        {bestClipboardFormat('dockflow').id}) · placed link/embed for{' '}
        {placedFileMatrix().filter((e) => e.link).length} formats
      </p>

      <h3 className={panelHeading}>Core engine</h3>
      <p className="text-xs text-muted-foreground">
        {sceneGraphAudit(doc).objects} objects · {sceneGraphAudit(doc).layers} layers ·{' '}
        {sceneGraphAudit(doc).artboards} artboards · stable ids{' '}
        {sceneGraphAudit(doc).stableIds ? 'yes' : 'no'} · spatial index {spatialIndex(doc).cells}{' '}
        cells (max load {spatialIndex(doc).maxCellLoad}) · render{' '}
        {virtualisationPlan(doc, { x: 0, y: 0, width: 800, height: 600 }).render}/
        {virtualisationPlan(doc, { x: 0, y: 0, width: 800, height: 600 }).total} in viewport · frame
        estimate {performanceBudget(doc).estimatedFrameMs}ms / 16ms · export hash{' '}
        {deterministicExport(doc).hash}
      </p>
      {CORE_CATALOGUE.filter((c) => c.status !== 'full').map((c) => (
        <p key={c.id} className="text-xs">
          {c.label}: {c.status} — {c.note}
        </p>
      ))}
      <h3 className={panelHeading}>Verification</h3>
      <p className="text-xs text-muted-foreground">
        {corpusCoverage().fixtures} fixtures · {corpusCoverage().sections} sections ·{' '}
        {corpusCoverage().formats.join('/')} · self round-trip fidelity{' '}
        {roundTripHarness(doc, doc).fidelityScore}% · byte-stable{' '}
        {String(roundTripHarness(doc, doc).byteStable)} · performance fixture{' '}
        {performanceFixture().objects} objects · regression suite {REGRESSION_SUITE.length} checks
      </p>
    </div>
  );
}
