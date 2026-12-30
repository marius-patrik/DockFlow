import { Anchor, Box, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { activateComponent } from '@/lib/cad/activate-component';
import { activeComponentId } from '@/lib/cad/active-component-id';
import { addBody } from '@/lib/cad/add-body';
import { allMaterials } from '@/lib/cad/all-materials';
import { assignBodyMaterial } from '@/lib/cad/assign-body-material';
import { ROOT_COMPONENT_ID } from '@/lib/cad/bodies';
import { componentFromBody } from '@/lib/cad/component-from-body';
import { componentToBody } from '@/lib/cad/component-to-body';
import { createRigidGroup } from '@/lib/cad/create-rigid-group';
import { deleteRigidGroup } from '@/lib/cad/delete-rigid-group';
import { groundComponent } from '@/lib/cad/ground-component';
import { moveRigidGroup } from '@/lib/cad/move-rigid-group';
import { normalizeBodies } from '@/lib/cad/normalize-bodies';
import { normalizeRigidGroups } from '@/lib/cad/normalize-rigid-groups';
import { reconcileBodies } from '@/lib/cad/reconcile-bodies';
import { renameBody } from '@/lib/cad/rename-body';
import { setBodyVisible } from '@/lib/cad/set-body-visible';
import { setComponentOrigin } from '@/lib/cad/set-component-origin';
import { validateBodies } from '@/lib/cad/validate-bodies';
import type { CadBodyResult, CadDesign } from '@/lib/cad-types';

/**
 * Bodies & components sidebar section (Fusion parity §4): many
 * bodies per component with name/material/visibility/properties,
 * body↔component conversion, active-component picker (new features
 * land in its timeline), grounding, rigid groups and independent
 * component origins. Engine: lib/cad/bodies (cad.bodies.* mirrors).
 */

let counter = 0;
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${counter++}`;

export function BodiesSection({
  design,
  bodies,
  onChange,
  onNotice,
}: {
  design: CadDesign;
  bodies: CadBodyResult[] | undefined;
  onChange: (design: CadDesign) => void;
  onNotice: (message: string) => void;
}) {
  const { t } = useTranslation();
  const [groupName, setGroupName] = useState('');
  const [groupMembers, setGroupMembers] = useState<string[]>([]);
  const [moveX, setMoveX] = useState(10);
  const components = design.components ?? [];
  const definitions = design.componentDefinitions ?? [];
  const groups = normalizeRigidGroups(design);
  const materials = allMaterials(design);
  const rows = bodies ?? reconcileBodies(design, []);
  const diagnostics = validateBodies(design);
  const active = activeComponentId(design);

  const run = (action: () => CadDesign) => {
    try {
      onChange(action());
    } catch (error) {
      onNotice(error instanceof Error ? error.message : String(error));
    }
  };

  /** Persist a synthesised kernel row before editing its metadata. */
  const ensureBody = (row: CadBodyResult): CadDesign =>
    normalizeBodies(design).some((body) => body.id === row.bodyId)
      ? design
      : addBody(design, {
          id: row.bodyId,
          name: row.name,
          componentId: row.componentId,
          materialId: row.materialId,
          visible: row.visible,
        }).document;

  const selectClass = 'h-8 w-full rounded-md border border-input bg-background px-2 text-sm';

  return (
    <div>
      <div className="mb-1 flex items-center gap-1 text-xs font-medium text-muted-foreground">
        <Box className="size-3" />
        {t('cadBodies.title')}
      </div>
      <p className="mb-2 text-xs text-muted-foreground">{t('cadBodies.hint')}</p>

      <label className="text-xs">
        {t('cadBodies.activeComponent')}
        <select
          className={selectClass}
          value={active}
          onChange={(event) => run(() => activateComponent(design, event.target.value))}
        >
          <option value={ROOT_COMPONENT_ID}>{t('cadBodies.rootComponent')}</option>
          {components.map((instance) => (
            <option key={instance.id} value={instance.id}>
              {instance.name}
            </option>
          ))}
        </select>
      </label>

      <ul className="mt-2 space-y-2">
        {rows.map((row) => (
          <li key={`${row.componentId ?? 'root'}-${row.bodyId}-${row.index}`} className="space-y-1">
            <div className="flex items-center gap-1">
              <Input
                className="h-7 min-w-0 flex-1 text-xs"
                value={row.name}
                aria-label={t('cadBodies.bodyName')}
                onChange={(event) =>
                  run(() => renameBody(ensureBody(row), row.bodyId, event.target.value))
                }
              />
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-1"
                aria-label={t(row.visible ? 'cadBodies.hide' : 'cadBodies.show')}
                onClick={() => run(() => setBodyVisible(ensureBody(row), row.bodyId, !row.visible))}
              >
                {row.visible ? <Eye className="size-3" /> : <EyeOff className="size-3" />}
              </Button>
            </div>
            <select
              className={selectClass}
              value={row.materialId ?? ''}
              aria-label={t('cadBodies.material')}
              onChange={(event) =>
                run(() =>
                  assignBodyMaterial(ensureBody(row), row.bodyId, event.target.value || null),
                )
              }
            >
              <option value="">{t('cadBodies.materialDefault')}</option>
              {materials.map((material) => (
                <option key={material.id} value={material.id}>
                  {material.name}
                </option>
              ))}
            </select>
            <div className="text-xs text-muted-foreground">
              {t(`cadBodies.kind_${row.kind}`)} · {t('cadBodies.volume')}{' '}
              {row.mass.volume.toFixed(1)} mm³ · {t('cadBodies.area')} {row.mass.area.toFixed(1)}{' '}
              mm² · {t('cadBodies.mass')}{' '}
              {row.massGrams === null ? '—' : `${row.massGrams.toFixed(2)} g`} ·{' '}
              {t('cadBodies.centroid')} {row.mass.centroid.map((v) => v.toFixed(1)).join(', ')} ·{' '}
              {t('cadBodies.inertia')} {row.mass.inertia.map((v) => v.toExponential(1)).join(' / ')}
            </div>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() =>
                run(
                  () =>
                    componentFromBody(ensureBody(row), row.bodyId, {
                      definitionId: uid('definition'),
                      instanceId: uid('component'),
                      name: row.name,
                    }).document,
                )
              }
            >
              <Plus className="size-3" />
              {t('cadBodies.newComponentFromBody')}
            </Button>
          </li>
        ))}
      </ul>

      {components.length > 0 && (
        <ul className="mt-3 space-y-2">
          {components.map((instance) => {
            const definition = definitions.find((entry) => entry.id === instance.definitionId);
            const origin = definition?.origin?.translation ?? [0, 0, 0];
            const setOriginAxis = (axis: number, value: number) => {
              const translation = [...origin] as [number, number, number];
              translation[axis] = value;
              run(() =>
                setComponentOrigin(design, instance.definitionId, {
                  translation,
                  rotation: definition?.origin?.rotation ?? [0, 0, 0],
                }),
              );
            };
            return (
              <li key={instance.id} className="space-y-1">
                <div className="flex items-center gap-1 text-xs">
                  <span className="min-w-0 flex-1 truncate font-medium">{instance.name}</span>
                  <Button
                    size="sm"
                    variant={instance.grounded ? 'default' : 'outline'}
                    className="h-7 text-xs"
                    onClick={() =>
                      run(() => groundComponent(design, instance.id, !instance.grounded, true))
                    }
                  >
                    <Anchor className="size-3" />
                    {t('cadBodies.ground')}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => run(() => componentToBody(design, instance.id).document)}
                  >
                    {t('cadBodies.componentToBody')}
                  </Button>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(['originX', 'originY', 'originZ'] as const).map((key, axis) => (
                    <label key={key} className="text-xs" htmlFor={`cad-body-${instance.id}-${key}`}>
                      {t(`cadBodies.${key}`)}
                      <NumericInput
                        id={`cad-body-${instance.id}-${key}`}
                        value={origin[axis] ?? 0}
                        onChange={(value) => setOriginAxis(axis, value)}
                      />
                    </label>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {components.length >= 2 && (
        <div className="mt-3 space-y-1">
          <div className="text-xs font-medium text-muted-foreground">
            {t('cadBodies.rigidGroups')}
          </div>
          {components.map((instance) => (
            <label key={instance.id} className="flex items-center gap-1 text-xs">
              <input
                type="checkbox"
                checked={groupMembers.includes(instance.id)}
                onChange={(event) =>
                  setGroupMembers((members) =>
                    event.target.checked
                      ? [...members, instance.id]
                      : members.filter((id) => id !== instance.id),
                  )
                }
              />
              {instance.name}
            </label>
          ))}
          <div className="flex items-center gap-1">
            <Input
              className="h-7 min-w-0 flex-1 text-xs"
              value={groupName}
              placeholder={t('cadBodies.rigidGroupName')}
              aria-label={t('cadBodies.rigidGroupName')}
              onChange={(event) => setGroupName(event.target.value)}
            />
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() =>
                run(
                  () =>
                    createRigidGroup(design, {
                      id: uid('rigid-group'),
                      name: groupName || t('cadBodies.rigidGroups'),
                      instanceIds: groupMembers,
                    }).document,
                )
              }
            >
              <Plus className="size-3" />
              {t('cadBodies.createRigidGroup')}
            </Button>
          </div>
          <label className="text-xs" htmlFor="cad-body-group-move-x">
            {t('cadBodies.moveGroupX')}
            <NumericInput id="cad-body-group-move-x" value={moveX} onChange={setMoveX} />
          </label>
          <ul className="space-y-1">
            {groups.map((group) => (
              <li key={group.id} className="flex items-center gap-1 text-xs">
                <span className="min-w-0 flex-1 truncate">
                  {group.name} ({group.instanceIds.length})
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() =>
                    run(
                      () =>
                        moveRigidGroup(design, group.id, {
                          translation: [moveX, 0, 0],
                          rotation: [0, 0, 0],
                        }).document,
                    )
                  }
                >
                  {t('cadBodies.moveGroup')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-1"
                  aria-label={t('cadBodies.deleteRigidGroup')}
                  onClick={() => run(() => deleteRigidGroup(design, group.id))}
                >
                  <Trash2 className="size-3" />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {diagnostics.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
          {diagnostics.map((diagnostic) => (
            <li key={diagnostic}>{diagnostic}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
