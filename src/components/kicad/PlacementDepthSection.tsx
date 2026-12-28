import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { type Board, FOOTPRINT_LIBRARY, type FootprintInstance } from '@/lib/kicad/board';
import { type BoardDesignSetup, resolveNetClass } from '@/lib/kicad/board-setup';
import {
  copyGroup,
  courtyardHalos,
  createGroup,
  deleteGroup,
  moveGroup,
  ratsnestView,
  rotateGroup,
  setFootprintProperties,
  setItemsLocked,
  swapFootprint,
  updateFootprintsFromLibrary,
} from '@/lib/kicad/placement-depth';

/**
 * Placement depth sidebar (slice 37): footprint properties/flags,
 * change/update footprint, edit-in-editor entry, item locks, groups,
 * footprint-local + net-class ratsnest readout, courtyard halos.
 * Same pure engine as `kicad.placement.*` (auto-MCP), echoed locally.
 */
export function PlacementDepthSection({
  board,
  setup,
  selectedUuids,
  showHalos,
  onShowHalos,
  onChange,
  onSelect,
  onEditFootprint,
}: {
  board: Board;
  setup: BoardDesignSetup;
  selectedUuids: string[];
  showHalos: boolean;
  onShowHalos: (show: boolean) => void;
  onChange: (board: Board) => void;
  onSelect: (uuids: string[]) => void;
  onEditFootprint?: ((footprint: FootprintInstance) => void) | undefined;
}) {
  const { t } = useTranslation();
  const uid = useId();
  const [message, setMessage] = useState('');
  const [fieldName, setFieldName] = useState('');
  const [fieldValue, setFieldValue] = useState('');
  const [libId, setLibId] = useState('');
  const [groupName, setGroupName] = useState('');
  const primary = board.footprints.find((fp) => fp.uuid === selectedUuids[0]);
  const groups = board.groups ?? [];
  const localNest = useMemo(
    () =>
      primary
        ? ratsnestView(board, {
            mode: 'footprint',
            footprintUuid: primary.uuid,
            netClassOf: (net) => resolveNetClass(setup, net),
          })
        : [],
    [board, primary, setup],
  );
  const halos = useMemo(
    () => courtyardHalos(board, setup.constraints.minClearance),
    [board, setup.constraints.minClearance],
  );

  const run = (fn: () => { board: Board; note?: string; select?: string[] }) => {
    try {
      const result = fn();
      onChange(result.board);
      if (result.select) onSelect(result.select);
      setMessage(result.note ?? '');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'placement failed');
    }
  };
  const templateFor = (id: string) => {
    const template = FOOTPRINT_LIBRARY[id];
    if (!template) throw new Error(t('kicadPlacement.unknownLibId', { libId: id }));
    return {
      libId: id,
      pads: template.pads.map((pad) => ({ ...pad, layers: [...pad.layers], netId: 0 })),
      courtyardWidth: template.courtyard[0],
      courtyardHeight: template.courtyard[1],
    };
  };
  const flagToggle = (
    label: string,
    key: 'dnp' | 'excludeFromBom' | 'excludeFromPos' | 'excludeFromSim' | 'boardOnly',
  ) =>
    primary ? (
      <label key={key} className="flex items-center gap-1 text-xs">
        <input
          type="checkbox"
          checked={Boolean(primary[key])}
          disabled={primary.locked}
          onChange={(event) =>
            run(() => setFootprintProperties(board, primary.uuid, { [key]: event.target.checked }))
          }
        />
        {label}
      </label>
    ) : null;

  return (
    <div className="border-t pt-2">
      <p className="text-xs font-medium text-muted-foreground">{t('kicadPlacement.title')}</p>
      {primary && (
        <div className="mt-1 flex flex-col gap-1">
          <label htmlFor={`${uid}-ref`} className="flex items-center justify-between gap-2 text-xs">
            <span>{t('kicadPlacement.reference')}</span>
            <Input
              id={`${uid}-ref`}
              className="h-7 w-28"
              defaultValue={primary.reference}
              key={primary.uuid + primary.reference}
              disabled={primary.locked}
              onBlur={(event) =>
                event.target.value !== primary.reference &&
                run(() =>
                  setFootprintProperties(board, primary.uuid, { reference: event.target.value }),
                )
              }
            />
          </label>
          <label
            htmlFor={`${uid}-value`}
            className="flex items-center justify-between gap-2 text-xs"
          >
            <span>{t('kicadPlacement.value')}</span>
            <Input
              id={`${uid}-value`}
              className="h-7 w-28"
              defaultValue={primary.value}
              key={primary.uuid + primary.value}
              disabled={primary.locked}
              onBlur={(event) =>
                event.target.value !== primary.value &&
                run(() =>
                  setFootprintProperties(board, primary.uuid, { value: event.target.value }),
                )
              }
            />
          </label>
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {flagToggle(t('kicadPlacement.dnp'), 'dnp')}
            {flagToggle(t('kicadPlacement.excludeBom'), 'excludeFromBom')}
            {flagToggle(t('kicadPlacement.excludePos'), 'excludeFromPos')}
            {flagToggle(t('kicadPlacement.excludeSim'), 'excludeFromSim')}
            {flagToggle(t('kicadPlacement.boardOnly'), 'boardOnly')}
          </div>
          {Object.entries(primary.fields ?? {}).map(([name, value]) => (
            <div key={name} className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate">
                {name} = {value}
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={primary.locked}
                onClick={() =>
                  run(() =>
                    setFootprintProperties(board, primary.uuid, { fields: { [name]: null } }),
                  )
                }
              >
                {t('kicadPlacement.removeField')}
              </Button>
            </div>
          ))}
          <div className="flex gap-1">
            <Input
              className="h-7 min-w-0 flex-1"
              placeholder={t('kicadPlacement.fieldName')}
              value={fieldName}
              onChange={(event) => setFieldName(event.target.value)}
            />
            <Input
              className="h-7 min-w-0 flex-1"
              placeholder={t('kicadPlacement.fieldValue')}
              value={fieldValue}
              onChange={(event) => setFieldValue(event.target.value)}
            />
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={primary.locked || !fieldName.trim()}
              onClick={() =>
                run(() => {
                  const result = setFootprintProperties(board, primary.uuid, {
                    fields: { [fieldName.trim()]: fieldValue },
                  });
                  setFieldName('');
                  setFieldValue('');
                  return result;
                })
              }
            >
              {t('kicadPlacement.addField')}
            </Button>
          </div>
          <div className="flex gap-1">
            <Input
              className="h-7 min-w-0 flex-1"
              placeholder={t('kicadPlacement.libId')}
              value={libId}
              onChange={(event) => setLibId(event.target.value)}
              list={`${uid}-libs`}
            />
            <datalist id={`${uid}-libs`}>
              {Object.keys(FOOTPRINT_LIBRARY).map((id) => (
                <option key={id} value={id} />
              ))}
            </datalist>
          </div>
          <div className="flex flex-wrap gap-1">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={primary.locked || !libId.trim()}
              onClick={() =>
                run(() => {
                  const result = swapFootprint(board, primary.uuid, templateFor(libId.trim()));
                  return {
                    board: result.board,
                    note: t('kicadPlacement.swapped', {
                      reference: result.report.reference,
                      libId: result.report.toLibId,
                      kept: result.report.padsKept,
                    }),
                  };
                })
              }
            >
              {t('kicadPlacement.changeFootprint')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() =>
                run(() => {
                  const templates = Object.keys(FOOTPRINT_LIBRARY).map(templateFor);
                  const result = updateFootprintsFromLibrary(board, templates, selectedUuids);
                  return {
                    board: result.board,
                    note: t('kicadPlacement.updated', { count: result.reports.length }),
                  };
                })
              }
            >
              {t('kicadPlacement.updateSelected')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() =>
                run(() => {
                  const templates = Object.keys(FOOTPRINT_LIBRARY).map(templateFor);
                  const result = updateFootprintsFromLibrary(board, templates);
                  return {
                    board: result.board,
                    note: t('kicadPlacement.updated', { count: result.reports.length }),
                  };
                })
              }
            >
              {t('kicadPlacement.updateAll')}
            </Button>
            {onEditFootprint && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => onEditFootprint(primary)}
              >
                {t('kicadPlacement.editInEditor')}
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {t('kicadPlacement.localRatsnest', {
              reference: primary.reference,
              count: localNest.filter((line) => line.visible).length,
            })}
            {localNest.slice(0, 4).map((line) => (
              <span key={`${line.fromRef}-${line.toRef}`} className="block">
                {line.fromRef} ↔ {line.toRef} · {line.net} · {line.netClass}
                {line.colour ? ` · ${line.colour}` : ''}
                {line.visible ? '' : ` · ${t('kicadPlacement.hidden')}`}
              </span>
            ))}
          </p>
        </div>
      )}
      <div className="mt-1 flex flex-wrap gap-1">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={selectedUuids.length === 0}
          onClick={() => run(() => setItemsLocked(board, selectedUuids, true))}
        >
          {t('kicadPlacement.lockItems')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={selectedUuids.length === 0}
          onClick={() => run(() => setItemsLocked(board, selectedUuids, false))}
        >
          {t('kicadPlacement.unlockItems')}
        </Button>
        <label className="flex items-center gap-1 text-xs">
          <input
            type="checkbox"
            checked={showHalos}
            onChange={(event) => onShowHalos(event.target.checked)}
          />
          {t('kicadPlacement.courtyardHalos', {
            overlaps: halos.courtyardOverlaps.length + halos.haloOverlaps.length,
          })}
        </label>
      </div>
      <div className="mt-1 flex gap-1">
        <Input
          className="h-7 min-w-0 flex-1"
          placeholder={t('kicadPlacement.groupName')}
          value={groupName}
          onChange={(event) => setGroupName(event.target.value)}
        />
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={selectedUuids.length === 0}
          onClick={() =>
            run(() => {
              const result = createGroup(board, groupName, selectedUuids);
              setGroupName('');
              return { board: result.board, note: result.group.name };
            })
          }
        >
          {t('kicadPlacement.createGroup')}
        </Button>
      </div>
      {groups.map((group) => (
        <div key={group.uuid} className="mt-1 flex flex-wrap items-center gap-1 text-xs">
          <span className="min-w-0 flex-1 truncate">
            {group.name} ({group.members.length})
          </span>
          <Button type="button" size="sm" variant="ghost" onClick={() => onSelect(group.members)}>
            {t('kicadPlacement.selectGroup')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => run(() => moveGroup(board, group.uuid, 5, 0))}
          >
            {t('kicadPlacement.moveGroup')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => run(() => rotateGroup(board, group.uuid, 90))}
          >
            {t('kicadPlacement.rotateGroup')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() =>
              run(() => {
                const result = copyGroup(board, group.uuid, 10, 0);
                return { board: result.board, select: result.created };
              })
            }
          >
            {t('kicadPlacement.copyGroup')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => run(() => deleteGroup(board, group.uuid))}
          >
            {t('kicadPlacement.deleteGroup')}
          </Button>
        </div>
      ))}
      {message && <p className="mt-1 text-xs text-muted-foreground">{message}</p>}
    </div>
  );
}
