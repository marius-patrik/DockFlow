import { useMutation } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { annotateProject } from '@/lib/kicad/annotate-project';
import { ercReport } from '@/lib/kicad/erc-report';
import { excludeMarker } from '@/lib/kicad/exclude-marker';
import { normalizeErcSettings } from '@/lib/kicad/normalize-erc-settings';
import { pinConflictMatrix } from '@/lib/kicad/pin-conflict-matrix';
import { removeExclusion } from '@/lib/kicad/remove-exclusion';
import { runErcProject } from '@/lib/kicad/run-erc-project';
import type { ErcMarker, Schematic } from '@/lib/kicad/schematic';
import { PIN_ELECTRICAL_TYPES } from '@/lib/kicad/schematic-annotation-erc';
import { setPinConflict } from '@/lib/kicad/set-pin-conflict';
import { setReference } from '@/lib/kicad/set-reference';
import { setRuleSeverity } from '@/lib/kicad/set-rule-severity';
import { useTRPC } from '@/lib/trpc';

interface Props {
  /** Sheet currently being edited (manual reference edit target). */
  schematic: Schematic;
  /** Whole hierarchy folded back to the root document. */
  root: Schematic;
  selectedUuid: string | null;
  selectedUuids: string[];
  onCommit: (label: string, next: Schematic) => void;
  /** Apply a new root document (annotation / ERC settings). */
  onCommitRoot: (label: string, next: Schematic) => void;
  onLocate: (marker: ErcMarker) => void;
}

const selectClass = 'w-full rounded border bg-background px-1 py-0.5';

/**
 * Annotation + ERC section (slice 30): hierarchy annotation with
 * preview, manual reference editing, ERC marker list with severity
 * filter and click-to-locate, exclusions with comments, per-rule
 * severities, the pin-conflict matrix editor, and live ERC from the
 * server debounced after edits land.
 */
export function SchematicChecksSection(props: Props) {
  const { t } = useTranslation();
  const { schematic, root } = props;
  const settings = useMemo(() => normalizeErcSettings(root.ercSettings), [root.ercSettings]);
  const [scope, setScope] = useState<'all' | 'selected' | 'sheet'>('all');
  const [order, setOrder] = useState<'x-then-y' | 'y-then-x'>('x-then-y');
  const [numbering, setNumbering] = useState<'first-free' | 'by-sheet'>('first-free');
  const [existing, setExisting] = useState<'keep' | 'reset'>('keep');
  const [fillGaps, setFillGaps] = useState(true);
  const [severityFilter, setSeverityFilter] = useState<'all' | 'error' | 'warning'>('all');
  const [referenceDraft, setReferenceDraft] = useState('');
  const [referenceSubmitted, setReferenceSubmitted] = useState(false);
  const [excludeComment, setExcludeComment] = useState('');
  const [matrixA, setMatrixA] = useState('output');
  const [matrixB, setMatrixB] = useState('output');
  const [message, setMessage] = useState('');
  const [liveResult, setLiveResult] = useState<ReturnType<typeof runErcProject> | null>(null);
  const [liveState, setLiveState] = useState<'local' | 'pending' | 'server'>('local');

  const localResult = useMemo(() => runErcProject(root), [root]);
  const result = liveResult ?? localResult;

  // Live ERC: debounced server run after edits land; the local result
  // stays visible until the server reply arrives.
  const trpc = useTRPC();
  const ercMutation = useMutation(trpc.kicad.schematicChecks.ercProject.mutationOptions());
  const mutateRef = useRef(ercMutation.mutateAsync);
  mutateRef.current = ercMutation.mutateAsync;
  useEffect(() => {
    setLiveState('pending');
    const timer = setTimeout(() => {
      mutateRef
        .current({ schematic: root as never })
        .then((serverResult) => {
          setLiveResult(serverResult as ReturnType<typeof runErcProject>);
          setLiveState('server');
        })
        .catch(() => setLiveState('local'));
    }, 600);
    return () => clearTimeout(timer);
  }, [root]);

  const annotateOptions = useMemo(
    () => ({ scope, selectedUuids: props.selectedUuids, order, numbering, existing, fillGaps }),
    [scope, props.selectedUuids, order, numbering, existing, fillGaps],
  );
  const preview = useMemo(
    () => annotateProject(root, annotateOptions).changes,
    [root, annotateOptions],
  );
  const selectedSymbol = schematic.symbols.find((symbol) => symbol.uuid === props.selectedUuid);
  const markers = result.markers.filter(
    (marker) => severityFilter === 'all' || marker.severity === severityFilter,
  );
  const rules = [...new Set(result.markers.map((marker) => marker.rule))].sort();
  const matrix = useMemo(() => pinConflictMatrix(settings), [settings]);
  const matrixCell = matrix.find((cell) => cell.a === matrixA && cell.b === matrixB);

  const commitSettings = (label: string, next: typeof settings) =>
    props.onCommitRoot(label, { ...root, ercSettings: next });

  const download = (filename: string, content: string) => {
    const url = URL.createObjectURL(new Blob([content], { type: 'text/plain' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const referenceErrors = referenceSubmitted
    ? validateRequiredText(
        [{ fieldId: 'kicad-new-reference', label: 'New reference', value: referenceDraft }],
        t('formFieldRequired'),
      )
    : [];
  const submitReference = () => {
    if (!selectedSymbol) return;
    setReferenceSubmitted(true);
    const first = firstFormErrorFieldId(
      validateRequiredText(
        [{ fieldId: 'kicad-new-reference', label: 'New reference', value: referenceDraft }],
        t('formFieldRequired'),
      ),
    );
    if (first) return focusFormField(first);
    try {
      props.onCommit(
        `Rename ${selectedSymbol.reference} to ${referenceDraft.trim()}`,
        setReference(schematic, selectedSymbol.uuid, referenceDraft),
      );
      setReferenceDraft('');
      setReferenceSubmitted(false);
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <div className="flex flex-col gap-2 border-t pt-2 text-xs">
      <p className="font-medium">Annotation &amp; ERC</p>

      <div className="grid grid-cols-2 gap-1">
        <label>
          Scope
          <select
            className={selectClass}
            value={scope}
            onChange={(event) => setScope(event.target.value as typeof scope)}
          >
            <option value="all">All sheets</option>
            <option value="selected">Selected</option>
            <option value="sheet">Current sheet</option>
          </select>
        </label>
        <label>
          Order
          <select
            className={selectClass}
            value={order}
            onChange={(event) => setOrder(event.target.value as typeof order)}
          >
            <option value="x-then-y">By position X, then Y</option>
            <option value="y-then-x">By position Y, then X</option>
          </select>
        </label>
        <label>
          Numbering
          <select
            className={selectClass}
            value={numbering}
            onChange={(event) => setNumbering(event.target.value as typeof numbering)}
          >
            <option value="first-free">First free number</option>
            <option value="by-sheet">By sheet (×100)</option>
          </select>
        </label>
        <label>
          Existing
          <select
            className={selectClass}
            value={existing}
            onChange={(event) => setExisting(event.target.value as typeof existing)}
          >
            <option value="keep">Keep existing</option>
            <option value="reset">Reset all</option>
          </select>
        </label>
      </div>
      <label className="flex items-center gap-1">
        <input
          type="checkbox"
          checked={fillGaps}
          onChange={(event) => setFillGaps(event.target.checked)}
        />
        Fill gaps after deletions
      </label>
      <p className="text-muted-foreground">
        {preview.length === 0
          ? 'Annotation preview: no changes'
          : `Annotation preview: ${preview
              .slice(0, 6)
              .map((change) => `${change.from}→${change.to}`)
              .join(', ')}${preview.length > 6 ? ` … +${preview.length - 6}` : ''}`}
      </p>
      <Button
        size="sm"
        disabled={preview.length === 0}
        onClick={() =>
          props.onCommitRoot('Annotate schematic', annotateProject(root, annotateOptions).schematic)
        }
      >
        Annotate
      </Button>

      {selectedSymbol && (
        <div className="grid gap-1">
          <FormErrorSummary errors={referenceErrors} />
          <div className="flex items-end gap-1">
            <span className="shrink-0 pb-1.5">Reference {selectedSymbol.reference} →</span>
            <span className="grid flex-1 gap-1">
              <label htmlFor="kicad-new-reference">
                New reference
                <RequiredMark />
              </label>
              <Input
                id="kicad-new-reference"
                aria-label="New reference"
                aria-required
                aria-invalid={referenceErrors[0] ? true : undefined}
                aria-describedby={referenceErrors[0] ? 'kicad-new-reference-error' : undefined}
                value={referenceDraft}
                placeholder="R12"
                onChange={(event) => setReferenceDraft(event.target.value)}
                onKeyDown={(event) => event.key === 'Enter' && submitReference()}
              />
              {referenceErrors[0] ? (
                <p id="kicad-new-reference-error" className="text-destructive">
                  {referenceErrors[0].message}
                </p>
              ) : null}
            </span>
            <Button size="sm" variant="outline" onClick={submitReference}>
              Rename
            </Button>
          </div>
        </div>
      )}
      {message && <p className="text-destructive">{message}</p>}

      <div className="flex items-center justify-between gap-1">
        <p>
          ERC: {result.counts.errors} errors · {result.counts.warnings} warnings
          {result.counts.excluded > 0 ? ` · ${result.counts.excluded} excluded` : ''}
        </p>
        <span className="text-muted-foreground">
          {liveState === 'server'
            ? 'live (server)'
            : liveState === 'pending'
              ? 'checking…'
              : 'local'}
        </span>
      </div>
      <div className="flex items-center gap-1">
        <select
          aria-label="Severity filter"
          className={selectClass}
          value={severityFilter}
          onChange={(event) => setSeverityFilter(event.target.value as typeof severityFilter)}
        >
          <option value="all">All severities</option>
          <option value="error">Errors only</option>
          <option value="warning">Warnings only</option>
        </select>
        <Button
          size="sm"
          variant="outline"
          onClick={() => download('erc-report.txt', ercReport(result.markers, 'text'))}
        >
          Report
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => download('erc-report.json', ercReport(result.markers, 'json'))}
        >
          JSON
        </Button>
      </div>
      <Input
        aria-label="Exclusion comment"
        value={excludeComment}
        placeholder="Exclusion comment (for Exclude buttons)"
        onChange={(event) => setExcludeComment(event.target.value)}
      />
      <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto">
        {markers.slice(0, 100).map((marker) => (
          <li
            key={`${marker.sheetPath ?? ''}-${marker.rule}-${marker.message}`}
            className="flex items-start gap-1"
          >
            <Tip content="Click to locate">
              <Button
                variant="destructive"
                size="default"
                type="button"
                className={`min-w-0 flex-1 text-start ${marker.severity === 'error' ? 'text-destructive' : ''}`}
                onClick={() => props.onLocate(marker)}
              >
                [{marker.rule}] {marker.sheetName ? `${marker.sheetName}: ` : ''}
                {marker.message}
              </Button>
            </Tip>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                commitSettings(
                  `Exclude ERC ${marker.rule}`,
                  excludeMarker(settings, marker, excludeComment),
                )
              }
            >
              Exclude
            </Button>
          </li>
        ))}
        {markers.length === 0 && <li className="text-muted-foreground">No markers</li>}
      </ul>

      {result.excluded.length > 0 && (
        <div>
          <p className="font-medium">Excluded</p>
          <ul className="flex flex-col gap-1">
            {result.excluded.map((marker) => (
              <li
                key={`${marker.rule}-${marker.message}`}
                className="flex items-start gap-1 text-muted-foreground"
              >
                <span className="min-w-0 flex-1">
                  [{marker.rule}] {marker.message}
                  {marker.comment ? ` — ${marker.comment}` : ''}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    const settingsIndex = settings.exclusions.findIndex(
                      (entry) => entry.rule === marker.rule && entry.message === marker.message,
                    );
                    if (settingsIndex >= 0) {
                      commitSettings(
                        'Remove ERC exclusion',
                        removeExclusion(settings, settingsIndex),
                      );
                    }
                  }}
                >
                  Restore
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {rules.length > 0 && (
        <div>
          <p className="font-medium">Rule severities</p>
          {rules.map((rule) => (
            <label key={rule} className="flex items-center justify-between gap-1">
              <span className="truncate">{rule}</span>
              <select
                aria-label={`Severity for ${rule}`}
                className="rounded border bg-background px-1 py-0.5"
                value={settings.severities[rule] ?? 'default'}
                onChange={(event) =>
                  commitSettings(
                    `ERC severity ${rule}`,
                    setRuleSeverity(
                      settings,
                      rule,
                      event.target.value as 'error' | 'warning' | 'ignore' | 'default',
                    ),
                  )
                }
              >
                <option value="default">Default</option>
                <option value="error">Error</option>
                <option value="warning">Warning</option>
                <option value="ignore">Ignore</option>
              </select>
            </label>
          ))}
        </div>
      )}

      <div>
        <p className="font-medium">Pin conflict matrix</p>
        <div className="grid grid-cols-3 gap-1">
          <select
            aria-label="Pin type A"
            className={selectClass}
            value={matrixA}
            onChange={(event) => setMatrixA(event.target.value)}
          >
            {PIN_ELECTRICAL_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
          <select
            aria-label="Pin type B"
            className={selectClass}
            value={matrixB}
            onChange={(event) => setMatrixB(event.target.value)}
          >
            {PIN_ELECTRICAL_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
          <select
            aria-label="Pin conflict verdict"
            className={selectClass}
            value={matrixCell?.overridden ? matrixCell.verdict : 'default'}
            onChange={(event) =>
              commitSettings(
                'Pin conflict matrix',
                setPinConflict(
                  settings,
                  matrixA,
                  matrixB,
                  event.target.value as 'error' | 'warning' | 'ok' | 'default',
                ),
              )
            }
          >
            <option value="default">Default ({matrixCell?.verdict ?? 'ok'})</option>
            <option value="error">Error</option>
            <option value="warning">Warning</option>
            <option value="ok">OK</option>
          </select>
        </div>
        <p className="text-muted-foreground">
          {matrix.filter((cell) => cell.overridden).length / 1} overridden pair
          {matrix.filter((cell) => cell.overridden).length === 1 ? '' : 's'} (symmetric)
        </p>
      </div>
    </div>
  );
}
