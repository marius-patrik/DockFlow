import { useId, useState } from 'react';
import { NumericInput } from '@/components/NumericInput';
import { Button } from '@/components/ui/button';
import type { Board } from '@/lib/kicad/board';
import {
  type AlignMode,
  alignFootprints,
  arrangeCircle,
  arrangeGrid,
  arrayFootprint,
  distributeFootprints,
  duplicateFootprint,
  type PlacementResult,
  setFootprintPosition,
  setFootprintsLocked,
} from '@/lib/kicad/placement';

/**
 * Placement sidebar section (slice 10): exact position (X/Y/any angle/
 * side/lock), duplicate + arrays, align/distribute and grid/circle
 * arrange over the multi-selection (Shift-click). Same engine the
 * `kicad.placement.*` procedures expose to agents, echoed locally.
 */
export function PlacementSection({
  board,
  selectedUuids,
  onChange,
  onSelect,
}: {
  board: Board;
  selectedUuids: string[];
  onChange: (board: Board) => void;
  onSelect: (uuids: string[]) => void;
}) {
  const uid = useId();
  const [columns, setColumns] = useState(4);
  const [pitch, setPitch] = useState(10);
  const [radius, setRadius] = useState(25);
  const [arrayCount, setArrayCount] = useState(4);
  const [message, setMessage] = useState('');
  const primary = board.footprints.find((fp) => fp.uuid === selectedUuids[0]);

  const run = (fn: () => PlacementResult) => {
    try {
      const result = fn();
      onChange(result.board);
      if (result.created.length > 0) onSelect(result.created);
      setMessage(
        result.skippedLocked.length > 0
          ? `${result.skippedLocked.length} locked footprint(s) skipped`
          : '',
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'placement failed');
    }
  };
  const numberField = (label: string, value: number, set: (value: number) => void) => (
    <label
      htmlFor={`placement-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
      className="flex items-center justify-between gap-2 text-xs"
    >
      <span>{label}</span>
      <Input
        id={`placement-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
        type="number"
        className="h-7 w-20"
        value={value}
        onChange={(event) => set(Number(event.target.value))}
      />
    </label>
  );
  const numberField = (label: string, value: number, set: (value: number) => void) => {
    const id = `${uid}-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    return (
      <label htmlFor={id} className="flex items-center justify-between gap-2 text-xs">
        <span>{label}</span>
        <NumericInput id={id} className="h-7 w-20" step={0.01} value={value} onChange={set} />
      </label>
    );
  };
  const alignButton = (mode: AlignMode, label: string) => (
    <Button
      key={mode}
      type="button"
      size="sm"
      variant="ghost"
      disabled={selectedUuids.length < 2}
      onClick={() => run(() => alignFootprints(board, selectedUuids, mode))}
    >
      {label}
    </Button>
  );

  return (
    <div className="border-t pt-2">
      <p className="text-xs font-medium text-muted-foreground">
        Placement ({selectedUuids.length} selected — Shift-click for more)
      </p>
      {primary && (
        <div className="mt-1 flex flex-col gap-1">
          <p className="text-xs">
            {primary.reference} = {primary.value} · {primary.libId} · {primary.layer}
            {primary.locked ? ' · locked' : ''}
          </p>
          {(['x', 'y', 'angle'] as const).map((key) => (
            <label
              key={key}
              htmlFor={`placement-${key}`}
              className="flex items-center justify-between gap-2 text-xs"
            >
              <span>{key === 'angle' ? 'Angle °' : `${key.toUpperCase()} mm`}</span>
              <Input
                id={`placement-${key}`}
                type="number"
                step="0.25"
              htmlFor={`${uid}-pos-${key}`}
              className="flex items-center justify-between gap-2 text-xs"
            >
              <span>{key === 'angle' ? 'Angle °' : `${key.toUpperCase()} mm`}</span>
              <NumericInput
                id={`${uid}-pos-${key}`}
                step={0.25}
                className="h-7 w-24"
                value={primary[key]}
                disabled={primary.locked}
                onBlur={(event) =>
                  run(() =>
                    setFootprintPosition(board, primary.uuid, {
                      [key]: Number(event.target.value),
                    }),
                  )
                onChange={(value) =>
                  run(() => setFootprintPosition(board, primary.uuid, { [key]: value }))
                }
              />
            </label>
          ))}
          <div className="flex flex-wrap gap-1">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={primary.locked}
              onClick={() =>
                run(() =>
                  setFootprintPosition(board, primary.uuid, {
                    layer: primary.layer === 'F.Cu' ? 'B.Cu' : 'F.Cu',
                  }),
                )
              }
            >
              Flip side
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => run(() => setFootprintsLocked(board, selectedUuids, !primary.locked))}
            >
              {primary.locked ? 'Unlock' : 'Lock'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => run(() => duplicateFootprint(board, primary.uuid))}
            >
              Duplicate (next ref)
            </Button>
          </div>
          <div className="flex flex-col gap-1">
            {numberField('Array count / cols', arrayCount, setArrayCount)}
            {numberField('Pitch mm', pitch, setPitch)}
            {numberField('Circle radius mm', radius, setRadius)}
            <div className="flex flex-wrap gap-1">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() =>
                  run(() =>
                    arrayFootprint(board, primary.uuid, {
                      kind: 'linear',
                      count: arrayCount,
                      pitchX: pitch,
                      pitchY: 0,
                    }),
                  )
                }
              >
                Linear array
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() =>
                  run(() =>
                    arrayFootprint(board, primary.uuid, {
                      kind: 'grid',
                      rows: Math.max(1, Math.round(arrayCount / 2)),
                      columns: 2,
                      pitchX: pitch,
                      pitchY: pitch,
                    }),
                  )
                }
              >
                Grid array
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() =>
                  run(() =>
                    arrayFootprint(board, primary.uuid, {
                      kind: 'circular',
                      count: arrayCount,
                      radius,
                      orient: 'radial',
                    }),
                  )
                }
              >
                Circular array
              </Button>
            </div>
          </div>
        </div>
      )}
      <div className="mt-1 flex flex-wrap gap-1">
        {alignButton('left', 'Align left')}
        {alignButton('center-x', 'Centre X')}
        {alignButton('right', 'Align right')}
        {alignButton('top', 'Align top')}
        {alignButton('center-y', 'Centre Y')}
        {alignButton('bottom', 'Align bottom')}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={selectedUuids.length < 3}
          onClick={() => run(() => distributeFootprints(board, selectedUuids, 'horizontal'))}
        >
          Distribute →
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={selectedUuids.length < 3}
          onClick={() => run(() => distributeFootprints(board, selectedUuids, 'vertical'))}
        >
          Distribute ↓
        </Button>
      </div>
      <div className="mt-1 flex flex-col gap-1">
        {numberField('Grid columns', columns, setColumns)}
        <div className="flex flex-wrap gap-1">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={selectedUuids.length < 2}
            onClick={() =>
              run(() =>
                arrangeGrid(board, selectedUuids, {
                  columns,
                  pitchX: pitch,
                  pitchY: pitch,
                  order: 'reference',
                }),
              )
            }
          >
            Arrange grid
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={selectedUuids.length < 2}
            onClick={() =>
              run(() => arrangeCircle(board, selectedUuids, { radius, orient: 'radial' }))
            }
          >
            Arrange circle
          </Button>
        </div>
      </div>
      {message && <p className="mt-1 text-xs text-destructive">{message}</p>}
    </div>
  );
}
