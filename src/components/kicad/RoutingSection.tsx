import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Board } from '@/lib/kicad/board';
import { netName } from '@/lib/kicad/board';
import type { BoardDesignSetup } from '@/lib/kicad/board-setup';
import {
  type CornerMode,
  cleanupBoard,
  cleanupReport,
  diffPairSkewReport,
  fanoutFootprint,
  healTracks,
  netLengthReadout,
  nextViaType,
  type RouterMode,
  tuneNetLength,
  unroute,
  type ViaType,
  widthChoices,
} from '@/lib/kicad/routing';

/**
 * Routing sidebar section (slice 23): corner/router modes and via type
 * drive the canvas route/via tools; width choices, length/delay readout,
 * diff-pair skew, tuning, heal/cleanup/unroute and fanout act on the
 * board through the same engine `kicad.routing.*` exposes to agents.
 */
export function RoutingSection({
  board,
  setup,
  highlightNet,
  selectedFootprintUuid,
  cornerMode,
  onCornerMode,
  routerMode,
  onRouterMode,
  viaType,
  onViaType,
  routeWidth,
  onRouteWidth,
  onChange,
}: {
  board: Board;
  setup: BoardDesignSetup;
  highlightNet: number | null;
  selectedFootprintUuid: string | null;
  cornerMode: CornerMode;
  onCornerMode: (mode: CornerMode) => void;
  routerMode: RouterMode;
  onRouterMode: (mode: RouterMode) => void;
  viaType: ViaType;
  onViaType: (type: ViaType) => void;
  routeWidth: number;
  onRouteWidth: (width: number) => void;
  onChange: (board: Board) => void;
}) {
  const [targetLength, setTargetLength] = useState(50);
  const [message, setMessage] = useState('');
  const net = highlightNet !== null ? netName(board, highlightNet) : '';
  const readout = highlightNet !== null ? netLengthReadout(board, highlightNet) : null;
  const skew = diffPairSkewReport(board);
  const cleanup = cleanupReport(board);
  const choices = widthChoices(setup, net);

  const select = (
    label: string,
    value: string,
    options: Array<[string, string]>,
    set: (value: string) => void,
  ) => (
    <label className="flex items-center justify-between gap-2 text-xs">
      <span>{label}</span>
      <select
        aria-label={label}
        className="h-7 rounded-md border bg-transparent px-1 text-xs"
        value={value}
        onChange={(event) => set(event.target.value)}
      >
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>
            {optionLabel}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <section aria-label="Routing" className="flex flex-col gap-2 border-t pt-2">
      <h3 className="text-xs font-medium">Routing</h3>
      {select(
        'Corner mode',
        cornerMode,
        [
          ['45', '45°'],
          ['90', '90°'],
          ['free', 'Free angle'],
        ],
        (value) => onCornerMode(value as CornerMode),
      )}
      {select(
        'Router mode',
        routerMode,
        [
          ['highlight', 'Highlight collisions'],
          ['shove', 'Push and shove'],
          ['walk-around', 'Walk around'],
        ],
        (value) => onRouterMode(value as RouterMode),
      )}
      <div className="flex items-center justify-between gap-2 text-xs">
        <span>Via type (V cycles)</span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => onViaType(nextViaType(viaType))}
        >
          {viaType}
        </Button>
      </div>
      {select(
        'Track width',
        String(routeWidth),
        choices.map((choice) => [String(choice.widthMm), `${choice.label} · ${choice.widthMm} mm`]),
        (value) => onRouteWidth(Number(value)),
      )}
      {readout && (
        <p className="text-xs text-muted-foreground">
          {readout.net || 'Net'}: {readout.lengthMm.toFixed(2)} mm · {readout.delayPs.toFixed(1)} ps
          · {readout.viaCount} vias
        </p>
      )}
      {skew.map((pair) => (
        <p key={pair.base} className="text-xs text-muted-foreground">
          {pair.positive}/{pair.negative} skew {pair.skewMm.toFixed(2)} mm ({pair.skewPs.toFixed(1)}{' '}
          ps)
        </p>
      ))}
      <label
        htmlFor="kicad-tune-target"
        className="flex items-center justify-between gap-2 text-xs"
      >
        <span>Tune target (mm)</span>
        <Input
          id="kicad-tune-target"
          type="number"
          className="h-7 w-20"
          value={targetLength}
          onChange={(event) => setTargetLength(Number(event.target.value))}
        />
      </label>
      <div className="flex flex-wrap gap-1">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={highlightNet === null}
          onClick={() => {
            const track = board.tracks
              .filter((entry) => entry.netId === highlightNet)
              .sort(
                (a, b) =>
                  Math.hypot(b.end[0] - b.start[0], b.end[1] - b.start[1]) -
                  Math.hypot(a.end[0] - a.start[0], a.end[1] - a.start[1]),
              )[0];
            if (!track) {
              setMessage('Route the net first, then tune its longest segment');
              return;
            }
            const result = tuneNetLength(board, track.uuid, {
              targetLengthMm: targetLength,
              amplitudeMm: 1,
              spacingMm: 0.5,
              style: 'serpentine',
            });
            onChange(result.board);
            setMessage(
              `Tuned to ${result.achievedMm.toFixed(2)} mm (+${result.addedMm.toFixed(2)})`,
            );
          }}
        >
          Tune length
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!selectedFootprintUuid}
          onClick={() => {
            if (!selectedFootprintUuid) return;
            const result = fanoutFootprint(board, selectedFootprintUuid);
            onChange(result.board);
            setMessage(`Fanout: ${result.tracks.length} stubs, ${result.vias.length} vias`);
          }}
        >
          Fanout selected
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            const result = healTracks(board);
            onChange(result.board);
            setMessage(`Healed: ${result.removed} removed, ${result.merged} merged`);
          }}
        >
          Heal tracks
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            const result = cleanupBoard(board);
            onChange(result.board);
            setMessage(
              `Cleanup: ${result.report.danglingTracks} dangling, ${result.report.redundantVias} redundant vias`,
            );
          }}
        >
          Cleanup ({cleanup.danglingTracks + cleanup.redundantVias + cleanup.duplicateTracks})
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={highlightNet === null}
          onClick={() => {
            if (highlightNet === null) return;
            const result = unroute(board, { kind: 'net', netId: highlightNet }, setup);
            onChange(result.board);
            setMessage(`Unrouted ${result.tracksRemoved} tracks, ${result.viasRemoved} vias`);
          }}
        >
          Unroute net
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            const result = unroute(board, { kind: 'global' }, setup);
            onChange(result.board);
            setMessage(`Unrouted all ${result.tracksRemoved} tracks`);
          }}
        >
          Unroute all
        </Button>
      </div>
      {message && <p className="text-xs text-muted-foreground">{message}</p>}
    </section>
  );
}
