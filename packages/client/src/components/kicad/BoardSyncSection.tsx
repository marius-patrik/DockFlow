import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { applyForwardAnnotation } from '@/lib/kicad/apply-forward-annotation';
import { backAnnotate } from '@/lib/kicad/back-annotate';
import type { Board } from '@/lib/kicad/board';
import { footprintForSymbol } from '@/lib/kicad/footprint-for-symbol';
import { planForwardAnnotation } from '@/lib/kicad/plan-forward-annotation';
import type { PlacedSymbol, Schematic } from '@/lib/kicad/schematic';
import { syncReportText } from '@/lib/kicad/sync-report-text';

interface Props {
  board: Board;
  schematic: Schematic;
  selectedSymbol: PlacedSymbol | null;
  onApplyBoard: (board: Board) => void;
  onBackAnnotate: (schematic: Schematic) => void;
  onCrossProbeBoard: (footprintUuid: string) => void;
}

const selectClass = 'w-full rounded border bg-background px-1 py-0.5';

/**
 * Board sync section (slice 31): forward annotation options with a
 * live change-report preview, back-annotation, report copy and
 * cross-probing to the board editor.
 */
export function BoardSyncSection(props: Props) {
  const { board, schematic, selectedSymbol } = props;
  const [matchBy, setMatchBy] = useState<'reference' | 'path'>('reference');
  const [reassign, setReassign] = useState(true);
  const [deleteExtra, setDeleteExtra] = useState(true);
  const [notice, setNotice] = useState('');
  const options = useMemo(
    () => ({ matchBy, reassignFootprints: reassign, deleteExtraFootprints: deleteExtra }),
    [matchBy, reassign, deleteExtra],
  );
  const report = useMemo(
    () => planForwardAnnotation(board, schematic, options),
    [board, schematic, options],
  );
  const probeTarget = selectedSymbol ? footprintForSymbol(board, selectedSymbol) : undefined;
  const summary = `${report.added.length} added · ${report.removed.length} removed · ${report.changed.length} changes · ${report.unchanged.length} unchanged`;

  return (
    <div className="flex flex-col gap-2 border-t pt-2 text-xs">
      <p className="font-medium">Board sync</p>
      <label className="flex flex-col gap-0.5">
        Match footprints by
        <select
          className={selectClass}
          value={matchBy}
          onChange={(event) => setMatchBy(event.target.value as 'reference' | 'path')}
        >
          <option value="reference">Reference</option>
          <option value="path">Timestamp (UUID path)</option>
        </select>
      </label>
      <label className="flex items-center gap-1.5">
        <input
          type="checkbox"
          checked={reassign}
          onChange={(event) => setReassign(event.target.checked)}
        />
        Reassign footprints
      </label>
      <label className="flex items-center gap-1.5">
        <input
          type="checkbox"
          checked={deleteExtra}
          onChange={(event) => setDeleteExtra(event.target.checked)}
        />
        Delete extra footprints
      </label>
      <p className="text-muted-foreground" role="status">
        {summary}
      </p>
      <div className="max-h-40 overflow-y-auto rounded border p-1.5">
        {report.added.map((reference) => (
          <p key={`add-${reference}`}>+ {reference}</p>
        ))}
        {report.removed.map((reference) => (
          <p key={`remove-${reference}`} className="text-destructive">
            − {reference}
          </p>
        ))}
        {report.changed.slice(0, 60).map((change) => (
          <p key={`${change.reference}-${change.field}-${change.from}-${change.to}`}>
            {change.reference} {change.field}: {change.from} → {change.to}
          </p>
        ))}
        {report.keptExtra.map((reference) => (
          <p key={`keep-${reference}`} className="text-muted-foreground">
            kept extra {reference}
          </p>
        ))}
        {report.warnings.map((warning) => (
          <p key={warning} className="text-muted-foreground">
            ⚠ {warning}
          </p>
        ))}
        {report.added.length + report.removed.length + report.changed.length === 0 && (
          <p className="text-muted-foreground">Board is in sync with the schematic.</p>
        )}
      </div>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          onClick={() => {
            const result = applyForwardAnnotation(board, schematic, options);
            props.onApplyBoard(result.board);
            setNotice(`Forward annotation applied: ${summary}`);
          }}
        >
          Update PCB (F8)
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            const result = backAnnotate(board, schematic);
            props.onBackAnnotate(result.schematic);
            setNotice(
              `Back-annotation applied: ${result.report.changed.length} changes, ${result.report.warnings.length} warnings`,
            );
          }}
        >
          Back-annotate
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            fireAndForget(
              'copy KiCad change report',
              Promise.resolve(navigator.clipboard?.writeText(syncReportText(report, 'forward'))),
            );
            setNotice('Change report copied');
          }}
        >
          Copy report
        </Button>
        {selectedSymbol && (
          <Button
            size="sm"
            variant="ghost"
            disabled={!probeTarget}
            onClick={() => probeTarget && props.onCrossProbeBoard(probeTarget.uuid)}
          >
            Highlight {selectedSymbol.reference} on board
          </Button>
        )}
      </div>
      {selectedSymbol && !probeTarget && (
        <p className="text-muted-foreground">
          {selectedSymbol.reference} has no footprint on the board yet.
        </p>
      )}
      {notice && (
        <p className="text-muted-foreground" role="status">
          {notice}
        </p>
      )}
    </div>
  );
}
