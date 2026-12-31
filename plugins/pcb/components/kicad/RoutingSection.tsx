import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Board } from '../../functions/board';
import { netName } from '../../functions/board';
import type { BoardDesignSetup } from '../../functions/board-setup';
import {
  type CornerMode,
  cleanupBoard,
  cleanupReport,
  diffPairSkewReport,
  editTracks,
  fanoutFootprint,
  healTracks,
  netLengthReadout,
  nextViaType,
  predefinedSizeChoices,
  type RouterMode,
  tuneDiffPairSkew,
  tuneNetLength,
  unroute,
  type ViaSize,
  type ViaType,
} from '../../functions/routing';

export interface DiffPairSize {
  width: number;
  gap: number;
}

/**
 * Routing sidebar section (slice 23, remainder slice 42): corner/router
 * modes, via type/size and predefined track/diff-pair sizes drive the
 * canvas route/via tools; snap/optimize/remove-redundant toggles drive
 * route commit; net colour override + isolated view drive canvas
 * rendering; length/delay readout, diff-pair skew + tuning, heal/
 * cleanup/unroute and fanout act through the same engine
 * `kicad.routing.*` exposes to agents.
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
  viaSize,
  onViaSize,
  diffPairSize,
  onDiffPairSize,
  snapToPads,
  onSnapToPads,
  optimize,
  onOptimize,
  removeRedundant,
  onRemoveRedundant,
  netColour,
  onNetColour,
  isolatedNet,
  onIsolatedNet,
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
  viaSize: ViaSize;
  onViaSize: (size: ViaSize) => void;
  diffPairSize: DiffPairSize;
  onDiffPairSize: (size: DiffPairSize) => void;
  snapToPads: boolean;
  onSnapToPads: (value: boolean) => void;
  optimize: boolean;
  onOptimize: (value: boolean) => void;
  removeRedundant: boolean;
  onRemoveRedundant: (value: boolean) => void;
  netColour: string | null;
  onNetColour: (colour: string | null) => void;
  isolatedNet: boolean;
  onIsolatedNet: (value: boolean) => void;
  onChange: (board: Board) => void;
}) {
  const { t } = useTranslation();
  const [targetLength, setTargetLength] = useState(50);
  const [message, setMessage] = useState('');
  const net = highlightNet !== null ? netName(board, highlightNet) : '';
  const readout = highlightNet !== null ? netLengthReadout(board, highlightNet) : null;
  const skew = diffPairSkewReport(board);
  const cleanup = cleanupReport(board);
  const sizes = predefinedSizeChoices(setup, net);

  const select = (
    label: string,
    value: string,
    options: Array<[string, string]>,
    set: (value: string) => void,
  ) => (
    <label className="flex items-center justify-between gap-2 text-xs">
      <span>{label}</span>
      <ChoiceSelect
        aria-label={label}
        className="h-7 rounded-md border bg-transparent px-1 text-xs"
        value={value}
        onValueChange={(event) => set(event)}
      >
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>
            {optionLabel}
          </option>
        ))}
      </ChoiceSelect>
    </label>
  );

  const toggle = (label: string, value: boolean, set: (value: boolean) => void) => (
    <label className="flex items-center justify-between gap-2 text-xs">
      <span>{label}</span>
      <Checkbox aria-label={label} checked={value} onCheckedChange={(event) => set(event)} />
    </label>
  );

  return (
    <section aria-label={t('kicadRouting.title')} className="flex flex-col gap-2 border-t pt-2">
      <h3 className="text-xs font-medium">{t('kicadRouting.title')}</h3>
      {select(
        t('kicadRouting.cornerMode'),
        cornerMode,
        [
          ['45', '45°'],
          ['90', '90°'],
          ['free', t('kicadRouting.freeAngle')],
        ],
        (value) => onCornerMode(value as CornerMode),
      )}
      {select(
        t('kicadRouting.routerMode'),
        routerMode,
        [
          ['highlight', t('kicadRouting.highlightCollisions')],
          ['shove', t('kicadRouting.pushAndShove')],
          ['walk-around', t('kicadRouting.walkAround')],
        ],
        (value) => onRouterMode(value as RouterMode),
      )}
      <div className="flex items-center justify-between gap-2 text-xs">
        <span>{t('kicadRouting.viaType')}</span>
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
        t('kicadRouting.trackWidth'),
        String(routeWidth),
        sizes.trackWidths.map((choice) => [
          String(choice.widthMm),
          `${choice.label} · ${choice.widthMm} mm`,
        ]),
        (value) => onRouteWidth(Number(value)),
      )}
      {select(
        t('kicadRouting.viaSize'),
        `${viaSize.diameter}/${viaSize.drill}`,
        sizes.viaSizes.map((choice) => [
          `${choice.diameter}/${choice.drill}`,
          `${choice.label} · ${choice.diameter}/${choice.drill} mm`,
        ]),
        (value) => {
          const [diameter, drill] = value.split('/').map(Number);
          if (diameter && drill) onViaSize({ diameter, drill });
        },
      )}
      {select(
        t('kicadRouting.diffPairSize'),
        `${diffPairSize.width}/${diffPairSize.gap}`,
        sizes.diffPairs.map((choice) => [
          `${choice.width}/${choice.gap}`,
          `${choice.label} · ${choice.width}/${choice.gap} mm`,
        ]),
        (value) => {
          const [width, gap] = value.split('/').map(Number);
          if (width && gap) {
            onDiffPairSize({ width, gap });
            onRouteWidth(width);
          }
        },
      )}
      {toggle(t('kicadRouting.snapToPads'), snapToPads, onSnapToPads)}
      {toggle(t('kicadRouting.optimize'), optimize, onOptimize)}
      {toggle(t('kicadRouting.removeRedundant'), removeRedundant, onRemoveRedundant)}
      <div className="flex items-center justify-between gap-2 text-xs">
        <span>{t('kicadRouting.netColour')}</span>
        <span className="flex items-center gap-1">
          <ColorPicker
            compact
            label={t('kicadRouting.netColour')}
            disabled={highlightNet === null}
            value={netColour ?? '#d8b13a'}
            onChange={(value) => onNetColour(value)}
          />
          {netColour && (
            <Button type="button" size="sm" variant="outline" onClick={() => onNetColour(null)}>
              {t('kicadRouting.clearNetColour')}
            </Button>
          )}
        </span>
      </div>
      {toggle(t('kicadRouting.isolatedNet'), isolatedNet, onIsolatedNet)}
      {readout && (
        <p className="text-xs text-muted-foreground">
          {t('kicadRouting.readout', {
            net: readout.net || 'Net',
            length: readout.lengthMm.toFixed(2),
            delay: readout.delayPs.toFixed(1),
            vias: readout.viaCount,
          })}
        </p>
      )}
      {skew.map((pair) => (
        <div key={pair.base} className="flex items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            {t('kicadRouting.skew', {
              positive: pair.positive,
              negative: pair.negative,
              skew: pair.skewMm.toFixed(2),
              ps: pair.skewPs.toFixed(1),
            })}
          </p>
          <span className="flex gap-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                const pairNetIds = board.nets
                  .filter((entry) => entry.name === pair.positive || entry.name === pair.negative)
                  .map((entry) => entry.id);
                const uuids = board.tracks
                  .filter((track) => pairNetIds.includes(track.netId))
                  .map((track) => track.uuid);
                if (uuids.length > 0)
                  onChange(editTracks(board, uuids, { widthMm: diffPairSize.width }));
              }}
            >
              {diffPairSize.width} mm
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                const result = tuneDiffPairSkew(board, pair.base);
                if (result.ok) onChange(result.board);
                setMessage(
                  result.ok
                    ? t('kicadRouting.skewTuned', {
                        net: result.tunedNet ?? pair.base,
                        before: result.skewBeforeMm.toFixed(2),
                        after: result.skewAfterMm.toFixed(2),
                      })
                    : (result.reason ?? ''),
                );
              }}
            >
              {t('kicadRouting.tuneSkew')}
            </Button>
          </span>
        </div>
      ))}
      <label
        htmlFor="kicad-tune-target"
        className="flex items-center justify-between gap-2 text-xs"
      >
        <span>{t('kicadRouting.tuneTarget')}</span>
        <NumericInput
          id="kicad-tune-target"
          className="h-7 w-20"
          min={0}
          step={0.01}
          value={targetLength}
          onChange={setTargetLength}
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
              setMessage(t('kicadRouting.routeFirst'));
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
              t('kicadRouting.tuned', {
                achieved: result.achievedMm.toFixed(2),
                added: result.addedMm.toFixed(2),
              }),
            );
          }}
        >
          {t('kicadRouting.tuneLength')}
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
            setMessage(
              t('kicadRouting.fanoutDone', {
                stubs: result.tracks.length,
                vias: result.vias.length,
              }),
            );
          }}
        >
          {t('kicadRouting.fanout')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            const result = healTracks(board);
            onChange(result.board);
            setMessage(
              t('kicadRouting.healed', { removed: result.removed, merged: result.merged }),
            );
          }}
        >
          {t('kicadRouting.heal')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            const result = cleanupBoard(board);
            onChange(result.board);
            setMessage(
              t('kicadRouting.cleanupDone', {
                dangling: result.report.danglingTracks,
                vias: result.report.redundantVias,
              }),
            );
          }}
        >
          {t('kicadRouting.cleanup', {
            count: cleanup.danglingTracks + cleanup.redundantVias + cleanup.duplicateTracks,
          })}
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
            setMessage(
              t('kicadRouting.unrouted', {
                tracks: result.tracksRemoved,
                vias: result.viasRemoved,
              }),
            );
          }}
        >
          {t('kicadRouting.unrouteNet')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            const result = unroute(board, { kind: 'global' }, setup);
            onChange(result.board);
            setMessage(t('kicadRouting.unroutedAll', { tracks: result.tracksRemoved }));
          }}
        >
          {t('kicadRouting.unrouteAll')}
        </Button>
      </div>
      {message && <p className="text-xs text-muted-foreground">{message}</p>}
    </section>
  );
}
