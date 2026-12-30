import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ColorPicker } from '@/components/ColorPicker';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { NumericInput } from '@/components/numeric-input';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { applyBrowserOp } from '@/lib/cad/apply-browser-op';
import { applyNamedViewOp } from '@/lib/cad/apply-named-view-op';
import { applySelectionSetOp } from '@/lib/cad/apply-selection-set-op';
import { applyVisibilityOp } from '@/lib/cad/apply-visibility-op';
import { browserTree } from '@/lib/cad/browser-tree';
import { closeDesignDecision } from '@/lib/cad/close-design-decision';
import { explodedOffsets } from '@/lib/cad/exploded-offsets';
import { fitPose } from '@/lib/cad/fit-pose';
import { inspectMesh } from '@/lib/cad/inspect-mesh';
import { meshBounds } from '@/lib/cad/mesh-bounds';
import { normalizeCadViewport } from '@/lib/cad/normalize-cad-viewport';
import { searchCadCommands } from '@/lib/cad/search-cad-commands';
import { sectionAnalysis } from '@/lib/cad/section-analysis';
import { standardViewPose } from '@/lib/cad/standard-view-pose';
import { undercutAnalysis } from '@/lib/cad/undercut-analysis';
import { viewCubePose } from '@/lib/cad/view-cube-pose';
import { CAD_DISPLAY_STYLES, CAD_SELECTION_FILTERS, CAD_STANDARD_VIEWS } from '@/lib/cad/viewport';
import type { CadDesign, CadRecomputeResult } from '@/lib/cad-types';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';

/**
 * Viewport sidebar section (Fusion parity §2): standard views +
 * ViewCube, home, named views, camera mode/focal, display style,
 * background/grid/origin/ground, section plane, visibility,
 * selection filter + sets, measure/inspect readout. State persists
 * in design.viewport; CadViewport consumes it.
 */
export function ViewportSection({
  design,
  result,
  selectedFeatureId,
  onChange,
}: {
  design: CadDesign;
  result: CadRecomputeResult | null;
  selectedFeatureId: string | null;
  onChange: (design: CadDesign) => void;
}) {
  const { t } = useTranslation();
  const state = normalizeCadViewport(design.viewport);
  const [viewName, setViewName] = useState('');
  const [setName, setSetName] = useState('');
  const [commandQuery, setCommandQuery] = useState('');
  const [explodeFactor, setExplodeFactor] = useState(0);
  const [renameDraft, setRenameDraft] = useState('');
  const [closePrompt, setClosePrompt] = useState(false);
  const [viewSubmitted, setViewSubmitted] = useState(false);
  const [setSubmitted, setSetSubmitted] = useState(false);
  const [renameSubmitted, setRenameSubmitted] = useState(false);
  const viewErrors = viewSubmitted
    ? collectFormErrors([
        {
          fieldId: 'cad-viewport-view-name',
          label: t('cadViewport.viewName'),
          message: viewName.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const setErrors = setSubmitted
    ? collectFormErrors([
        {
          fieldId: 'cad-viewport-set-name',
          label: t('cadViewport.setName'),
          message: setName.trim() ? null : t('formFieldRequired'),
        },
        {
          fieldId: 'cad-viewport-set-name',
          label: t('cadViewport.setName'),
          message: selectedFeatureId ? null : t('cadViewport.selectFeatureFirst'),
        },
      ])
    : [];
  const renameErrors = renameSubmitted
    ? collectFormErrors([
        {
          fieldId: 'cad-viewport-rename-node',
          label: t('cadViewport.renameNode'),
          message: renameDraft.trim() ? null : t('formFieldRequired'),
        },
        {
          fieldId: 'cad-viewport-rename-node',
          label: t('cadViewport.renameNode'),
          message: selectedFeatureId ? null : t('cadViewport.selectFeatureFirst'),
        },
      ])
    : [];
  const submitView = () => {
    setViewSubmitted(true);
    if (!viewName.trim()) {
      focusFormField('cad-viewport-view-name');
      return;
    }
    update(
      applyNamedViewOp(state, { op: 'save', id: `view-${Date.now()}`, name: viewName.trim() })
        .state,
    );
    setViewName('');
    setViewSubmitted(false);
  };
  const submitSet = () => {
    setSetSubmitted(true);
    if (!setName.trim() || !selectedFeatureId) {
      focusFormField('cad-viewport-set-name');
      return;
    }
    update(
      applySelectionSetOp(state, {
        op: 'save',
        id: `set-${Date.now()}`,
        name: setName.trim(),
        memberIds: [selectedFeatureId],
      }),
    );
    setSetName('');
    setSetSubmitted(false);
  };
  const submitRename = () => {
    setRenameSubmitted(true);
    if (!renameDraft.trim() || !selectedFeatureId) {
      focusFormField('cad-viewport-rename-node');
      return;
    }
    onChange(
      applyBrowserOp(design, { op: 'rename', id: selectedFeatureId, name: renameDraft.trim() })
        .design,
    );
    setRenameDraft('');
    setRenameSubmitted(false);
  };
  const tree = browserTree(design);
  const commandResults = searchCadCommands(commandQuery, 8);
  const explode = explodedOffsets(
    (design.components ?? []).map((component) => ({
      id: component.id,
      centre: component.transform.translation,
    })),
    explodeFactor,
  );
  const undercut =
    result && result.mesh.indices.length > 0
      ? undercutAnalysis(result.mesh.positions, result.mesh.indices, [0, 0, 1])
      : null;
  const update = (viewport: typeof state) => onChange({ ...design, viewport });
  const allIds = [
    ...design.features.map((feature) => feature.id),
    ...(design.components ?? []).map((component) => component.id),
  ];
  const inspect =
    result && result.mesh.indices.length > 0
      ? inspectMesh(result.mesh.positions, result.mesh.indices)
      : null;
  const section =
    state.sectionEnabled && result
      ? sectionAnalysis(
          result.mesh.positions,
          result.mesh.indices,
          state.sectionAxis,
          state.sectionOffset,
        )
      : null;

  return (
    <div>
      <div className="mb-1 text-xs font-medium text-muted-foreground">{t('cadViewport.title')}</div>
      <p className="mb-2 text-xs text-muted-foreground">{t('cadViewport.hint')}</p>

      <div className="mb-2 flex flex-wrap gap-1">
        {CAD_STANDARD_VIEWS.map((view) => (
          <Button
            key={view}
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              update({
                ...state,
                pose: standardViewPose(view, state.pose, state.homePose),
              })
            }
          >
            {t(`cadViewport.view.${view}`)}
          </Button>
        ))}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!result}
          onClick={() => {
            const bounds = result ? meshBounds(result.mesh.positions) : null;
            if (bounds) update({ ...state, pose: fitPose(bounds, state.pose) });
          }}
        >
          {t('cadViewport.zoomFit')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => update(applyNamedViewOp(state, { op: 'set-home' }).state)}
        >
          {t('cadViewport.setHome')}
        </Button>
      </div>

      <fieldset className="mb-2 flex items-center gap-1" aria-label={t('cadViewport.viewCube')}>
        <span className="text-xs text-muted-foreground">{t('cadViewport.viewCube')}</span>
        {(
          [
            [1, -1, 1],
            [-1, -1, 1],
            [1, 1, 1],
            [-1, 1, 1],
            [0, -1, 0],
            [0, 0, 1],
          ] as Array<[number, number, number]>
        ).map((signs) => (
          <Button
            key={signs.join(',')}
            type="button"
            size="sm"
            variant="outline"
            aria-label={signs.join(' ')}
            onClick={() => update({ ...state, pose: viewCubePose(signs, state.pose) })}
          >
            {signs.map((s) => (s > 0 ? '+' : s < 0 ? '−' : '0')).join('')}
          </Button>
        ))}
      </fieldset>

      <FormErrorSummary errors={viewErrors} />
      <div className="mb-2 flex items-end gap-1">
        <div className="grid min-w-0 flex-1 gap-1">
          <label htmlFor="cad-viewport-view-name" className="text-xs font-medium">
            {t('cadViewport.viewName')}
            <RequiredMark />
          </label>
          <Input
            id="cad-viewport-view-name"
            value={viewName}
            aria-required
            aria-invalid={viewErrors.length > 0 || undefined}
            aria-describedby={viewErrors.length > 0 ? 'cad-viewport-view-name-error' : undefined}
            onChange={(event) => setViewName(event.target.value)}
            placeholder={t('cadViewport.viewName')}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submitView();
            }}
          />
          {viewErrors[0] ? (
            <p id="cad-viewport-view-name-error" className="text-xs text-destructive">
              {viewErrors[0].message}
            </p>
          ) : null}
        </div>
        <Button type="button" size="sm" onClick={submitView}>
          {t('cadViewport.saveView')}
        </Button>
      </div>
      {state.namedViews.length > 0 && (
        <ul className="mb-2 space-y-1">
          {state.namedViews.map((view) => (
            <li key={view.id} className="flex items-center gap-1 text-sm">
              <Button
                variant="ghost"
                size="default"
                type="button"
                className="min-w-0 flex-1 truncate rounded-md px-2 py-1 text-start hover:bg-muted"
                onClick={() => update(applyNamedViewOp(state, { op: 'recall', id: view.id }).state)}
              >
                {view.name}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => update(applyNamedViewOp(state, { op: 'update', id: view.id }).state)}
              >
                {t('cadViewport.updateView')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => update(applyNamedViewOp(state, { op: 'delete', id: view.id }).state)}
              >
                {t('cadViewport.deleteView')}
              </Button>
            </li>
          ))}
        </ul>
      )}

      <div className="mb-2 grid grid-cols-2 gap-1 text-xs">
        <label className="flex flex-col gap-1">
          {t('cadViewport.cameraMode')}
          <select
            className="rounded-md border bg-background px-2 py-1"
            value={state.cameraMode}
            onChange={(event) =>
              update({
                ...state,
                cameraMode: event.target.value as typeof state.cameraMode,
              })
            }
          >
            <option value="perspective">{t('cadViewport.perspective')}</option>
            <option value="orthographic">{t('cadViewport.orthographic')}</option>
          </select>
        </label>
        <label className="flex flex-col gap-1" htmlFor="cad-viewport-focal">
          {t('cadViewport.focalLength')}
          <NumericInput
            id="cad-viewport-focal"
            value={state.focalLength}
            min={10}
            max={300}
            onChange={(value) => update({ ...state, focalLength: value })}
          />
        </label>
        <label className="flex flex-col gap-1">
          {t('cadViewport.displayStyle')}
          <select
            className="rounded-md border bg-background px-2 py-1"
            value={state.displayStyle}
            onChange={(event) =>
              update({
                ...state,
                displayStyle: event.target.value as typeof state.displayStyle,
              })
            }
          >
            {CAD_DISPLAY_STYLES.map((style) => (
              <option key={style} value={style}>
                {t(`cadViewport.style.${style}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          {t('cadViewport.selectionFilter')}
          <select
            className="rounded-md border bg-background px-2 py-1"
            value={state.selectionFilter}
            onChange={(event) =>
              update({
                ...state,
                selectionFilter: event.target.value as typeof state.selectionFilter,
              })
            }
          >
            {CAD_SELECTION_FILTERS.map((filter) => (
              <option key={filter} value={filter}>
                {t(`cadViewport.filter.${filter}`)}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-col gap-1">
          {t('cadViewport.background')}
          <ColorPicker
            compact
            value={state.background}
            onChange={(value) => update({ ...state, background: value })}
          />
        </div>
        <label className="flex flex-col gap-1" htmlFor="cad-viewport-num-1">
          {t('cadViewport.bodyOpacity')}
          <NumericInput
            id="cad-viewport-num-1"
            value={state.bodyOpacity}
            min={0.05}
            max={1}
            step={0.05}
            onChange={(value) => update({ ...state, bodyOpacity: value })}
          />
        </label>
      </div>

      <div className="mb-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
        {(
          [
            ['gridVisible', 'grid'],
            ['originVisible', 'origin'],
            ['groundVisible', 'ground'],
            ['shadowsVisible', 'shadows'],
            ['backgroundGradient', 'gradient'],
            ['componentColourCycling', 'colourCycling'],
            ['sectionEnabled', 'section'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={state[key]}
              onChange={(event) => update({ ...state, [key]: event.target.checked })}
            />
            {t(`cadViewport.${label}`)}
          </label>
        ))}
      </div>

      {state.sectionEnabled && (
        <div className="mb-2 grid grid-cols-3 gap-1 text-xs">
          <label className="flex flex-col gap-1">
            {t('cadViewport.sectionAxis')}
            <select
              className="rounded-md border bg-background px-2 py-1"
              value={state.sectionAxis}
              onChange={(event) =>
                update({
                  ...state,
                  sectionAxis: event.target.value as typeof state.sectionAxis,
                })
              }
            >
              <option value="x">X</option>
              <option value="y">Y</option>
              <option value="z">Z</option>
            </select>
          </label>
          <label className="flex flex-col gap-1" htmlFor="cad-viewport-num-2">
            {t('cadViewport.sectionOffset')}
            <NumericInput
              id="cad-viewport-num-2"
              value={state.sectionOffset}
              onChange={(value) => update({ ...state, sectionOffset: value })}
            />
          </label>
          <label className="flex items-end gap-1 pb-1">
            <input
              type="checkbox"
              checked={state.sectionFlipped}
              onChange={(event) => update({ ...state, sectionFlipped: event.target.checked })}
            />
            {t('cadViewport.sectionFlip')}
          </label>
          {section && (
            <p className="col-span-3 text-muted-foreground">
              {t('cadViewport.sectionArea', {
                area: section.area.toFixed(1),
                perimeter: section.perimeter.toFixed(1),
              })}
            </p>
          )}
        </div>
      )}

      <div className="mb-2 flex flex-wrap gap-1">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!selectedFeatureId}
          onClick={() =>
            selectedFeatureId &&
            update(
              applyVisibilityOp(state, {
                op: 'isolate',
                ids: [selectedFeatureId],
                allIds,
              }),
            )
          }
        >
          {t('cadViewport.isolate')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!selectedFeatureId}
          onClick={() =>
            selectedFeatureId &&
            update(applyVisibilityOp(state, { op: 'hide', ids: [selectedFeatureId] }))
          }
        >
          {t('cadViewport.hide')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => update(applyVisibilityOp(state, { op: 'show-all' }))}
        >
          {t('cadViewport.showAll')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => update(applyVisibilityOp(state, { op: 'invert', allIds }))}
        >
          {t('cadViewport.invertVisibility')}
        </Button>
      </div>

      <FormErrorSummary errors={setErrors} />
      <div className="mb-2 flex items-end gap-1">
        <div className="grid min-w-0 flex-1 gap-1">
          <label htmlFor="cad-viewport-set-name" className="text-xs font-medium">
            {t('cadViewport.setName')}
            <RequiredMark />
          </label>
          <Input
            id="cad-viewport-set-name"
            value={setName}
            aria-required
            aria-invalid={setErrors.length > 0 || undefined}
            aria-describedby={setErrors.length > 0 ? 'cad-viewport-set-name-error' : undefined}
            onChange={(event) => setSetName(event.target.value)}
            placeholder={t('cadViewport.setName')}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submitSet();
            }}
          />
          {setErrors[0] ? (
            <p id="cad-viewport-set-name-error" className="text-xs text-destructive">
              {setErrors[0].message}
            </p>
          ) : null}
        </div>
        <Button type="button" size="sm" onClick={submitSet}>
          {t('cadViewport.saveSet')}
        </Button>
      </div>
      {state.selectionSets.length > 0 && (
        <ul className="mb-2 space-y-1 text-sm">
          {state.selectionSets.map((set) => (
            <li key={set.id} className="flex items-center gap-1">
              <span className="min-w-0 flex-1 truncate px-2">
                {set.name} ({set.memberIds.length})
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => update(applySelectionSetOp(state, { op: 'delete', id: set.id }))}
              >
                {t('cadViewport.deleteView')}
              </Button>
            </li>
          ))}
        </ul>
      )}

      <div className="mb-1 mt-3 text-xs font-medium text-muted-foreground">
        {t('cadViewport.browserTree')}
      </div>
      <ul className="mb-2 space-y-1 text-sm">
        {tree.children.flatMap((group) =>
          group.children.map((node) => (
            <li key={`${group.id}:${node.id}`} className="flex items-center gap-1">
              <span className="min-w-0 flex-1 truncate px-2">
                {group.label} · {node.label}
                {node.suppressed ? ' (suppressed)' : ''}
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() =>
                  onChange(
                    applyBrowserOp(design, {
                      op: 'suppress',
                      id: node.id,
                      suppressed: !node.suppressed,
                    }).design,
                  )
                }
              >
                {t(node.suppressed ? 'cadViewport.unsuppress' : 'cadViewport.suppress')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  const result2 = applyBrowserOp(design, { op: 'isolate', id: node.id });
                  onChange({
                    ...result2.design,
                    viewport: { ...state, hiddenIds: result2.hiddenIds },
                  });
                }}
              >
                {t('cadViewport.isolateNode')}
              </Button>
            </li>
          )),
        )}
      </ul>
      <FormErrorSummary errors={renameErrors} />
      <div className="mb-2 flex items-end gap-1">
        <div className="grid min-w-0 flex-1 gap-1">
          <label htmlFor="cad-viewport-rename-node" className="text-xs font-medium">
            {t('cadViewport.renameNode')}
            <RequiredMark />
          </label>
          <Input
            id="cad-viewport-rename-node"
            value={renameDraft}
            aria-required
            aria-invalid={renameErrors.length > 0 || undefined}
            aria-describedby={
              renameErrors.length > 0 ? 'cad-viewport-rename-node-error' : undefined
            }
            onChange={(event) => setRenameDraft(event.target.value)}
            placeholder={t('cadViewport.renameNode')}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submitRename();
            }}
          />
          {renameErrors[0] ? (
            <p id="cad-viewport-rename-node-error" className="text-xs text-destructive">
              {renameErrors[0].message}
            </p>
          ) : null}
        </div>
        <Button type="button" size="sm" onClick={submitRename}>
          {t('cadViewport.applyRename')}
        </Button>
      </div>
      <div className="mb-2">
        <Input
          value={commandQuery}
          onChange={(event) => setCommandQuery(event.target.value)}
          placeholder={t('cadViewport.commandSearch')}
          aria-label={t('cadViewport.commandSearch')}
        />
        {commandResults.length > 0 && (
          <ul className="mt-1 space-y-1 text-sm">
            {commandResults.map((command) => (
              <li key={command.commandId} className="px-2">
                {command.label} · {command.workspace}
              </li>
            ))}
          </ul>
        )}
      </div>
      <label
        className="mb-2 block text-xs text-muted-foreground"
        htmlFor="cad-viewport-explode-factor"
      >
        {t('cadViewport.explodeFactor')}
        <NumericInput
          id="cad-viewport-explode-factor"
          value={explodeFactor}
          onChange={setExplodeFactor}
        />
      </label>
      {explodeFactor !== 0 && (
        <div className="mb-2 text-xs text-muted-foreground">
          {Object.entries(explode)
            .map(([id, offset]) => `${id}: ${offset.map((v) => v.toFixed(1)).join(', ')}`)
            .join(' · ')}
        </div>
      )}
      {undercut && (
        <div className="mb-2 text-xs text-muted-foreground">
          {t('cadViewport.undercutReadout', {
            count: undercut.undercutFaces.length,
            percent: undercut.accessiblePercent.toFixed(0),
          })}
        </div>
      )}
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() =>
          setClosePrompt(closeDesignDecision({ dirty: true, autosaveEnabled: false }).prompt)
        }
      >
        {t('cadViewport.closeDesign')}
      </Button>
      {closePrompt && (
        <div className="mt-2 flex flex-wrap items-center gap-1 text-sm">
          <span>{t('cadViewport.closePrompt')}</span>
          <Button type="button" size="sm" onClick={() => setClosePrompt(false)}>
            {t('cadViewport.saveClose')}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setClosePrompt(false)}>
            {t('cadViewport.discardClose')}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setClosePrompt(false)}>
            {t('cadViewport.cancelClose')}
          </Button>
        </div>
      )}

      {inspect?.bounds && (
        <div className="text-xs text-muted-foreground">
          <div>
            {t('cadViewport.measureBounds', {
              x: inspect.bounds.size[0].toFixed(1),
              y: inspect.bounds.size[1].toFixed(1),
              z: inspect.bounds.size[2].toFixed(1),
            })}
          </div>
          <div>
            {t('cadViewport.measureVolume', {
              volume: inspect.volume.toFixed(1),
              area: inspect.surfaceArea.toFixed(1),
            })}
          </div>
          {inspect.centreOfMass && (
            <div>
              {t('cadViewport.measureCom', {
                x: inspect.centreOfMass[0].toFixed(1),
                y: inspect.centreOfMass[1].toFixed(1),
                z: inspect.centreOfMass[2].toFixed(1),
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
