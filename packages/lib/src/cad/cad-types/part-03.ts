/** Part 3 of 4 — split from ../cad-types.ts; entry re-exports all parts. */

import type {
  CadBaseFeature,
  CadCapturedPosition,
  CadConfiguration,
  CadFeature,
  CadFeatureGroup,
  CadParameter,
  CadReferenceGeometry,
  CadSheetMetalRule,
} from '@dockflow/lib/cad/cad-types/part-02';
import type {
  CadCamOperationTemplate,
  CadCamSetup,
  CadCamTool,
  CadGenerativeStudy,
} from '@dockflow/lib/cad/cad-types/part-04';
import type { CadCustomisation } from '@dockflow/lib/cad/customisation-types';
import type { CadDrawing } from '@dockflow/lib/cad/drawing-types';
import type { CadElectronicsLink } from '@dockflow/lib/cad/electronics-types';
import type {
  CadRenderGalleryEntry,
  CadRenderScene,
  CadStoryboard,
} from '@dockflow/lib/cad/render-types';
import type { CadViewportState } from '@dockflow/lib/cad/viewport-types';

/**
 * Physical material (parity §10). Density g/cm³, strengths MPa,
 * Young's modulus GPa, thermal conductivity W/(m·K), expansion
 * µm/(m·K). `appearanceId` is the synced appearance used when the
 * design's appearance-follows-material option is on.
 */
export interface CadPhysicalMaterial {
  id: string;
  name: string;
  category: string;
  density: number;
  yieldStrength: number;
  ultimateStrength: number;
  youngsModulus: number;
  poissonRatio: number;
  thermalConductivity: number;
  thermalExpansion: number;
  specificHeat?: number | undefined;
  appearanceId?: string | undefined;
  custom?: boolean | undefined;
}

/** Surface appearance (parity §10): PBR colour/roughness/metalness. */
export interface CadAppearance {
  id: string;
  name: string;
  category: string;
  /** sRGB hex `#rrggbb`. */
  color: string;
  roughness: number;
  metalness: number;
  reflectivity: number;
  opacity?: number | undefined;
  texture?:
    | {
        /** Image name or data URL (bounded by the document size cap). */
        image: string;
        /** Texture repeat scale (1 = one tile per 100 mm). */
        scale: number;
        rotation: number;
        bumpScale?: number | undefined;
      }
    | undefined;
  custom?: boolean | undefined;
}

/** Decal image placed on a face (parity §10). */
export interface CadDecal {
  id: string;
  name: string;
  image: string;
  /** Mesh triangle/face index the decal is anchored to, if picked. */
  faceIndex?: number | undefined;
  position: [number, number, number];
  normal: [number, number, number];
  /** Width in mm; height follows the image aspect in the viewport. */
  scale: number;
  rotation: number;
  opacity: number;
  /** Continue across adjacent faces (viewport renders one plane). */
  chainFaces?: boolean | undefined;
}

/** Reference-image canvas on a datum plane (parity §10). */
export interface CadCanvas {
  id: string;
  name: string;
  image: string;
  plane: 'XY' | 'XZ' | 'YZ';
  origin: [number, number, number];
  /** Calibrated width in mm. */
  width: number;
  opacity: number;
  visible?: boolean | undefined;
  calibration?:
    | {
        /** Two points in image fractions (0–1 across the width). */
        from: number;
        to: number;
        distanceMm: number;
      }
    | undefined;
  expression?: string | undefined;
  comment?: string | undefined;
}

/**
 * Assembly model (parity §8): component definitions carry their own
 * feature program; instances place a definition in a hierarchy tree
 * (parentId, unlimited depth) with a rigid transform. A definition may
 * instead reference another saved design (`externalDesignId`, resolved
 * server-side at recompute so source edits propagate); with
 * `deriveFeatureIds` only those source features are derived.
 */
export interface CadTransform {
  translation: [number, number, number];
  /** Euler angles in degrees, applied Z then Y then X (R = Rz·Ry·Rx). */
  rotation: [number, number, number];
}

export interface CadComponentDefinition {
  id: string;
  name: string;
  /** Independent component origin (parity §4): applied inside the
   * instance transform, so origin planes/axes need not match root. */
  origin?: CadTransform | undefined;
  features?: CadFeature[] | undefined;
  externalDesignId?: number | undefined;
  deriveFeatureIds?: string[] | undefined;
}

export interface CadComponentInstance {
  id: string;
  name: string;
  definitionId: string;
  parentId?: string | undefined;
  transform: CadTransform;
  grounded?: boolean | undefined;
  suppressed?: boolean | undefined;
  /** Reference/phantom: shown, excluded from BOM and assembly mass. */
  phantom?: boolean | undefined;
  /** Variant chosen at insert-configured time (parity §9). */
  configurationId?: string | undefined;
}

export type CadJointType =
  'rigid' | 'revolute' | 'slider' | 'cylindrical' | 'pin-slot' | 'planar' | 'ball';

export interface CadJointLimit {
  min?: number | undefined;
  max?: number | undefined;
  rest?: number | undefined;
}

/**
 * Joint between two instances. The child world transform becomes
 * parentWorld ∘ motion(values) ∘ offset, where `offset` is the
 * as-built capture of the child's placement. Channels: revolute
 * [angle°], slider [distance], cylindrical [angle°, distance],
 * pin-slot [angle°, slot distance], planar [u, v, angle°],
 * ball [rx°, ry°, rz°], rigid [].
 */
export interface CadJoint {
  id: string;
  name: string;
  type: CadJointType;
  parentInstanceId: string;
  childInstanceId: string;
  origin: [number, number, number];
  axis: [number, number, number];
  slotDirection?: [number, number, number] | undefined;
  offset: CadTransform;
  values: [number, number, number];
  limits?: CadJointLimit[] | undefined;
  stiffness?: number | undefined;
  damping?: number | undefined;
  suppressed?: boolean | undefined;
}

/** Ratio coupling: driven channel 0 = driver channel 0 × ratio + offset. */
export interface CadMotionLink {
  id: string;
  driverJointId: string;
  drivenJointId: string;
  ratio: number;
  offset?: number | undefined;
}

/**
 * Body record (parity §4): one solid/sheet body inside a component.
 * A component holds many bodies; metadata order per component maps
 * to kernel solids in compound order at recompute. Engine in
 * `cad/bodies`.
 */
export interface CadBody {
  id: string;
  name: string;
  /** Owning component instance id; absent = root component. */
  componentId?: string | undefined;
  /** Per-body physical material (§10); falls back to component/body. */
  materialId?: string | undefined;
  appearanceId?: string | undefined;
  visible?: boolean | undefined;
  /** Features that produce this body (conversion moves them). */
  featureIds?: string[] | undefined;
}

/** Rigid group (parity §4): instances that move as one unit. */
export interface CadRigidGroup {
  id: string;
  name: string;
  instanceIds: string[];
}

/** Accessibility preferences (parity §18); engine in `cad/accessibility`. */
export interface CadAccessibilityPrefs {
  announce: boolean;
  highContrastViewport: boolean;
  colourMap: 'viridis' | 'cividis' | 'monochrome';
  motion: 'system' | 'reduced' | 'full';
  largeTargets: boolean;
  /** Sidebar text scale, clamped 1..1.5 by the engine. */
  textScale: number;
}

export interface CadAccessibilityState {
  prefs: CadAccessibilityPrefs;
  designAltText: string;
  /** Component instance id -> alt text. */
  componentAltText: Record<string, string>;
  /** Render gallery entry id -> alt text. */
  renderAltText: Record<string, string>;
}

/** Document metadata (parity §1): properties, project placement,
 * document settings, autosave. Engine in `cad/documents`. */
export type CadDisplayUnit = 'mm' | 'cm' | 'm' | 'in' | 'ft';

export interface CadCustomProperty {
  name: string;
  kind: 'text' | 'number' | 'date' | 'yes-no';
  value: string;
}

export interface CadDocumentSettings {
  displayUnit: CadDisplayUnit;
  fractionalInches: boolean;
  /** Decimal places for displayed lengths, 0..6. */
  precision: number;
  orientation: 'z-up' | 'y-up';
  standard: 'iso' | 'asme';
}

export interface CadDocumentMeta {
  partNumber: string;
  description: string;
  project: string;
  folder: string;
  projectArchived: boolean;
  pinned: boolean;
  trashedAt?: string | undefined;
  hiddenFromRecent: boolean;
  readOnly: boolean;
  /** Direct modelling: timeline capture off (parity §1/§9). */
  directModelling: boolean;
  templateId?: string | undefined;
  lastOpenedAt?: string | undefined;
  settings: CadDocumentSettings;
  customProperties: CadCustomProperty[];
  autosave: { enabled: boolean; intervalMinutes: number };
}

/** Version snapshot metadata (parity §1); snapshot rows only.
 * Engine in `cad/versioning`. */
export interface CadVersionInfo {
  designId: number;
  version: number;
  branch: string;
  authorId: string;
  authorName: string;
  comment: string;
  milestone: boolean;
  source: 'save' | 'manual' | 'restore' | 'branch' | 'merge';
  createdAt: string;
  contentHash: string;
}

/** Versioning state on a live design (parity §1): branch identity,
 * fork point, and pinned external-reference versions by definition id. */
export interface CadVersioning {
  branchName: string;
  branchedFrom?: { designId: number; version: number; branch: string } | undefined;
  referencePins: Record<string, { designId: number; version: number }>;
}

export interface CadDesign {
  version: 1;
  units: 'mm';
  /** Document metadata (parity §1). */
  documentMeta?: CadDocumentMeta | undefined;
  /** Version snapshot metadata (parity §1); snapshot rows only. */
  versionInfo?: CadVersionInfo | undefined;
  /** Branch + reference-pin state (parity §1). */
  versioning?: CadVersioning | undefined;
  /** Timeline marker: only the first N features recompute (parity §9). */
  timelineMarker?: number | undefined;
  /** Design-history capture; false = direct modelling (parity §9). */
  historyCapture?: boolean | undefined;
  capturedPositions?: CadCapturedPosition[] | undefined;
  baseFeature?: CadBaseFeature | undefined;
  featureGroups?: CadFeatureGroup[] | undefined;
  configurations?: CadConfiguration[] | undefined;
  activeConfigurationId?: string | undefined;
  /** Renamed model parameters: `${featureId}.${field}` → display name. */
  modelParameterNames?: Record<string, string> | undefined;
  /** Materials & appearance (parity §10). Custom entries are copies
   * of library items edited in place, persisted with the design. */
  customMaterials?: CadPhysicalMaterial[] | undefined;
  customAppearances?: CadAppearance[] | undefined;
  bodyMaterialId?: string | undefined;
  /** Per-component-instance material overrides (instanceId → id). */
  componentMaterialIds?: Record<string, string> | undefined;
  bodyAppearanceId?: string | undefined;
  /** Per-face appearance overrides (face index → appearance id). */
  faceAppearanceIds?: Record<string, string> | undefined;
  /** Appearance follows the physical material's synced appearance. */
  appearanceFollowsMaterial?: boolean | undefined;
  decals?: CadDecal[] | undefined;
  canvases?: CadCanvas[] | undefined;
  /** Simulation studies (parity §11), multiple per design. */
  simulationStudies?: CadSimulationStudy[] | undefined;
  /** Generative design studies (parity §12), multiple per design. */
  generativeStudies?: CadGenerativeStudy[] | undefined;
  /** CAM setups (parity §13), multiple per design. */
  camSetups?: CadCamSetup[] | undefined;
  /** Custom CAM tools (parity §13), persisted with the design. */
  camTools?: CadCamTool[] | undefined;
  /** Saved CAM operation templates (parity §13). */
  camOperationTemplates?: CadCamOperationTemplate[] | undefined;
  /** Drawings (parity §14), multiple per design. */
  /** Render scenes (parity §15), separate from the design view. */
  renderScenes?: CadRenderScene[] | undefined;
  /** Render gallery entries (parity §15). */
  renderGallery?: CadRenderGalleryEntry[] | undefined;
  /** Animation storyboards (parity §15). */
  /** Linked PCB designs (parity §16), multiple per design. */
  electronicsLinks?: CadElectronicsLink[] | undefined;
  /** Customisation: toolbar/shortcut/marking/preferences (parity §17). */
  customisation?: CadCustomisation | undefined;
  /** Accessibility prefs + alt text (parity §18). */
  accessibility?: CadAccessibilityState | undefined;
  /** Viewport/navigation/selection state (parity §2). */
  viewport?: CadViewportState | undefined;
  storyboards?: CadStoryboard[] | undefined;
  drawings?: CadDrawing[] | undefined;
  parameters?: CadParameter[] | undefined;
  /** Sheet-metal rule defaults for flange/bend features (parity §7). */
  sheetMetalRule?: CadSheetMetalRule | undefined;
  features: CadFeature[];
  componentDefinitions?: CadComponentDefinition[] | undefined;
  components?: CadComponentInstance[] | undefined;
  /** Body records, many per component (parity §4). */
  bodies?: CadBody[] | undefined;
  rigidGroups?: CadRigidGroup[] | undefined;
  /** Active component instance id; absent/'root' = root (§4). New
   * features land in the active component timeline. */
  activeComponentId?: string | undefined;
  joints?: CadJoint[] | undefined;
  motionLinks?: CadMotionLink[] | undefined;
}

/** Simulation (parity §11): voxel hex-8 FEA studies on the body. */
export type CadSimulationStudyType =
  | 'static'
  | 'nonlinear'
  | 'modal'
  | 'thermal'
  | 'thermal-transient'
  | 'thermal-stress'
  | 'buckling'
  | 'fatigue'
  | 'shape-optimisation';

export interface CadSimulationSelector {
  kind: 'face' | 'sphere' | 'all';
  /** Face axis 0=x 1=y 2=z (kind=face). */
  axis?: number | undefined;
  side?: 'min' | 'max' | undefined;
  centre?: [number, number, number] | undefined;
  radius?: number | undefined;
}

export interface CadSimulationLoad {
  id: string;
  kind:
    | 'force'
    | 'pressure'
    | 'moment'
    | 'gravity'
    | 'remote-force'
    | 'bearing'
    | 'temperature'
    | 'heat-flux'
    | 'heat-source';
  selector: CadSimulationSelector;
  /** Force N / moment N·mm / gravity m/s² vector. */
  vector?: [number, number, number] | undefined;
  /** Pressure MPa / temperature °C / heat W. */
  magnitude?: number | undefined;
}

export interface CadSimulationConstraint {
  id: string;
  kind: 'fixed' | 'pinned' | 'frictionless' | 'prescribed';
  selector: CadSimulationSelector;
  displacement?: [number, number, number] | undefined;
}

export interface CadSimulationStudy {
  id: string;
  name: string;
  type: CadSimulationStudyType;
  /** Defaults to the body material (§10). */
  materialId?: string | undefined;
  /** Elements along the longest bbox axis (2–14). */
  divisions?: number | undefined;
  loads?: CadSimulationLoad[] | undefined;
  constraints?: CadSimulationConstraint[] | undefined;
  contacts?:
    | Array<{
        id: string;
        kind: 'bonded' | 'separation' | 'sliding' | 'shrink-fit';
        a: CadSimulationSelector;
        b: CadSimulationSelector;
      }>
    | undefined;
  connectors?:
    | Array<{
        id: string;
        kind: 'bolt' | 'pin' | 'spring' | 'rigid-link';
        a: CadSimulationSelector;
        b: CadSimulationSelector;
        stiffness?: number | undefined;
      }>
    | undefined;
  /** Simplification: feature ids suppressed for this study's recompute. */
  suppressFeatureIds?: string[] | undefined;
  ambientC?: number | undefined;
  timeSteps?: number | undefined;
  durationS?: number | undefined;
  cycles?: number | undefined;
  massTargetFraction?: number | undefined;
  preserveSelectors?: CadSimulationSelector[] | undefined;
  deformedScale?: number | undefined;
}

export interface CadSimulationResult {
  studyId: string;
  type: CadSimulationStudyType;
  materialId: string;
  mesh: {
    elements: number;
    nodes: number;
    elementSizeMm: [number, number, number];
    maxAspectRatio: number;
    jacobianWarnings: number;
    volumeMm3: number;
  };
  warnings: string[];
  nodePositions: number[];
  elementCentres: number[];
  displacements?: number[];
  displacementMagnitude?: number[];
  maxDisplacementMm?: number;
  vonMisesMpa?: number[];
  maxVonMisesMpa?: number;
  principalMpa?: Array<[number, number, number]>;
  maxPrincipalMpa?: number;
  maxStrain?: number;
  safetyFactor?: number[];
  minSafetyFactor?: number;
  reactionsN?: [number, number, number];
  solver?: { iterations: number; residual: number };
  deformedPositions?: number[];
  temperatures?: number[];
  maxTemperatureC?: number;
  minTemperatureC?: number;
  heatFluxWPerMm2?: number;
  temperatureHistory?: Array<{ timeS: number; maxC: number; meanC: number }>;
  modalFrequenciesHz?: number[];
  modeShape?: number[] | undefined;
  bucklingLoadFactor?: number | null;
  fatigue?: {
    stressAmplitudeMpa: number;
    lifeCycles: number | null;
    damageAtCycles: number;
    enduranceLimitMpa: number;
  };
  optimisation?: {
    densities: number[];
    massFraction: number;
    massSavingPercent: number;
    targetFraction: number;
  };
}

export interface CadMassProperties {
  volume: number;
  area: number;
  centroid: [number, number, number];
  /** Principal moments of inertia about the centroid (mm⁵, unit density). */
  inertia: [number, number, number];
  bbox: { min: [number, number, number]; max: [number, number, number] };
}

export interface CadAssemblyInstanceResult {
  instanceId: string;
  name: string;
  definitionId: string;
  phantom: boolean;
  matrix: number[];
  mass: CadMassProperties;
  /** Per-body kernel split of this instance (parity §4). */
  bodies?: CadKernelBody[] | undefined;
}

/** One kernel solid/sheet of a recomputed compound (parity §4). */
export interface CadKernelBody {
  index: number;
  kind: 'solid' | 'sheet';
  mass: CadMassProperties;
}

/** Kernel body enriched with document metadata + material (§4). */
export interface CadBodyResult extends CadKernelBody {
  bodyId: string;
  name: string;
  componentId?: string | undefined;
  materialId?: string | undefined;
  materialName?: string | undefined;
  visible: boolean;
  /** Mass in grams from volume × material density; null unassigned. */
  massGrams: number | null;
}

export interface CadRecomputeResult {
  mesh: { positions: number[]; indices: number[] };
  mass: CadMassProperties;
  /** Per-body properties, enriched server-side (parity §4). */
  bodies?: CadBodyResult[] | undefined;
  featureStates: Array<{ featureId: string; status: string; message?: string }>;
  /** Non-fatal recompute warnings (redundant constraints, stale
   * configuration references, rolled-back marker) — parity §9. */
  warnings?: string[] | undefined;
  referenceGeometry: CadReferenceGeometry[];
  assembly?: {
    instances: CadAssemblyInstanceResult[];
    interference: Array<{ a: string; b: string; volume: number }>;
    clearances: Array<{ a: string; b: string; distance: number }>;
  };
}

export function defaultCadDesign(): CadDesign {
  return {
    version: 1,
    units: 'mm',
    features: [
      {
        id: 'sketch-1',
        kind: 'sketch',
        name: 'Sketch1',
        plane: 'XY',
        entities: [
          { type: 'line', x1: -25, y1: -15, x2: 25, y2: -15 },
          { type: 'line', x1: 25, y1: -15, x2: 25, y2: 15 },
          { type: 'line', x1: 25, y1: 15, x2: -25, y2: 15 },
          { type: 'line', x1: -25, y1: 15, x2: -25, y2: -15 },
        ],
        constraints: [
          {
            id: 'c1',
            kind: 'coincident',
            a: { entity: 0, point: 'end' },
            b: { entity: 1, point: 'start' },
          },
          {
            id: 'c2',
            kind: 'coincident',
            a: { entity: 1, point: 'end' },
            b: { entity: 2, point: 'start' },
          },
          {
            id: 'c3',
            kind: 'coincident',
            a: { entity: 2, point: 'end' },
            b: { entity: 3, point: 'start' },
          },
          {
            id: 'c4',
            kind: 'coincident',
            a: { entity: 3, point: 'end' },
            b: { entity: 0, point: 'start' },
          },
          { id: 'c5', kind: 'horizontal', entity: 0 },
          { id: 'c6', kind: 'horizontal', entity: 2 },
          { id: 'c7', kind: 'vertical', entity: 1 },
          { id: 'c8', kind: 'vertical', entity: 3 },
          { id: 'c9', kind: 'length', entity: 0, value: 50 },
          { id: 'c10', kind: 'length', entity: 1, value: 30 },
          { id: 'c11', kind: 'fix', point: { entity: 0, point: 'start' }, x: -25, y: -15 },
        ],
      },
      {
        id: 'extrude-1',
        kind: 'extrude',
        name: 'Extrude1',
        sketchId: 'sketch-1',
        depth: 10,
        operation: 'new',
      },
    ],
  };
}

/** Generative design (parity §12): SIMP topology optimisation over the
 * §11 FEA stack, one outcome per material × manufacturing method. */
export type CadGenerativeMethod =
  'additive' | 'milling-3axis' | 'milling-5axis' | 'casting' | 'die-casting' | 'unrestricted';

export interface CadGenerativeLoadCase {
  id: string;
  name: string;
  loads: CadSimulationLoad[];
  constraints: CadSimulationConstraint[];
}
