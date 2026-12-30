import { Plus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { ColorPicker } from '@/components/ColorPicker';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { allAppearances } from '@/lib/cad/all-appearances';
import { allMaterials } from '@/lib/cad/all-materials';
import { bodyMaterial } from '@/lib/cad/body-material';
import { calibrateCanvas } from '@/lib/cad/calibrate-canvas';
import { copyAppearanceToCustom } from '@/lib/cad/copy-appearance-to-custom';
import { copyMaterialToCustom } from '@/lib/cad/copy-material-to-custom';
import { findAppearance } from '@/lib/cad/find-appearance';
import { massGrams } from '@/lib/cad/mass-grams';
import { normalizeAppearance } from '@/lib/cad/normalize-appearance';
import { normalizeMaterial } from '@/lib/cad/normalize-material';
import { resolveAppearance } from '@/lib/cad/resolve-appearance';
import type { CadAppearance, CadDesign, CadPhysicalMaterial } from '@/lib/cad-types';

/**
 * Materials & appearance sidebar section (Fusion parity §10):
 * physical material assignment per body/component with live mass,
 * custom material/appearance copies with property editors, face
 * appearance overrides, appearance-follows-material sync, decals and
 * reference canvases with two-point calibration. Edits go through
 * the document; the viewport renders the same resolved appearance
 * agents get from `cad.resolveAppearance`.
 */

let counter = 0;
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${counter++}`;
const selectClass = 'h-7 w-full rounded-md border border-border bg-background px-1 text-xs';

function grouped<T extends { category: string }>(entries: T[]): Array<[string, T[]]> {
  const groups = new Map<string, T[]>();
  for (const entry of entries) {
    groups.set(entry.category, [...(groups.get(entry.category) ?? []), entry]);
  }
  return [...groups.entries()];
}

function Slider({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-xs text-muted-foreground">
      <span className="w-24 shrink-0">{label}</span>
      <input
        type="range"
        aria-label={label}
        className="min-w-0 flex-1"
        min={0}
        max={1}
        step={0.01}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <span className="w-8 text-end">{value.toFixed(2)}</span>
    </label>
  );
}

export function MaterialsSection({
  design,
  volumeMm3,
  onChange,
  onNotice,
}: {
  design: CadDesign;
  volumeMm3: number | null;
  onChange: (design: CadDesign) => void;
  onNotice: (message: string) => void;
}) {
  const [faceIndex, setFaceIndex] = useState(0);
  const [calibration, setCalibration] = useState({ from: 0.2, to: 0.8, distance: 50 });
  const decalFileRef = useRef<HTMLInputElement>(null);
  const canvasFileRef = useRef<HTMLInputElement>(null);
  const materials = allMaterials(design);
  const appearances = allAppearances(design);
  const material = bodyMaterial(design);
  const appearance = resolveAppearance(design);
  const mass = volumeMm3 === null ? null : massGrams(volumeMm3, material);
  const components = design.components ?? [];
  const decals = design.decals ?? [];
  const canvases = design.canvases ?? [];
  const faceOverrides = Object.entries(design.faceAppearanceIds ?? {});

  const editCustomMaterial = (patch: Partial<CadPhysicalMaterial>) => {
    if (!material?.custom) return;
    onChange({
      ...design,
      customMaterials: (design.customMaterials ?? []).map((entry) =>
        entry.id === material.id ? normalizeMaterial({ ...entry, ...patch }) : entry,
      ),
    });
  };

  const editAppearance = (patch: Partial<CadAppearance>) => {
    // Editing a library appearance first copies it to a custom, so
    // library entries are never mutated (Fusion behaviour).
    const base = appearance.custom
      ? design
      : copyAppearanceToCustom(design, appearance.id, uid('appearance'));
    const targetId = base.bodyAppearanceId;
    onChange({
      ...base,
      customAppearances: (base.customAppearances ?? []).map((entry) =>
        entry.id === targetId ? normalizeAppearance({ ...entry, ...patch }) : entry,
      ),
    });
  };

  const readImage = (file: File, done: (dataUrl: string) => void) => {
    if (file.size > 1_500_000) {
      onNotice('Image too large (max 1.5 MB)');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-3">
      <div>
        <div className="mb-1 flex items-center justify-between text-xs font-medium text-muted-foreground">
          <span>Physical material</span>
          {material && !material.custom && (
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1 text-xs"
              onClick={() => onChange(copyMaterialToCustom(design, material.id, uid('material')))}
            >
              Copy to custom
            </Button>
          )}
        </div>
        <select
          aria-label="Body material"
          className={selectClass}
          value={design.bodyMaterialId ?? ''}
          onChange={(event) =>
            onChange({ ...design, bodyMaterialId: event.target.value || undefined })
          }
        >
          <option value="">No material</option>
          {grouped(materials).map(([category, entries]) => (
            <optgroup key={category} label={category}>
              {entries.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        {material && (
          <div className="mt-1 space-y-0.5 text-xs text-muted-foreground">
            <div>
              Density {material.density} g/cm³ · Yield {material.yieldStrength} MPa · Ultimate{' '}
              {material.ultimateStrength} MPa
            </div>
            <div>
              E {material.youngsModulus} GPa · ν {material.poissonRatio} · k{' '}
              {material.thermalConductivity} W/(m·K) · α {material.thermalExpansion} µm/(m·K)
            </div>
            {mass !== null && (
              <div className="font-medium text-foreground">
                Mass: {mass >= 1000 ? `${(mass / 1000).toFixed(3)} kg` : `${mass.toFixed(2)} g`}
              </div>
            )}
          </div>
        )}
        {material?.custom && (
          <div className="mt-1 grid grid-cols-3 gap-1">
            {(
              [
                ['Density', 'density'],
                ['Yield MPa', 'yieldStrength'],
                ['E GPa', 'youngsModulus'],
              ] as const
            ).map(([label, field]) => (
              <label
                key={field}
                htmlFor={`cad-material-${field}`}
                className="text-xs text-muted-foreground"
              >
                {label}
                <NumericInput
                  id={`cad-material-${field}`}
                  aria-label={label}
                  step={0.01}
                  className="h-7 text-xs"
                  value={material[field]}
                  onChange={(value) => editCustomMaterial({ [field]: value })}
                />
              </label>
            ))}
          </div>
        )}
        {components.length > 0 && (
          <ul className="mt-1 space-y-1">
            {components.map((instance) => (
              <li key={instance.id} className="flex items-center gap-1 text-xs">
                <span className="min-w-0 flex-1 truncate">{instance.name}</span>
                <select
                  aria-label={`Material for ${instance.name}`}
                  className="h-7 w-36 rounded-md border border-border bg-background px-1 text-xs"
                  value={design.componentMaterialIds?.[instance.id] ?? ''}
                  onChange={(event) =>
                    onChange({
                      ...design,
                      componentMaterialIds: {
                        ...design.componentMaterialIds,
                        [instance.id]: event.target.value,
                      },
                    })
                  }
                >
                  <option value="">(body material)</option>
                  {materials.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.name}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <div className="mb-1 text-xs font-medium text-muted-foreground">Appearance</div>
        <select
          aria-label="Body appearance"
          className={selectClass}
          value={design.appearanceFollowsMaterial ? '' : (design.bodyAppearanceId ?? '')}
          onChange={(event) =>
            onChange({
              ...design,
              bodyAppearanceId: event.target.value || undefined,
              appearanceFollowsMaterial: false,
            })
          }
        >
          <option value="">Default</option>
          {grouped(appearances).map(([category, entries]) => (
            <optgroup key={category} label={category}>
              {entries.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <label className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={design.appearanceFollowsMaterial ?? false}
            onChange={(event) =>
              onChange({ ...design, appearanceFollowsMaterial: event.target.checked })
            }
          />
          Appearance follows physical material
        </label>
        <div className="mt-1 flex items-center gap-2">
          <ColorPicker
            compact
            label="Appearance colour"
            value={appearance.color}
            onChange={(value) => editAppearance({ color: value })}
          />
          <span className="text-xs text-muted-foreground">
            {appearance.name} {appearance.color}
          </span>
        </div>
        <Slider
          label="Roughness"
          value={appearance.roughness}
          onChange={(roughness) => editAppearance({ roughness })}
        />
        <Slider
          label="Metalness"
          value={appearance.metalness}
          onChange={(metalness) => editAppearance({ metalness })}
        />
        <Slider
          label="Reflectivity"
          value={appearance.reflectivity}
          onChange={(reflectivity) => editAppearance({ reflectivity })}
        />
        <div className="mt-1 grid grid-cols-3 gap-1">
          <label htmlFor="cad-texture-scale" className="text-xs text-muted-foreground">
            Texture scale
            <NumericInput
              id="cad-texture-scale"
              aria-label="Texture scale"
              step={0.01}
              className="h-7 text-xs"
              value={appearance.texture?.scale ?? 1}
              onChange={(scale) =>
                editAppearance({
                  texture: {
                    image: appearance.texture?.image ?? 'procedural:weave',
                    scale,
                    rotation: appearance.texture?.rotation ?? 0,
                    bumpScale: appearance.texture?.bumpScale,
                  },
                })
              }
            />
          </label>
          <label htmlFor="cad-texture-rotation" className="text-xs text-muted-foreground">
            Rotation °
            <NumericInput
              id="cad-texture-rotation"
              aria-label="Texture rotation"
              step={0.01}
              className="h-7 text-xs"
              value={appearance.texture?.rotation ?? 0}
              onChange={(rotation) =>
                editAppearance({
                  texture: {
                    image: appearance.texture?.image ?? 'procedural:weave',
                    scale: appearance.texture?.scale ?? 1,
                    rotation,
                    bumpScale: appearance.texture?.bumpScale,
                  },
                })
              }
            />
          </label>
          <label htmlFor="cad-bump-scale" className="text-xs text-muted-foreground">
            Bump
            <NumericInput
              id="cad-bump-scale"
              aria-label="Bump scale"
              step={0.01}
              className="h-7 text-xs"
              value={appearance.texture?.bumpScale ?? 0}
              onChange={(bumpScale) =>
                editAppearance({
                  texture: {
                    image: appearance.texture?.image ?? 'procedural:weave',
                    scale: appearance.texture?.scale ?? 1,
                    rotation: appearance.texture?.rotation ?? 0,
                    bumpScale,
                  },
                })
              }
            />
          </label>
        </div>
        <div className="mt-2 flex items-center gap-1">
          <NumericInput
            id="cad-face-index"
            aria-label="Face index"
            className="h-7 w-20 text-xs"
            min={0}
            step={1}
            value={faceIndex}
            onChange={setFaceIndex}
          />
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1 text-xs"
            onClick={() =>
              onChange({
                ...design,
                faceAppearanceIds: {
                  ...design.faceAppearanceIds,
                  [faceIndex]: appearance.id,
                },
              })
            }
          >
            Apply to face
          </Button>
        </div>
        {faceOverrides.length > 0 && (
          <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
            {faceOverrides.map(([face, appearanceId]) => (
              <li key={face} className="flex items-center gap-1">
                <span className="min-w-0 flex-1 truncate">
                  Face {face}: {findAppearance(design, appearanceId)?.name ?? appearanceId}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 px-1"
                  aria-label={`Clear face ${face} override`}
                  onClick={() => {
                    const next = { ...design.faceAppearanceIds };
                    delete next[face];
                    onChange({ ...design, faceAppearanceIds: next });
                  }}
                >
                  <Trash2 className="size-3" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between text-xs font-medium text-muted-foreground">
          <span>Decals</span>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-1 text-xs"
            onClick={() => decalFileRef.current?.click()}
          >
            <Plus className="size-3" /> Add
          </Button>
          <input
            ref={decalFileRef}
            type="file"
            accept="image/*"
            className="hidden"
            aria-label="Decal image"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              readImage(file, (image) =>
                onChange({
                  ...design,
                  decals: [
                    ...decals,
                    {
                      id: uid('decal'),
                      name: file.name,
                      image,
                      position: [0, 0, 10.1],
                      normal: [0, 0, 1],
                      scale: 20,
                      rotation: 0,
                      opacity: 1,
                    },
                  ],
                }),
              );
              event.target.value = '';
            }}
          />
        </div>
        <ul className="space-y-1">
          {decals.map((decal) => (
            <li key={decal.id} className="flex items-center gap-1 text-xs">
              <span className="min-w-0 flex-1 truncate">{decal.name}</span>
              <NumericInput
                id={`cad-decal-${decal.id}-width`}
                aria-label={`Decal ${decal.name} width mm`}
                step={0.01}
                className="h-7 w-16 text-xs"
                value={decal.scale}
                onChange={(scale) =>
                  onChange({
                    ...design,
                    decals: decals.map((entry) =>
                      entry.id === decal.id ? { ...entry, scale } : entry,
                    ),
                  })
                }
              />
              <Button
                size="sm"
                variant="ghost"
                className="h-6 px-1"
                aria-label={`Delete decal ${decal.name}`}
                onClick={() =>
                  onChange({ ...design, decals: decals.filter((e) => e.id !== decal.id) })
                }
              >
                <Trash2 className="size-3" />
              </Button>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between text-xs font-medium text-muted-foreground">
          <span>Reference canvases</span>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-1 text-xs"
            onClick={() => canvasFileRef.current?.click()}
          >
            <Plus className="size-3" /> Add
          </Button>
          <input
            ref={canvasFileRef}
            type="file"
            accept="image/*"
            className="hidden"
            aria-label="Canvas image"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              readImage(file, (image) =>
                onChange({
                  ...design,
                  canvases: [
                    ...canvases,
                    {
                      id: uid('canvas'),
                      name: file.name,
                      image,
                      plane: 'XY',
                      origin: [0, 0, 0],
                      width: 100,
                      opacity: 0.5,
                      visible: true,
                    },
                  ],
                }),
              );
              event.target.value = '';
            }}
          />
        </div>
        <ul className="space-y-1">
          {canvases.map((canvas) => (
            <li key={canvas.id} className="space-y-1 text-xs">
              <div className="flex items-center gap-1">
                <span className="min-w-0 flex-1 truncate">
                  {canvas.name} · {canvas.plane} · {canvas.width.toFixed(1)} mm
                </span>
                <select
                  aria-label={`Canvas ${canvas.name} plane`}
                  className="h-7 rounded-md border border-border bg-background px-1 text-xs"
                  value={canvas.plane}
                  onChange={(event) =>
                    onChange({
                      ...design,
                      canvases: canvases.map((entry) =>
                        entry.id === canvas.id
                          ? { ...entry, plane: event.target.value as typeof canvas.plane }
                          : entry,
                      ),
                    })
                  }
                >
                  <option value="XY">XY</option>
                  <option value="XZ">XZ</option>
                  <option value="YZ">YZ</option>
                </select>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 px-1"
                  aria-label={`Delete canvas ${canvas.name}`}
                  onClick={() =>
                    onChange({
                      ...design,
                      canvases: canvases.filter((entry) => entry.id !== canvas.id),
                    })
                  }
                >
                  <Trash2 className="size-3" />
                </Button>
              </div>
              <div className="flex items-center gap-1">
                {(
                  [
                    ['from', 'From', { step: 0.01 }],
                    ['to', 'To', { step: 0.01 }],
                    ['distance', 'mm', { min: 0, step: 1, unit: 'mm' }],
                  ] as const
                ).map(([field, label, bounds]) => (
                  <NumericInput
                    key={field}
                    id={`cad-calibration-${field}`}
                    aria-label={`Calibration ${label}`}
                    placeholder={label}
                    className="h-7 min-w-0 flex-1 text-xs"
                    {...bounds}
                    value={calibration[field]}
                    onChange={(value) => setCalibration({ ...calibration, [field]: value })}
                  />
                ))}
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 shrink-0 px-1 text-xs"
                  onClick={() => {
                    try {
                      const calibrated = calibrateCanvas(
                        canvas,
                        calibration.from,
                        calibration.to,
                        calibration.distance,
                      );
                      onChange({
                        ...design,
                        canvases: canvases.map((entry) =>
                          entry.id === canvas.id ? calibrated : entry,
                        ),
                      });
                    } catch (error) {
                      onNotice(error instanceof Error ? error.message : 'Calibration failed');
                    }
                  }}
                >
                  Calibrate
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
