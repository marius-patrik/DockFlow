import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { type Board, FOOTPRINT_LIBRARY, type FootprintInstance } from '@/lib/kicad/board';
import type { BoardDesignSetup } from '@/lib/kicad/board-setup';
import { copyGroup } from '@/lib/kicad/copy-group';
import { courtyardHalos } from '@/lib/kicad/courtyard-halos';
import { createGroup } from '@/lib/kicad/create-group';
import { deleteGroup } from '@/lib/kicad/delete-group';
import { moveGroup } from '@/lib/kicad/move-group';
import { ratsnestView } from '@/lib/kicad/ratsnest-view';
import { resolveNetClass } from '@/lib/kicad/resolve-net-class';
import { rotateGroup } from '@/lib/kicad/rotate-group';
import { setFootprintProperties } from '@/lib/kicad/set-footprint-properties';
import { setItemsLocked } from '@/lib/kicad/set-items-locked';
import { swapFootprint } from '@/lib/kicad/swap-footprint';
import { updateFootprintsFromLibrary } from '@/lib/kicad/update-footprints-from-library';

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
  const [fieldSubmitted, setFieldSubmitted] = useState(false);
  const [libSubmitted, setLibSubmitted] = useState(false);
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
  const fieldErrors = fieldSubmitted
    ? validateRequiredText(
        [{ fieldId: `${uid}-field-name`, label: t('kicadPlacement.fieldName'), value: fieldName }],
        t('formFieldRequired'),
      )
    : [];
  const fieldNameError = fieldErrors[0]?.message;
  const libErrors = libSubmitted
    ? validateRequiredText(
        [{ fieldId: `${uid}-lib-id`, label: t('kicadPlacement.libId'), value: libId }],
        t('formFieldRequired'),
      )
    : [];
  const libIdError = libErrors[0]?.message;
  const submitAddField = () => {
    if (!primary || primary.locked) return;
    setFieldSubmitted(true);
    const errors = validateRequiredText(
      [{ fieldId: `${uid}-field-name`, label: t('kicadPlacement.fieldName'), value: fieldName }],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) {
      focusFormField(first);
      return;
    }
    run(() => {
      const result = setFootprintProperties(board, primary.uuid, {
        fields: { [fieldName.trim()]: fieldValue },
      });
      setFieldName('');
      setFieldValue('');
      setFieldSubmitted(false);
      return result;
    });
  };
  const submitChangeFootprint = () => {
    if (!primary || primary.locked) return;
    setLibSubmitted(true);
    const errors = validateRequiredText(
      [{ fieldId: `${uid}-lib-id`, label: t('kicadPlacement.libId'), value: libId }],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) {
      focusFormField(first);
      return;
    }
    setLibSubmitted(false);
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
    });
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
          <FormErrorSummary errors={fieldErrors} />
          <label htmlFor={`${uid}-field-name`} className="text-xs">
            {t('kicadPlacement.fieldName')}
            <RequiredMark />
          </label>
          <div className="flex gap-1">
            <Input
              id={`${uid}-field-name`}
              className="h-7 min-w-0 flex-1"
              placeholder={t('kicadPlacement.fieldName')}
              aria-required
              aria-invalid={fieldNameError ? true : undefined}
              aria-describedby={fieldNameError ? `${uid}-field-name-error` : undefined}
              value={fieldName}
              onChange={(event) => setFieldName(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && submitAddField()}
            />
            <Input
              className="h-7 min-w-0 flex-1"
              placeholder={t('kicadPlacement.fieldValue')}
              aria-label={t('kicadPlacement.fieldValue')}
              value={fieldValue}
              onChange={(event) => setFieldValue(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && submitAddField()}
            />
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={primary.locked}
              onClick={submitAddField}
            >
              {t('kicadPlacement.addField')}
            </Button>
          </div>
          {fieldNameError ? (
            <p id={`${uid}-field-name-error`} className="text-xs text-destructive">
              {fieldNameError}
            </p>
          ) : null}
          <FormErrorSummary errors={libErrors} />
          <label htmlFor={`${uid}-lib-id`} className="text-xs">
            {t('kicadPlacement.libId')}
            <RequiredMark />
          </label>
          <div className="flex gap-1">
            <Input
              id={`${uid}-lib-id`}
              className="h-7 min-w-0 flex-1"
              placeholder={t('kicadPlacement.libId')}
              aria-required
              aria-invalid={libIdError ? true : undefined}
              aria-describedby={libIdError ? `${uid}-lib-id-error` : undefined}
              value={libId}
              onChange={(event) => setLibId(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && submitChangeFootprint()}
              list={`${uid}-libs`}
            />
            <datalist id={`${uid}-libs`}>
              {Object.keys(FOOTPRINT_LIBRARY).map((id) => (
                <option key={id} value={id} />
              ))}
            </datalist>
          </div>
          {libIdError ? (
            <p id={`${uid}-lib-id-error`} className="text-xs text-destructive">
              {libIdError}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-1">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={primary.locked}
              onClick={submitChangeFootprint}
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
