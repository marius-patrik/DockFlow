import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Board } from '@/lib/kicad/board';
import { boardCatalogueBounds } from '@/lib/kicad/board-catalogue-bounds';
import { boardItems } from '@/lib/kicad/board-items';
import {
  BOARD_ITEM_KINDS,
  type BoardItemKind,
  type BoardVisibility,
  type FindHit,
} from '@/lib/kicad/board-navigation';
import { findOnBoard } from '@/lib/kicad/find-on-board';
import { inspectClearance } from '@/lib/kicad/inspect-clearance';
import { inspectLengths } from '@/lib/kicad/inspect-lengths';
import { inspectNet } from '@/lib/kicad/inspect-net';
import { itemCounts } from '@/lib/kicad/item-counts';
import { measure } from '@/lib/kicad/measure';
import { normalizeBoardVisibility } from '@/lib/kicad/normalize-board-visibility';
import { normalizeSelectionFilter } from '@/lib/kicad/normalize-selection-filter';
import { zoomFit } from '@/lib/kicad/zoom-fit';

/**
 * Navigate & inspect section (slice 40): find footprint/net/text with
 * jump, selection-filter kind toggles with counts, measure between the
 * selection and the last find hit, net/length/clearance inspectors,
 * zoom-to-fit and visibility toggles.
 */
export function BoardNavigationSection({
  board,
  selectedUuid,
  highlightNet,
  onSelect,
  onHighlightNet,
  onJump,
  visibility: visibilityProp,
  onVisibility,
  kinds: kindsProp,
  onKinds,
}: {
  board: Board;
  selectedUuid: string | null;
  highlightNet: number | null;
  onSelect: (uuid: string | null) => void;
  onHighlightNet: (netId: number | null) => void;
  onJump: (view: { x: number; y: number; scale: number }) => void;
  visibility?: BoardVisibility;
  onVisibility?: (visibility: BoardVisibility) => void;
  kinds?: BoardItemKind[];
  onKinds?: (kinds: BoardItemKind[]) => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [lastHit, setLastHit] = useState<FindHit | null>(null);
  const [kindsState, setKindsState] = useState<BoardItemKind[]>([]);
  const kinds = kindsProp ?? kindsState;
  const setKinds = (next: BoardItemKind[] | ((cur: BoardItemKind[]) => BoardItemKind[])) => {
    const value = typeof next === 'function' ? next(kinds) : next;
    setKindsState(value);
    onKinds?.(value);
  };
  const [snap, setSnap] = useState(true);
  const [visibilityState, setVisibilityState] = useState(() => normalizeBoardVisibility(null));
  const visibility = visibilityProp ?? visibilityState;
  const setVisibility = (next: BoardVisibility | ((cur: BoardVisibility) => BoardVisibility)) => {
    const value = typeof next === 'function' ? next(visibility) : next;
    setVisibilityState(value);
    onVisibility?.(value);
  };

  const items = useMemo(() => boardItems(board), [board]);
  const counts = useMemo(() => itemCounts(items), [items]);
  const hits = useMemo(() => findOnBoard(board, query), [board, query]);
  const filter = normalizeSelectionFilter({ kinds });
  const filteredCount = items.filter(
    (item) => filter.kinds.length === 0 || filter.kinds.includes(item.kind),
  ).length;
  const selectedItem = items.find((item) => item.uuid === selectedUuid) ?? null;
  const netId = highlightNet ?? selectedItem?.netId ?? null;
  const net = netId !== null ? inspectNet(board, netId) : null;
  const lengths = useMemo(() => inspectLengths(board), [board]);
  const clearance = selectedUuid ? inspectClearance(board, selectedUuid) : null;
  const measurement =
    selectedItem && lastHit
      ? measure(board, selectedItem.centre, lastHit.centre, { gridMm: 0.5, snap })
      : null;

  const jumpTo = (hit: FindHit) => {
    setLastHit(hit);
    if (hit.kind === 'footprint' && hit.uuid) onSelect(hit.uuid);
    if (hit.netId !== undefined) onHighlightNet(hit.netId);
    onJump(zoomFit(hit.bounds, { width: 800, height: 600 }, 120));
  };

  const fit = (bounds: ReturnType<typeof boardCatalogueBounds>) => {
    if (bounds) onJump(zoomFit(bounds, { width: 800, height: 600 }));
  };

  return (
    <section className="space-y-2 border-t pt-2">
      <h3 className="text-xs font-medium">{t('kicadNavigation.title')}</h3>
      <Input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t('kicadNavigation.findPlaceholder')}
        aria-label={t('kicadNavigation.findPlaceholder')}
        className="h-7 text-xs"
      />
      {query.trim() && (
        <ul className="max-h-40 space-y-0.5 overflow-y-auto text-xs">
          {hits.length === 0 && (
            <li className="text-muted-foreground">{t('kicadNavigation.noHits')}</li>
          )}
          {hits.map((hit) => (
            <li key={`${hit.kind}-${hit.uuid ?? hit.netId}-${hit.label}`}>
              <Button
                variant="row"
                size="sm"
                type="button"
                className="w-full truncate text-start hover:underline"
                onClick={() => jumpTo(hit)}
              >
                {hit.label}{' '}
                <span className="text-muted-foreground">
                  {t(`kicadNavigation.kind.${hit.kind}`)} · {hit.detail}
                </span>
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-1">
        {BOARD_ITEM_KINDS.map((kind) => (
          <Button
            key={kind}
            size="sm"
            variant={kinds.includes(kind) ? 'default' : 'outline'}
            className="h-6 px-1.5 text-caption"
            onClick={() =>
              setKinds((cur) =>
                cur.includes(kind) ? cur.filter((k) => k !== kind) : [...cur, kind],
              )
            }
          >
            {t(`kicadNavigation.kind.${kind}`)} {counts[kind]}
          </Button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {t('kicadNavigation.filtered', { count: filteredCount, total: items.length })}
      </p>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          className="h-6 px-1.5 text-caption"
          onClick={() => fit(boardCatalogueBounds(board))}
        >
          {t('kicadNavigation.fitBoard')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-6 px-1.5 text-caption"
          disabled={!selectedItem}
          onClick={() => selectedItem && fit(selectedItem.bounds)}
        >
          {t('kicadNavigation.fitSelection')}
        </Button>
        <Button
          size="sm"
          variant={snap ? 'default' : 'outline'}
          className="h-6 px-1.5 text-caption"
          onClick={() => setSnap((cur) => !cur)}
        >
          {t('kicadNavigation.snap')}
        </Button>
      </div>
      <div className="flex flex-wrap gap-1">
        {(['ratsnest', 'zoneFill', 'footprintText'] as const).map((key) => (
          <Button
            key={key}
            size="sm"
            variant={visibility[key] ? 'default' : 'outline'}
            className="h-6 px-1.5 text-caption"
            onClick={() => setVisibility((cur) => ({ ...cur, [key]: !cur[key] }))}
          >
            {t(`kicadNavigation.visibility.${key}`)}
          </Button>
        ))}
      </div>
      {measurement && selectedItem && lastHit && (
        <p className="text-xs">
          {t('kicadNavigation.measure', {
            from: selectedItem.label,
            to: lastHit.label,
            distance: measurement.distance.toFixed(2),
            dx: measurement.dx.toFixed(2),
            dy: measurement.dy.toFixed(2),
            angle: measurement.angleDeg.toFixed(1),
          })}
        </p>
      )}
      {net && (
        <p className="text-xs">
          {t('kicadNavigation.net', {
            name: net.name || `#${net.netId}`,
            pads: net.pads.length,
            length: net.trackLengthMm.toFixed(2),
            vias: net.viaCount,
            zones: net.zoneCount,
          })}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        {t('kicadNavigation.totalLength', { length: lengths.totalMm.toFixed(2) })}
        {lengths.nets[0] &&
          ` · ${t('kicadNavigation.longestNet', {
            name: lengths.nets[0].name,
            length: lengths.nets[0].totalMm.toFixed(2),
          })}`}
      </p>
      {clearance?.nearest && selectedItem && (
        <p className="text-xs">
          {t('kicadNavigation.clearance', {
            label: selectedItem.label,
            nearest: clearance.nearest.label,
            gap: clearance.nearest.gapMm.toFixed(3),
          })}
        </p>
      )}
    </section>
  );
}
