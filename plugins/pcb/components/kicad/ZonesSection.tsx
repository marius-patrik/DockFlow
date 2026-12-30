import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useMutation } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { NumericInput } from '@/components/NumericInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Board, Zone } from '@/lib/kicad/board';
import { netName } from '@/lib/kicad/board';
import { type BoardDesignSetup, copperLayerNames } from '@/lib/kicad/board-setup';
import { readZoneRefillPolicy } from '@/lib/kicad/read-zone-refill-policy';
import { KICAD_REFILL_POLICY_MIRROR_KEY } from '@/lib/kicad/zone-refill-policy-settings';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import type { Board, Zone } from '../../functions/board';
import { netName } from '../../functions/board';
import { type BoardDesignSetup, copperLayerNames } from '../../functions/board-setup';
import {
  copyZoneSettings,
  keepoutViolations,
  normalizeZoneSettings,
  reorderZonePriorities,
  zoneLayers,
  zoneManager,
} from '@/lib/kicad/zones';
import { KICAD_ZONE_REFILL_POLICY_KEY } from '@/lib/profile-sync/synced-setting-keys';
import { writeSyncedSetting } from '@/lib/profile-sync/write-synced-setting';
import { useTRPC } from '@/lib/trpc';
} from '../../functions/zones';
import { getPcbHost } from '../pcb-host/get-pcb-host';

/**
 * Zones sidebar section (slice 24): zone manager (priority order), fill
 * settings (solid/hatched, pad connection + thermal relief, clearance,
 * min thickness, smoothing, island removal), keepout rule areas, refill
 * all/selected through the server fill engine (`kicad.zones.refill`),
 * copy-settings, refill-on-save/export policy and keepout violations.
 */
export function ZonesSection({
  board,
  setup,
  onChange,
}: {
  board: Board;
  setup: BoardDesignSetup;
  onChange: (board: Board) => void;
}) {
  const trpc = getPcbHost().usePcbApi();
  const refill = useMutation(trpc.kicad.zones.refill.mutationOptions());
  const [selectedUuid, setSelectedUuid] = useState<string | null>(null);
  const uid = useId();
  const [message, setMessage] = useState('');
  const [policy, setPolicy] = useState(readZoneRefillPolicy);
  const updatePolicy = (next: typeof policy) => {
    setPolicy(next);
    writeSyncedSetting(KICAD_ZONE_REFILL_POLICY_KEY, KICAD_REFILL_POLICY_MIRROR_KEY, next);
  };
  const manager = zoneManager(board);
  const zone = board.zones.find((candidate) => candidate.uuid === selectedUuid) ?? board.zones[0];
  const settings = zone ? normalizeZoneSettings(zone) : null;
  const violations = keepoutViolations(board);
  const copper = copperLayerNames(setup.copperLayers);

  const patchZone = (patch: Partial<Zone>) => {
    if (!zone) return;
    onChange({
      ...board,
      zones: board.zones.map((candidate) =>
        candidate.uuid === zone.uuid
          ? { ...candidate, ...patch, filledPolygons: undefined }
          : candidate,
      ),
    });
  };

  const runRefill = async (uuids?: string[]) => {
    try {
      const result = await refill.mutateAsync({
        board: board as never,
        ...(uuids ? { uuids } : {}),
      });
      onChange({ ...board, zones: result.board.zones as Zone[] });
      const filled = result.reports.reduce((sum, report) => sum + report.filledAreaMm2, 0);
      const islands = result.reports.reduce((sum, report) => sum + report.islandsRemoved, 0);
      setMessage(
        `Refilled ${result.reports.length} zone layer(s): ${filled.toFixed(1)} mm² copper, ${islands} island(s) removed`,
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Refill failed');
    }
  };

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

  const number = (label: string, value: number, set: (value: number) => void, step = 0.05) => (
    <div className="flex items-center justify-between gap-2 text-xs">
      <span>{label}</span>
      <NumericInput
        id={`${uid}-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
        aria-label={label}
        step={step}
        className="h-7 w-24 text-xs"
        value={value}
        onChange={set}
      />
    </div>
  );

  const toggle = (label: string, value: boolean, set: (value: boolean) => void) => (
    <label className="flex items-center justify-between gap-2 text-xs">
      <span>{label}</span>
      <input
        aria-label={label}
        type="checkbox"
        checked={value}
        onChange={(event) => set(event.target.checked)}
      />
    </label>
  );

  return (
    <div className="flex flex-col gap-2 border-t pt-2">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold">Zones & keepouts</h3>
        <div className="flex gap-1">
          <Button
            size="sm"
            variant="outline"
            disabled={refill.isPending}
            onClick={() => runRefill()}
          >
            Refill all (B)
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!zone || refill.isPending}
            onClick={() => zone && runRefill([zone.uuid])}
          >
            Refill selected
          </Button>
        </div>
      </div>
      {manager.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No zones yet — pick the Zone tool and click a polygon, then refill.
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {manager.map((entry, index) => (
            <li key={entry.uuid} className="flex items-center gap-1 text-xs">
              <Button
                variant="plain"
                size="none"
                type="button"
                className={`min-w-0 flex-1 truncate text-start ${zone?.uuid === entry.uuid ? 'font-semibold' : ''}`}
                onClick={() => setSelectedUuid(entry.uuid)}
              >
                {entry.name || entry.net || 'Zone'} · {entry.layers.join('+')} · P{entry.priority}
                {entry.filled ? ` · ${entry.filledAreaMm2.toFixed(0)} mm²` : ' · unfilled'}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Raise priority of ${entry.name || entry.net}`}
                disabled={index === 0}
                onClick={() => {
                  const order = manager.map((item) => item.uuid);
                  [order[index - 1], order[index]] = [
                    order[index] as string,
                    order[index - 1] as string,
                  ];
                  onChange(reorderZonePriorities(board, order));
                }}
              >
                ↑
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Lower priority of ${entry.name || entry.net}`}
                disabled={index === manager.length - 1}
                onClick={() => {
                  const order = manager.map((item) => item.uuid);
                  [order[index + 1], order[index]] = [
                    order[index] as string,
                    order[index + 1] as string,
                  ];
                  onChange(reorderZonePriorities(board, order));
                }}
              >
                ↓
              </Button>
            </li>
          ))}
        </ul>
      )}
      {zone && settings ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span>Name</span>
            <Input
              aria-label="Zone name"
              className="h-7 w-32 text-xs"
              value={zone.name ?? ''}
              placeholder={netName(board, zone.netId)}
              onChange={(event) => patchZone({ name: event.target.value })}
            />
          </div>
          {select(
            'Net',
            String(zone.netId),
            board.nets.map((net) => [String(net.id), net.name || '(none)']),
            (value) => patchZone({ netId: Number(value) }),
          )}
          <div className="flex flex-wrap gap-1 text-xs">
            <span className="w-full">Layers</span>
            {copper.map((layer) => (
              <label key={layer} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  aria-label={`Zone on ${layer}`}
                  checked={zoneLayers(zone).includes(layer)}
                  onChange={(event) => {
                    const layers = event.target.checked
                      ? [...zoneLayers(zone), layer]
                      : zoneLayers(zone).filter((candidate) => candidate !== layer);
                    const firstLayer = layers[0];
                    if (firstLayer) patchZone({ layers, layer: firstLayer });
                  }}
                />
                {layer}
              </label>
            ))}
          </div>
          {number(
            'Priority',
            settings.priority,
            (value) => patchZone({ priority: Math.round(value) }),
            1,
          )}
          {number('Clearance mm', settings.clearance, (value) => patchZone({ clearance: value }))}
          {number('Min thickness mm', settings.minThickness, (value) =>
            patchZone({ minThickness: value }),
          )}
          {select(
            'Fill',
            settings.fillMode,
            [
              ['solid', 'Solid'],
              ['hatched', 'Hatched'],
            ],
            (value) => patchZone({ fillMode: value as Zone['fillMode'] }),
          )}
          {settings.fillMode === 'hatched' ? (
            <>
              {number('Hatch thickness', settings.hatchThickness, (value) =>
                patchZone({ hatchThickness: value }),
              )}
              {number('Hatch gap', settings.hatchGap, (value) => patchZone({ hatchGap: value }))}
              {number('Hatch angle °', settings.hatchOrientation, (value) =>
                patchZone({ hatchOrientation: value }),
              )}
            </>
          ) : null}
          {select(
            'Pad connection',
            settings.padConnection,
            [
              ['thermal', 'Thermal relief'],
              ['solid', 'Solid'],
              ['none', 'None'],
              ['thru-hole-thermal', 'THT thermal only'],
            ],
            (value) => patchZone({ padConnection: value as Zone['padConnection'] }),
          )}
          {number('Thermal gap', settings.thermalGap, (value) => patchZone({ thermalGap: value }))}
          {number('Spoke width', settings.thermalBridgeWidth, (value) =>
            patchZone({ thermalBridgeWidth: value }),
          )}
          {number('Spokes', settings.thermalSpokes, (value) =>
            patchZone({ thermalSpokes: Math.round(value) }),
          )}
          {select(
            'Corner smoothing',
            settings.smoothing,
            [
              ['none', 'None'],
              ['chamfer', 'Chamfer'],
              ['fillet', 'Fillet'],
            ],
            (value) => patchZone({ smoothing: value as Zone['smoothing'] }),
          )}
          {number('Smoothing radius', settings.smoothingRadius, (value) =>
            patchZone({ smoothingRadius: value }),
          )}
          {select(
            'Island removal',
            settings.islandRemoval,
            [
              ['always', 'Always'],
              ['never', 'Never'],
              ['below-area', 'Below area'],
            ],
            (value) => patchZone({ islandRemoval: value as Zone['islandRemoval'] }),
          )}
          {settings.islandRemoval === 'below-area'
            ? number('Island area min mm²', settings.islandAreaMin, (value) =>
                patchZone({ islandAreaMin: value }),
              )
            : null}
          {toggle('Fill enabled', settings.fillEnabled, (value) =>
            patchZone({ fillEnabled: value }),
          )}
          <p className="text-xs font-medium">Keepout (not allowed)</p>
          {(
            [
              ['tracks', 'Tracks'],
              ['vias', 'Vias'],
              ['pads', 'Pads'],
              ['copperPour', 'Copper pour'],
              ['footprints', 'Footprints'],
            ] as const
          ).map(([key, label]) =>
            toggle(label, settings.keepout[key], (value) =>
              patchZone({ keepout: { ...settings.keepout, [key]: value } }),
            ),
          )}
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onChange({
                  ...board,
                  zones: board.zones.map((candidate) =>
                    candidate.uuid === zone.uuid ? candidate : copyZoneSettings(zone, candidate),
                  ),
                })
              }
            >
              Copy settings to all zones
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onChange({
                  ...board,
                  graphics: [
                    ...board.graphics,
                    {
                      uuid: crypto.randomUUID(),
                      kind: 'polygon' as const,
                      layer: zoneLayers(zone)[0] as string,
                      start: zone.polygon[0] ?? [0, 0],
                      end: zone.polygon[1] ?? [0, 0],
                      width: 0,
                      polygon: zone.polygon,
                      filled: true,
                      netId: zone.netId,
                    },
                  ],
                })
              }
            >
              Copper shape from outline
            </Button>
          </div>
        </div>
      ) : null}
      {toggle('Refill on save', policy.refillOnSave, (value) =>
        updatePolicy({ ...policy, refillOnSave: value }),
      )}
      {toggle('Refill on export', policy.refillOnExport, (value) =>
        updatePolicy({ ...policy, refillOnExport: value }),
      )}
      {violations.length ? (
        <ul className="text-xs text-destructive">
          {violations.slice(0, 6).map((violation) => (
            <li key={`${violation.zoneUuid}-${violation.message}`}>{violation.message}</li>
          ))}
        </ul>
      ) : null}
      {message ? <p className="text-xs text-muted-foreground">{message}</p> : null}
    </div>
  );
}
