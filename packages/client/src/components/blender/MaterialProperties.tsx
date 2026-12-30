import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ColorPicker } from '@/components/ColorPicker';
import { RequiredMark } from '@/components/FormErrorSummary';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { BakeSettings, BakeType } from '@/lib/blender/baking';
import { hexToLinear } from '@/lib/blender/hex-to-linear';
import type { ImageOperator, PaintSlotOperator } from '@/lib/blender/images';
import { linearToHex } from '@/lib/blender/linear-to-hex';
import { materialLibrary } from '@/lib/blender/material-library';
import { materialPreviewSvg } from '@/lib/blender/material-preview-svg';
import { materialStatistics } from '@/lib/blender/material-statistics';
import type { MaterialOperator, MaterialSlotOperator } from '@/lib/blender/materials';
import type { NodeGroupOperator, NodeGroupOperatorOptions } from '@/lib/blender/node-groups';
import { normalizeMaterials } from '@/lib/blender/normalize-materials';
import type {
  BlenderGeneratedImageType,
  BlenderImage,
  BlenderMaterial,
  BlenderObject,
  BlenderPaintBlendMode,
  BlenderPaintSlot,
  BlenderPrincipledBsdf,
  BlenderSceneDocument,
  Vec3,
} from '@/lib/blender/scene-types';
import { selectFacesBySlot } from '@/lib/blender/select-faces-by-slot';
import type { ShaderNodeOperator, ShaderNodeOperatorOptions } from '@/lib/blender/shader-nodes';
import { BakeProperties } from './BakeProperties';
import { ImagePaintProperties } from './ImagePaintProperties';
import { ShaderNodeProperties } from './ShaderNodeProperties';

/** Material properties (slice 21, §8): slot list with assign /
 * add / remove / reorder, material data-block picker + library,
 * full Principled BSDF inputs, material settings, preview
 * thumbnail and face assignment. Mutations run server-side
 * through blender.material* (same procedures agents use). */
interface Props {
  document: BlenderSceneDocument;
  object: BlenderObject;
  selectedFaces: number[];
  onCreate: (libraryName?: string) => void;
  onUpdate: (
    materialId: string,
    patch: Partial<BlenderMaterial>,
    principled?: Partial<BlenderPrincipledBsdf>,
  ) => void;
  onOperator: (operator: MaterialOperator, materialId?: string) => void;
  onSlot: (operator: MaterialSlotOperator, slotIndex: number, materialId?: string | null) => void;
  onAssignFaces: (slotIndex: number, faces?: number[]) => void;
  onSelectFaces: (faces: number[]) => void;
  onNodeOperator: (
    materialId: string,
    operator: ShaderNodeOperator,
    options?: ShaderNodeOperatorOptions,
  ) => void;
  onGroupOperator: (operator: NodeGroupOperator, options?: NodeGroupOperatorOptions) => void;
  onImageCreate: (generatedType: BlenderGeneratedImageType) => void;
  onImageUpload: (name: string, dataBase64: string) => void;
  onImageUpdate: (imageId: string, patch: Partial<BlenderImage>) => void;
  onImageOperator: (operator: ImageOperator, imageId?: string) => void;
  onPaintSlot: (
    materialId: string,
    operator: PaintSlotOperator,
    index?: number,
    slot?: Partial<BlenderPaintSlot>,
  ) => void;
  onBake: (settings: BakeSettings, imageId?: string) => void;
  onBakeAll: (types: BakeType[], settings: BakeSettings) => void;
  onPaintStroke: (
    materialId: string,
    stroke: {
      points: Array<[number, number]>;
      color: Vec3;
      radius: number;
      strength: number;
      blendMode: BlenderPaintBlendMode;
      falloff: number;
    },
  ) => void;
}

const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';

function Slider(props: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="block text-xs text-muted-foreground">
      <span className="flex justify-between">
        <span>{props.label}</span>
        <span>{Number(props.value.toFixed(3))}</span>
      </span>
      <input
        id={id}
        type="range"
        className="w-full"
        min={props.min ?? 0}
        max={props.max ?? 1}
        step={props.step ?? 0.01}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
    </label>
  );
}

function ColorField(props: { label: string; value: Vec3; onChange: (value: Vec3) => void }) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex items-center justify-between text-xs text-muted-foreground">
      {props.label}
      <ColorPicker
        compact
        id={id}
        value={linearToHex(props.value)}
        onChange={(value) => props.onChange(hexToLinear(value))}
      />
    </label>
  );
}

export function MaterialProperties({
  document,
  object,
  selectedFaces,
  onCreate,
  onUpdate,
  onOperator,
  onSlot,
  onAssignFaces,
  onSelectFaces,
  onNodeOperator,
  onGroupOperator,
  onImageCreate,
  onImageUpload,
  onImageUpdate,
  onImageOperator,
  onPaintSlot,
  onPaintStroke,
  onBake,
  onBakeAll,
}: Props) {
  const { t } = useTranslation();
  const [libraryName, setLibraryName] = useState('');
  const [libraryError, setLibraryError] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const libraryId = useId();
  const materials = normalizeMaterials(document);
  const slots = object.materialSlots ?? [];
  const activeIndex = Math.min(object.activeMaterialSlot ?? 0, Math.max(0, slots.length - 1));
  const activeSlot = slots[activeIndex];
  const material = materials.find((m) => m.id === activeSlot?.materialId) ?? null;
  const statistics = materialStatistics(document);
  const users = material ? (statistics.materials.find((m) => m.id === material.id)?.users ?? 0) : 0;
  const setPrincipled = (patch: Partial<BlenderPrincipledBsdf>) => {
    if (material) onUpdate(material.id, {}, patch);
  };
  const setMaterial = (patch: Partial<BlenderMaterial>) => {
    if (material) onUpdate(material.id, patch);
  };

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium">Material</h3>
      <div className="space-y-1">
        {slots.length === 0 && (
          <p className="text-xs text-muted-foreground">
            No material slots. Add one to shade this object.
          </p>
        )}
        {slots.map((slot, index) => {
          const slotMaterial = materials.find((m) => m.id === slot.materialId);
          const faceCount = selectFacesBySlot(object, index).length;
          return (
            <div
              key={`${slot.link}-${slot.materialId ?? 'empty'}-${faceCount}-${slots.length}`}
              className={`flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs ${
                index === activeIndex ? 'border-primary' : 'border-border'
              }`}
            >
              <Button
                variant="plain"
                size="none"
                type="button"
                className="min-w-0 flex-1 truncate text-start"
                onClick={() => onSlot('setActive', index)}
              >
                <span
                  className="me-1 inline-block h-3 w-3 rounded-sm align-middle"
                  style={{ background: slotMaterial?.viewportColor ?? 'transparent' }}
                />
                {slotMaterial?.name ?? '(empty slot)'}
                <span className="text-muted-foreground"> · {faceCount} faces</span>
              </Button>
              <Button size="sm" variant="ghost" onClick={() => onSlot('moveUp', index)}>
                ↑
              </Button>
              <Button size="sm" variant="ghost" onClick={() => onSlot('moveDown', index)}>
                ↓
              </Button>
              <Button size="sm" variant="ghost" onClick={() => onSlot('remove', index)}>
                −
              </Button>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="outline" onClick={() => onSlot('add', slots.length)}>
          + Slot
        </Button>
        <Button size="sm" variant="outline" onClick={() => onCreate()}>
          New material
        </Button>
        <Button size="sm" variant="outline" onClick={() => onOperator('purgeUnused')}>
          Purge unused
        </Button>
      </div>
      <label htmlFor={libraryId} className="block text-xs text-muted-foreground">
        Material library
        <RequiredMark />
        <span className="flex gap-1">
          <select
            id={libraryId}
            className={selectClass}
            aria-required
            aria-invalid={libraryError ? true : undefined}
            value={libraryName}
            onChange={(e) => {
              setLibraryName(e.target.value);
              setLibraryError('');
            }}
          >
            <option value="">Choose a preset…</option>
            {materialLibrary().map((entry) => (
              <option key={entry.name} value={entry.name}>
                {entry.category} · {entry.name}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              if (!libraryName) {
                setLibraryError(t('materialPresetRequired'));
                globalThis.document.getElementById(libraryId)?.focus();
                return;
              }
              onCreate(libraryName);
            }}
          >
            Add
          </Button>
        </span>
        {libraryError ? (
          <span role="alert" className="block text-destructive">
            {libraryError}
          </span>
        ) : null}
      </label>

      {activeSlot && (
        <label className="block text-xs text-muted-foreground" htmlFor="material-picker">
          Slot material
          <select
            id="material-picker"
            className={selectClass}
            value={activeSlot.materialId ?? ''}
            onChange={(e) => onSlot('assignMaterial', activeIndex, e.target.value || null)}
          >
            <option value="">(none)</option>
            {materials.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
                {entry.fakeUser ? ' (fake user)' : ''}
              </option>
            ))}
          </select>
        </label>
      )}

      {material && (
        <>
          <div className="flex items-start gap-2">
            <img
              alt={`${material.name} preview`}
              className="h-20 w-20 rounded-md border border-border"
              src={`data:image/svg+xml;utf8,${encodeURIComponent(materialPreviewSvg(material))}`}
            />
            <div className="min-w-0 flex-1 space-y-1">
              <Input
                aria-label="Material name"
                value={material.name}
                onChange={(e) => setMaterial({ name: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                {users} user{users === 1 ? '' : 's'} ·{' '}
                {material.useNodes ? 'node tree' : 'no nodes'}
              </p>
              <div className="flex flex-wrap gap-1">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onOperator('duplicate', material.id)}
                >
                  Duplicate
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={users <= 1}
                  onClick={() => onOperator('makeSingleUser', material.id)}
                >
                  Single user
                </Button>
                <Button
                  size="sm"
                  variant={material.fakeUser ? 'default' : 'outline'}
                  onClick={() => onOperator('toggleFakeUser', material.id)}
                >
                  Fake user
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onOperator('delete', material.id)}
                >
                  Delete
                </Button>
              </div>
            </div>
          </div>

          <h4 className="text-xs font-medium">Principled BSDF</h4>
          <ColorField
            label="Base colour"
            value={material.principled.baseColor}
            onChange={(baseColor) => setPrincipled({ baseColor })}
          />
          <Slider
            label="Metallic"
            value={material.principled.metallic}
            onChange={(metallic) => setPrincipled({ metallic })}
          />
          <Slider
            label="Roughness"
            value={material.principled.roughness}
            onChange={(roughness) => setPrincipled({ roughness })}
          />
          <Slider
            label="IOR"
            value={material.principled.ior}
            min={1}
            max={3}
            step={0.01}
            onChange={(ior) => setPrincipled({ ior })}
          />
          <Slider
            label="Alpha"
            value={material.principled.alpha}
            onChange={(alpha) => setPrincipled({ alpha })}
          />
          <Slider
            label="Transmission"
            value={material.principled.transmissionWeight}
            onChange={(transmissionWeight) => setPrincipled({ transmissionWeight })}
          />
          <ColorField
            label="Emission"
            value={material.principled.emissionColor}
            onChange={(emissionColor) => setPrincipled({ emissionColor })}
          />
          <Slider
            label="Emission strength"
            value={material.principled.emissionStrength}
            max={10}
            step={0.1}
            onChange={(emissionStrength) => setPrincipled({ emissionStrength })}
          />

          <Button size="sm" variant="ghost" onClick={() => setShowAdvanced(!showAdvanced)}>
            {showAdvanced ? 'Hide' : 'Show'} all Principled inputs
          </Button>
          {showAdvanced && (
            <div className="space-y-1">
              <Slider
                label="Weight"
                value={material.principled.weight}
                onChange={(weight) => setPrincipled({ weight })}
              />
              <Slider
                label="Diffuse roughness"
                value={material.principled.diffuseRoughness}
                onChange={(diffuseRoughness) => setPrincipled({ diffuseRoughness })}
              />
              <Slider
                label="Subsurface weight"
                value={material.principled.subsurfaceWeight}
                onChange={(subsurfaceWeight) => setPrincipled({ subsurfaceWeight })}
              />
              <ColorField
                label="Subsurface radius"
                value={material.principled.subsurfaceRadius.map((v) => Math.min(1, v)) as Vec3}
                onChange={(subsurfaceRadius) => setPrincipled({ subsurfaceRadius })}
              />
              <Slider
                label="Subsurface scale"
                value={material.principled.subsurfaceScale}
                max={1}
                step={0.005}
                onChange={(subsurfaceScale) => setPrincipled({ subsurfaceScale })}
              />
              <Slider
                label="Subsurface anisotropy"
                value={material.principled.subsurfaceAnisotropy}
                min={-1}
                onChange={(subsurfaceAnisotropy) => setPrincipled({ subsurfaceAnisotropy })}
              />
              <Slider
                label="Specular IOR level"
                value={material.principled.specularIorLevel}
                onChange={(specularIorLevel) => setPrincipled({ specularIorLevel })}
              />
              <ColorField
                label="Specular tint"
                value={material.principled.specularTint}
                onChange={(specularTint) => setPrincipled({ specularTint })}
              />
              <Slider
                label="Anisotropic"
                value={material.principled.anisotropic}
                onChange={(anisotropic) => setPrincipled({ anisotropic })}
              />
              <Slider
                label="Anisotropic rotation"
                value={material.principled.anisotropicRotation}
                onChange={(anisotropicRotation) => setPrincipled({ anisotropicRotation })}
              />
              <Slider
                label="Coat weight"
                value={material.principled.coatWeight}
                onChange={(coatWeight) => setPrincipled({ coatWeight })}
              />
              <Slider
                label="Coat roughness"
                value={material.principled.coatRoughness}
                onChange={(coatRoughness) => setPrincipled({ coatRoughness })}
              />
              <ColorField
                label="Coat tint"
                value={material.principled.coatTint}
                onChange={(coatTint) => setPrincipled({ coatTint })}
              />
              <Slider
                label="Sheen weight"
                value={material.principled.sheenWeight}
                onChange={(sheenWeight) => setPrincipled({ sheenWeight })}
              />
              <Slider
                label="Sheen roughness"
                value={material.principled.sheenRoughness}
                onChange={(sheenRoughness) => setPrincipled({ sheenRoughness })}
              />
              <ColorField
                label="Sheen tint"
                value={material.principled.sheenTint}
                onChange={(sheenTint) => setPrincipled({ sheenTint })}
              />
              <Slider
                label="Thin film thickness (nm)"
                value={material.principled.thinFilmThickness}
                max={1000}
                step={5}
                onChange={(thinFilmThickness) => setPrincipled({ thinFilmThickness })}
              />
              <Slider
                label="Thin film IOR"
                value={material.principled.thinFilmIor}
                min={1}
                max={3}
                onChange={(thinFilmIor) => setPrincipled({ thinFilmIor })}
              />
            </div>
          )}

          <h4 className="text-xs font-medium">Settings</h4>
          <div className="grid grid-cols-2 gap-1">
            <label className="text-xs text-muted-foreground" htmlFor="material-blend">
              Blend mode
              <select
                id="material-blend"
                className={selectClass}
                value={material.blendMode}
                onChange={(e) =>
                  setMaterial({ blendMode: e.target.value as BlenderMaterial['blendMode'] })
                }
              >
                <option value="opaque">Opaque</option>
                <option value="alphaClip">Alpha clip</option>
                <option value="alphaBlend">Alpha blend</option>
                <option value="alphaHashed">Alpha hashed</option>
              </select>
            </label>
            <label className="text-xs text-muted-foreground" htmlFor="material-shadow">
              Shadow mode
              <select
                id="material-shadow"
                className={selectClass}
                value={material.shadowMode}
                onChange={(e) =>
                  setMaterial({ shadowMode: e.target.value as BlenderMaterial['shadowMode'] })
                }
              >
                <option value="opaque">Opaque</option>
                <option value="alphaClip">Alpha clip</option>
                <option value="alphaBlend">Alpha blend</option>
                <option value="none">None</option>
              </select>
            </label>
            <label className="text-xs text-muted-foreground" htmlFor="material-displacement">
              Displacement
              <select
                id="material-displacement"
                className={selectClass}
                value={material.displacementMethod}
                onChange={(e) =>
                  setMaterial({
                    displacementMethod: e.target.value as BlenderMaterial['displacementMethod'],
                  })
                }
              >
                <option value="bump">Bump only</option>
                <option value="displacement">Displacement only</option>
                <option value="both">Both</option>
              </select>
            </label>
            <label className="text-xs text-muted-foreground" htmlFor="material-preview">
              Preview
              <select
                id="material-preview"
                className={selectClass}
                value={material.preview}
                onChange={(e) =>
                  setMaterial({ preview: e.target.value as BlenderMaterial['preview'] })
                }
              >
                <option value="sphere">Sphere</option>
                <option value="cube">Cube</option>
                <option value="hair">Hair</option>
                <option value="cloth">Cloth</option>
              </select>
            </label>
          </div>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={material.backfaceCulling}
              onChange={(e) => setMaterial({ backfaceCulling: e.target.checked })}
            />
            Backface culling
          </label>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={material.transparentShadow}
              onChange={(e) => setMaterial({ transparentShadow: e.target.checked })}
            />
            Transparent shadow
          </label>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={material.useNodes}
              onChange={(e) => setMaterial({ useNodes: e.target.checked })}
            />
            Use nodes
          </label>
          <Slider
            label="Pass index"
            value={material.passIndex}
            max={100}
            step={1}
            onChange={(passIndex) => setMaterial({ passIndex })}
          />
          <Slider
            label="Line art alpha"
            value={material.lineArtAlpha}
            onChange={(lineArtAlpha) => setMaterial({ lineArtAlpha })}
          />
          <label
            className="flex items-center justify-between text-xs text-muted-foreground"
            htmlFor="material-viewport-color"
          >
            Viewport colour
            <ColorPicker
              compact
              id="material-viewport-color"
              value={material.viewportColor}
              onChange={(value) => setMaterial({ viewportColor: value })}
            />
          </label>
          <ShaderNodeProperties
            document={document}
            material={material}
            images={document.images ?? []}
            onOperator={(operator, options) => onNodeOperator(material.id, operator, options)}
            onGroupOperator={onGroupOperator}
          />
          <ImagePaintProperties
            document={document}
            material={material}
            onImageCreate={onImageCreate}
            onImageUpload={onImageUpload}
            onImageUpdate={onImageUpdate}
            onImageOperator={onImageOperator}
            onPaintSlot={(operator, index, slot) => onPaintSlot(material.id, operator, index, slot)}
            onPaintStroke={(stroke) => onPaintStroke(material.id, stroke)}
          />
          <BakeProperties
            document={document}
            object={object}
            onBake={onBake}
            onBakeAll={onBakeAll}
          />
        </>
      )}

      {slots.length > 0 && (
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="outline" onClick={() => onAssignFaces(activeIndex)}>
            Assign all faces
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={selectedFaces.length === 0}
            onClick={() => onAssignFaces(activeIndex, selectedFaces)}
          >
            Assign selected ({selectedFaces.length})
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onSelectFaces(selectFacesBySlot(object, activeIndex))}
          >
            Select by material
          </Button>
        </div>
      )}
    </div>
  );
}
