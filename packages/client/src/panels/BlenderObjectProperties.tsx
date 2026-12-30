import type { BrushAsset } from '@dockflow/plugin-3d/functions/brush-assets';
import { metaballFamily } from '@dockflow/plugin-3d/functions/evaluate-metaball';
import type { PaintBrush, PaintMode } from '@dockflow/plugin-3d/functions/paint';
import type {
  BlenderMesh,
  BlenderObject,
  BlenderSceneDocument,
} from '@dockflow/plugin-3d/functions/scene-types';
import type { SculptBrush } from '@dockflow/plugin-3d/functions/sculpt';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import type { EditSelection } from '@/components/blender/BlenderViewport';
import { CurveProperties } from '@/components/blender/CurveProperties';
import { LatticeProperties } from '@/components/blender/LatticeProperties';
import { MaterialProperties } from '@/components/blender/MaterialProperties';
import { MetaballProperties } from '@/components/blender/MetaballProperties';
import { ModifierConstraintStack } from '@/components/blender/ModifierConstraintStack';
import { PaintProperties } from '@/components/blender/PaintProperties';
import { PointCloudProperties } from '@/components/blender/PointCloudProperties';
import { SceneObjectProperties } from '@/components/blender/SceneObjectProperties';
import { SculptProperties } from '@/components/blender/SculptProperties';
import { SurfaceProperties } from '@/components/blender/SurfaceProperties';
import { TextProperties } from '@/components/blender/TextProperties';
import { UvProperties } from '@/components/blender/UvProperties';
import { VolumeProperties } from '@/components/blender/VolumeProperties';
import { ColorPicker } from '@/components/ColorPicker';
import { NumericInput } from '@/components/NumericInput';
import { Input } from '@/components/ui/input';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { useTRPC } from '@/lib/trpc';
import type { BlenderRunOperator } from './BlenderPanelTypes';

interface Props {
  document: BlenderSceneDocument;
  selected: BlenderObject;
  sceneId: number | null;
  selectedMesh: BlenderMesh | null;
  editSelection: EditSelection;
  sculptMode: boolean;
  paintMode: PaintMode | null;
  sculptBrush: SculptBrush;
  paintBrush: PaintBrush;
  brushAssets: BrushAsset[];
  materialUpdateTimer: RefObject<number | null>;
  updateSelected: (patch: Partial<BlenderObject>) => void;
  runOperator: BlenderRunOperator;
  applyBrushAsset: (asset: BrushAsset) => void;
  saveBrushAsset: (name: string) => void;
  deleteBrushAsset: (assetId: string) => void;
  setSculptBrush: Dispatch<SetStateAction<SculptBrush>>;
  setPaintBrush: Dispatch<SetStateAction<PaintBrush>>;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  setEditSelection: Dispatch<SetStateAction<EditSelection>>;
}

/** Selected-object properties column, split out of BlenderPanel's
 * sidebar; owns its operator mutations. */
export function BlenderObjectProperties({
  document,
  selected,
  sceneId,
  selectedMesh,
  editSelection,
  sculptMode,
  paintMode,
  sculptBrush,
  paintBrush,
  brushAssets,
  materialUpdateTimer,
  updateSelected,
  runOperator,
  applyBrushAsset,
  saveBrushAsset,
  deleteBrushAsset,
  setSculptBrush,
  setPaintBrush,
  setSelectedId,
  setEditSelection,
}: Props) {
  const trpc = useTRPC();
  const textFonts = useQuery(trpc.blender.textFonts.queryOptions());
  const convertToMesh = useMutation(trpc.blender.convertToMesh.mutationOptions());
  const updateCurve = useMutation(trpc.blender.updateCurve.mutationOptions());
  const curveOperator = useMutation(trpc.blender.curveOperator.mutationOptions());
  const updateSurface = useMutation(trpc.blender.updateSurface.mutationOptions());
  const surfaceOperator = useMutation(trpc.blender.surfaceOperator.mutationOptions());
  const updateLattice = useMutation(trpc.blender.updateLattice.mutationOptions());
  const latticeOperator = useMutation(trpc.blender.latticeOperator.mutationOptions());
  const updateMetaball = useMutation(trpc.blender.updateMetaball.mutationOptions());
  const metaballOperator = useMutation(trpc.blender.metaballOperator.mutationOptions());
  const updateText = useMutation(trpc.blender.updateText.mutationOptions());
  const updateEmpty = useMutation(trpc.blender.updateEmpty.mutationOptions());
  const updateLight = useMutation(trpc.blender.updateLight.mutationOptions());
  const updateCamera = useMutation(trpc.blender.updateCamera.mutationOptions());
  const updateSpeaker = useMutation(trpc.blender.updateSpeaker.mutationOptions());
  const updateVolume = useMutation(trpc.blender.updateVolume.mutationOptions());
  const volumeOperator = useMutation(trpc.blender.volumeOperator.mutationOptions());
  const updatePointCloud = useMutation(trpc.blender.updatePointCloud.mutationOptions());
  const pointCloudOperator = useMutation(trpc.blender.pointCloudOperator.mutationOptions());
  const convertTextToCurve = useMutation(trpc.blender.convertTextToCurve.mutationOptions());
  const addModifier = useMutation(trpc.blender.addModifier.mutationOptions());
  const updateModifier = useMutation(trpc.blender.updateModifier.mutationOptions());
  const removeModifier = useMutation(trpc.blender.removeModifier.mutationOptions());
  const moveModifier = useMutation(trpc.blender.moveModifier.mutationOptions());
  const duplicateModifier = useMutation(trpc.blender.duplicateModifier.mutationOptions());
  const applyModifier = useMutation(trpc.blender.applyModifier.mutationOptions());
  const addConstraint = useMutation(trpc.blender.addConstraint.mutationOptions());
  const updateConstraint = useMutation(trpc.blender.updateConstraint.mutationOptions());
  const removeConstraint = useMutation(trpc.blender.removeConstraint.mutationOptions());
  const moveConstraint = useMutation(trpc.blender.moveConstraint.mutationOptions());
  const sculptFilter = useMutation(trpc.blender.sculptFilter.mutationOptions());
  const sculptMaskOperator = useMutation(trpc.blender.sculptMaskOperator.mutationOptions());
  const sculptFaceSetOperator = useMutation(trpc.blender.sculptFaceSetOperator.mutationOptions());
  const sculptRemesh = useMutation(trpc.blender.sculptRemesh.mutationOptions());
  const sculptMultires = useMutation(trpc.blender.sculptMultires.mutationOptions());
  const sculptMaskBy = useMutation(trpc.blender.sculptMaskBy.mutationOptions());
  const sculptHide = useMutation(trpc.blender.sculptHide.mutationOptions());
  const sculptTrim = useMutation(trpc.blender.sculptTrim.mutationOptions());
  const paintOperator = useMutation(trpc.blender.paintOperator.mutationOptions());
  const vertexGroup = useMutation(trpc.blender.vertexGroup.mutationOptions());
  const uvUnwrap = useMutation(trpc.blender.uvUnwrap.mutationOptions());
  const uvMap = useMutation(trpc.blender.uvMap.mutationOptions());
  const uvSeams = useMutation(trpc.blender.uvSeams.mutationOptions());
  const uvOperator = useMutation(trpc.blender.uvOperator.mutationOptions());
  const materialCreate = useMutation(trpc.blender.materialCreate.mutationOptions());
  const materialUpdate = useMutation(trpc.blender.materialUpdate.mutationOptions());
  const materialOperator = useMutation(trpc.blender.materialOperator.mutationOptions());
  const materialSlot = useMutation(trpc.blender.materialSlot.mutationOptions());
  const materialAssignFaces = useMutation(trpc.blender.materialAssignFaces.mutationOptions());
  const materialNodeOperator = useMutation(trpc.blender.materialNodeOperator.mutationOptions());
  const nodeGroupOperator = useMutation(trpc.blender.nodeGroupOperator.mutationOptions());
  const imageCreate = useMutation(trpc.blender.imageCreate.mutationOptions());
  const imageUpload = useMutation(trpc.blender.imageUpload.mutationOptions());
  const imageUpdate = useMutation(trpc.blender.imageUpdate.mutationOptions());
  const imageOperator = useMutation(trpc.blender.imageOperator.mutationOptions());
  const paintSlotOperator = useMutation(trpc.blender.paintSlotOperator.mutationOptions());
  const texturePaintStroke = useMutation(trpc.blender.texturePaintStroke.mutationOptions());
  const bake = useMutation(trpc.blender.bake.mutationOptions());
  const bakeAll = useMutation(trpc.blender.bakeAll.mutationOptions());
  return (
    <div className="max-h-[60%] shrink-0 space-y-2 overflow-y-auto border-t border-border p-3">
      <p className="text-xs font-medium text-muted-foreground">Properties</p>
      <Input
        value={selected.name}
        onChange={(event) => updateSelected({ name: event.target.value })}
        aria-label="Object name"
      />
      {(['position', 'rotation', 'scale'] as const).map((field) => (
        <div key={field} className="grid grid-cols-3 gap-1">
          {selected.transform[field].map((value, axis) => (
            <label
              key={'XYZ'[axis]}
              htmlFor={`blender-transform-${field}-${axis}`}
              className="text-xs text-muted-foreground"
            >
              {field[0]?.toUpperCase()}
              {'XYZ'[axis]}
              <NumericInput
                id={`blender-transform-${field}-${axis}`}
                aria-label={`${field} ${'XYZ'[axis]}`}
                step={0.1}
                value={Number(value.toFixed(3))}
                onChange={(nextValue) => {
                  const next = [...selected.transform[field]] as [number, number, number];
                  next[axis] = nextValue;
                  updateSelected({
                    transform: { ...selected.transform, [field]: next },
                  });
                }}
              />
            </label>
          ))}
        </div>
      ))}
      <ColorPicker
        label="Object"
        value={selected.color}
        onChange={(color) => {
          if (/^#[0-9a-fA-F]{6}$/.test(color)) updateSelected({ color });
        }}
      />
      {sceneId !== null && sculptMode && selectedMesh && (
        <SculptProperties
          mesh={selectedMesh}
          brush={sculptBrush}
          onBrush={setSculptBrush}
          onMaskOperator={(operator) =>
            void runOperator(() =>
              sculptMaskOperator.mutateAsync({
                sceneId,
                objectId: selected.id,
                operator,
              }),
            )
          }
          onFaceSetOperator={(operator) =>
            void runOperator(() =>
              sculptFaceSetOperator.mutateAsync({
                sceneId,
                objectId: selected.id,
                operator,
                activeId: sculptBrush.faceSetId,
              }),
            )
          }
          onFilter={(filter, strength, iterations) =>
            void runOperator(() =>
              sculptFilter.mutateAsync({
                sceneId,
                objectId: selected.id,
                filter,
                strength,
                iterations,
                clothMass: sculptBrush.clothMass,
                clothDamping: sculptBrush.clothDamping,
                clothGravity: sculptBrush.clothGravity,
              }),
            )
          }
          onRemesh={(mode, size) =>
            void runOperator(() =>
              sculptRemesh.mutateAsync({
                sceneId,
                objectId: selected.id,
                mode,
                voxelSize: size,
                detailSize: size,
              }),
            )
          }
          onMultires={(operator, level) =>
            void runOperator(() =>
              sculptMultires.mutateAsync({
                sceneId,
                objectId: selected.id,
                operator,
                level,
              }),
            )
          }
          onMaskBy={(operator) =>
            void runOperator(() =>
              sculptMaskBy.mutateAsync({
                sceneId,
                objectId: selected.id,
                operator,
                faceSetId: sculptBrush.faceSetId,
                color: sculptBrush.color,
              }),
            )
          }
          onHide={(operator) =>
            void runOperator(() =>
              sculptHide.mutateAsync({
                sceneId,
                objectId: selected.id,
                operator,
                faceSetId: sculptBrush.faceSetId,
              }),
            )
          }
          onTrim={(mode) =>
            void runOperator(() => sculptTrim.mutateAsync({ sceneId, objectId: selected.id, mode }))
          }
          assets={brushAssets}
          onApplyAsset={applyBrushAsset}
          onSaveAsset={saveBrushAsset}
          onDeleteAsset={deleteBrushAsset}
        />
      )}
      {sceneId !== null && paintMode && selectedMesh && (
        <PaintProperties
          mesh={selectedMesh}
          brush={paintBrush}
          onBrush={setPaintBrush}
          onOperator={(operator) =>
            void runOperator(() =>
              paintOperator.mutateAsync({
                sceneId,
                objectId: selected.id,
                operator,
                group: paintBrush.group,
                color: paintBrush.color,
                weight: paintBrush.weight,
              }),
            )
          }
          onGroupOperator={(operator, name, newName) =>
            void runOperator(() =>
              vertexGroup.mutateAsync({
                sceneId,
                objectId: selected.id,
                operator,
                name,
                newName,
              }),
            )
          }
          assets={brushAssets}
          onApplyAsset={applyBrushAsset}
          onSaveAsset={saveBrushAsset}
          onDeleteAsset={deleteBrushAsset}
        />
      )}
      {sceneId !== null && selectedMesh && (
        <UvProperties
          mesh={selectedMesh}
          onUnwrap={(method, options) =>
            void runOperator(() =>
              uvUnwrap.mutateAsync({ sceneId, objectId: selected.id, method, ...options }),
            )
          }
          onMapOperator={(operator, name, index) =>
            void runOperator(() =>
              uvMap.mutateAsync({ sceneId, objectId: selected.id, operator, name, index }),
            )
          }
          onSeamOperator={(operator, angleLimitDeg) =>
            void runOperator(() =>
              uvSeams.mutateAsync({
                sceneId,
                objectId: selected.id,
                operator,
                angleLimitDeg,
              }),
            )
          }
          onEditOperator={(operator, options) =>
            void runOperator(() =>
              uvOperator.mutateAsync({
                sceneId,
                objectId: selected.id,
                operator,
                ...options,
              }),
            )
          }
        />
      )}
      {sceneId !== null && document && selectedMesh && (
        <MaterialProperties
          document={document}
          object={selected}
          selectedFaces={editSelection.faces}
          onCreate={(libraryName) =>
            void runOperator(() =>
              materialCreate.mutateAsync({
                sceneId,
                objectId: selected.id,
                slotIndex: selected.activeMaterialSlot,
                ...(libraryName ? { libraryName } : {}),
              }),
            )
          }
          onUpdate={(materialId, patch, principled) => {
            // Sliders/name fire continuously; debounce the
            // server mutation so dragging stays smooth.
            if (materialUpdateTimer.current) {
              window.clearTimeout(materialUpdateTimer.current);
            }
            materialUpdateTimer.current = window.setTimeout(() => {
              fireAndForget(
                'run blender operator: material update',
                runOperator(() =>
                  materialUpdate.mutateAsync({
                    sceneId,
                    materialId,
                    material: patch,
                    principled,
                  }),
                ),
              );
            }, 250);
          }}
          onOperator={(operator, materialId) =>
            void runOperator(() =>
              materialOperator.mutateAsync({
                sceneId,
                operator,
                materialId,
                objectId: selected.id,
                slotIndex: selected.activeMaterialSlot,
              }),
            )
          }
          onSlot={(operator, slotIndex, materialId) =>
            void runOperator(() =>
              materialSlot.mutateAsync({
                sceneId,
                objectId: selected.id,
                operator,
                slotIndex,
                materialId,
              }),
            )
          }
          onAssignFaces={(slotIndex, faces) =>
            void runOperator(() =>
              materialAssignFaces.mutateAsync({
                sceneId,
                objectId: selected.id,
                slotIndex,
                faces,
              }),
            )
          }
          onSelectFaces={(faces) => setEditSelection({ vertices: [], edges: [], faces })}
          onNodeOperator={(materialId, operator, options) =>
            void runOperator(() =>
              materialNodeOperator.mutateAsync({
                sceneId,
                materialId,
                operator,
                ...options,
              }),
            )
          }
          onGroupOperator={(operator, options) =>
            void runOperator(() => nodeGroupOperator.mutateAsync({ sceneId, operator, ...options }))
          }
          onImageCreate={(generatedType) =>
            void runOperator(() => imageCreate.mutateAsync({ sceneId, generatedType }))
          }
          onImageUpload={(name, dataBase64) =>
            void runOperator(() => imageUpload.mutateAsync({ sceneId, name, dataBase64 }))
          }
          onImageUpdate={(imageId, patch) =>
            void runOperator(() => imageUpdate.mutateAsync({ sceneId, imageId, image: patch }))
          }
          onImageOperator={(operator, imageId) =>
            void runOperator(() => imageOperator.mutateAsync({ sceneId, operator, imageId }))
          }
          onPaintSlot={(materialId, operator, index, slot) =>
            void runOperator(() =>
              paintSlotOperator.mutateAsync({ sceneId, materialId, operator, index, slot }),
            )
          }
          onPaintStroke={(materialId, stroke) =>
            void runOperator(() =>
              texturePaintStroke.mutateAsync({ sceneId, materialId, ...stroke }),
            )
          }
          onBake={(settings, imageId) =>
            void runOperator(() =>
              bake.mutateAsync({
                sceneId,
                objectId: selected.id,
                imageId,
                settings,
                sourceObjectIds: document.objects
                  .filter((o) => o.id !== selected.id && o.visible && (o.mesh || o.primitive))
                  .map((o) => o.id),
              }),
            )
          }
          onBakeAll={(types, settings) =>
            void runOperator(() =>
              bakeAll.mutateAsync({
                sceneId,
                objectId: selected.id,
                types,
                settings,
                sourceObjectIds: document.objects
                  .filter((o) => o.id !== selected.id && o.visible && (o.mesh || o.primitive))
                  .map((o) => o.id),
              }),
            )
          }
        />
      )}
      {sceneId !== null && selected.kind === 'curve' && selected.curve && (
        <CurveProperties
          curve={selected.curve}
          onUpdateCurve={(curve) =>
            void runOperator(() =>
              updateCurve.mutateAsync({ sceneId, objectId: selected.id, curve }),
            )
          }
          onCurveOperator={(operator) =>
            void runOperator(() =>
              curveOperator.mutateAsync({ sceneId, objectId: selected.id, operator }),
            )
          }
          onConvertToMesh={() =>
            void runOperator(() => convertToMesh.mutateAsync({ sceneId, objectId: selected.id }))
          }
        />
      )}
      {sceneId !== null && selected.kind === 'surface' && selected.surface && (
        <SurfaceProperties
          surface={selected.surface}
          onUpdateSurface={(surface) =>
            void runOperator(() =>
              updateSurface.mutateAsync({ sceneId, objectId: selected.id, surface }),
            )
          }
          onSurfaceOperator={(operator) =>
            void runOperator(() =>
              surfaceOperator.mutateAsync({ sceneId, objectId: selected.id, operator }),
            )
          }
          onConvertToMesh={() =>
            void runOperator(() => convertToMesh.mutateAsync({ sceneId, objectId: selected.id }))
          }
        />
      )}
      {sceneId !== null && selected.kind === 'lattice' && selected.lattice && (
        <LatticeProperties
          lattice={selected.lattice}
          onUpdateLattice={(lattice) =>
            void runOperator(() =>
              updateLattice.mutateAsync({ sceneId, objectId: selected.id, lattice }),
            )
          }
          onLatticeOperator={(operator) =>
            void runOperator(() =>
              latticeOperator.mutateAsync({ sceneId, objectId: selected.id, operator }),
            )
          }
        />
      )}
      {sceneId !== null && selected.kind === 'metaball' && selected.metaball && (
        <MetaballProperties
          metaball={selected.metaball}
          familyNote={(() => {
            const family = metaballFamily(document, selected);
            if (!family || family.memberIds.length <= 1) return null;
            return family.basis.id === selected.id
              ? `family basis (${family.memberIds.length} objects)`
              : `family member of ${family.basis.name}`;
          })()}
          onUpdateMetaball={(metaball) =>
            void runOperator(() =>
              updateMetaball.mutateAsync({ sceneId, objectId: selected.id, metaball }),
            )
          }
          onMetaballOperator={(operator) =>
            void runOperator(() =>
              metaballOperator.mutateAsync({ sceneId, objectId: selected.id, operator }),
            )
          }
          onConvertToMesh={() =>
            void runOperator(() => convertToMesh.mutateAsync({ sceneId, objectId: selected.id }))
          }
        />
      )}
      {sceneId !== null && selected.kind === 'text' && selected.text && (
        <TextProperties
          text={selected.text}
          fonts={textFonts.data ?? []}
          curveObjects={document.objects.filter((object) => object.kind === 'curve')}
          onUpdateText={(text) =>
            void runOperator(() => updateText.mutateAsync({ sceneId, objectId: selected.id, text }))
          }
          onConvertToMesh={() =>
            void runOperator(() => convertToMesh.mutateAsync({ sceneId, objectId: selected.id }))
          }
          onConvertToCurve={() =>
            void runOperator(async () => {
              const result = await convertTextToCurve.mutateAsync({
                sceneId,
                objectId: selected.id,
              });
              setSelectedId(result.object.id);
              return result;
            })
          }
        />
      )}
      {sceneId !== null &&
        (selected.kind === 'empty' ||
          selected.kind === 'light' ||
          selected.kind === 'camera' ||
          selected.kind === 'speaker') && (
          <SceneObjectProperties
            object={selected}
            onUpdateEmpty={(empty) =>
              void runOperator(() =>
                updateEmpty.mutateAsync({ sceneId, objectId: selected.id, empty }),
              )
            }
            onUpdateLight={(light) =>
              void runOperator(() =>
                updateLight.mutateAsync({ sceneId, objectId: selected.id, light }),
              )
            }
            onUpdateCamera={(camera) =>
              void runOperator(() =>
                updateCamera.mutateAsync({ sceneId, objectId: selected.id, camera }),
              )
            }
            onUpdateSpeaker={(speaker) =>
              void runOperator(() =>
                updateSpeaker.mutateAsync({ sceneId, objectId: selected.id, speaker }),
              )
            }
          />
        )}
      {sceneId !== null && selected.kind === 'volume' && selected.volume && (
        <VolumeProperties
          volume={selected.volume}
          onUpdateVolume={(volume) =>
            void runOperator(() =>
              updateVolume.mutateAsync({ sceneId, objectId: selected.id, volume }),
            )
          }
          onVolumeOperator={(operator) =>
            void runOperator(() =>
              volumeOperator.mutateAsync({ sceneId, objectId: selected.id, operator }),
            )
          }
          onConvertToMesh={() =>
            void runOperator(() => convertToMesh.mutateAsync({ sceneId, objectId: selected.id }))
          }
        />
      )}
      {sceneId !== null && selected.kind === 'pointCloud' && selected.pointCloud && (
        <PointCloudProperties
          pointCloud={selected.pointCloud}
          onUpdatePointCloud={(pointCloud) =>
            void runOperator(() =>
              updatePointCloud.mutateAsync({ sceneId, objectId: selected.id, pointCloud }),
            )
          }
          onPointCloudOperator={(operator) =>
            void runOperator(() =>
              pointCloudOperator.mutateAsync({ sceneId, objectId: selected.id, operator }),
            )
          }
          onConvertToMesh={() =>
            void runOperator(() => convertToMesh.mutateAsync({ sceneId, objectId: selected.id }))
          }
        />
      )}
      {sceneId !== null && (
        <ModifierConstraintStack
          object={selected}
          objects={document.objects}
          geometryNodeGroups={document.geometryNodeGroups ?? []}
          onAddModifier={(type) =>
            void runOperator(() =>
              addModifier.mutateAsync({ sceneId, objectId: selected.id, type }),
            )
          }
          onUpdateModifier={(modifier) =>
            void runOperator(() =>
              updateModifier.mutateAsync({ sceneId, objectId: selected.id, modifier }),
            )
          }
          onRemoveModifier={(modifierId) =>
            void runOperator(() =>
              removeModifier.mutateAsync({ sceneId, objectId: selected.id, modifierId }),
            )
          }
          onMoveModifier={(modifierId, direction) =>
            void runOperator(() =>
              moveModifier.mutateAsync({
                sceneId,
                objectId: selected.id,
                modifierId,
                direction,
              }),
            )
          }
          onDuplicateModifier={(modifierId) =>
            void runOperator(() =>
              duplicateModifier.mutateAsync({ sceneId, objectId: selected.id, modifierId }),
            )
          }
          onApplyModifier={(modifierId) =>
            void runOperator(() =>
              applyModifier.mutateAsync({ sceneId, objectId: selected.id, modifierId }),
            )
          }
          onAddConstraint={(type) =>
            void runOperator(() =>
              addConstraint.mutateAsync({ sceneId, objectId: selected.id, type }),
            )
          }
          onUpdateConstraint={(constraint) =>
            void runOperator(() =>
              updateConstraint.mutateAsync({ sceneId, objectId: selected.id, constraint }),
            )
          }
          onRemoveConstraint={(constraintId) =>
            void runOperator(() =>
              removeConstraint.mutateAsync({ sceneId, objectId: selected.id, constraintId }),
            )
          }
          onMoveConstraint={(constraintId, direction) =>
            void runOperator(() =>
              moveConstraint.mutateAsync({
                sceneId,
                objectId: selected.id,
                constraintId,
                direction,
              }),
            )
          }
        />
      )}
    </div>
  );
}
