/** Part 4 of 4 — split from ../cad-input.ts; entry re-exports all parts. */
import { z } from 'zod';
import { featureId, featureName, MAX_DOCUMENT_BYTES, num, vec3 } from './part-01';
import { featureInput } from './part-02';
import {
  camSetupInput,
  camTemplateInput,
  camToolInput,
  drawingInput,
  generativeStudyInput,
  simulationStudyInput,
  transformInput,
  vec3Input,
} from './part-03';

export const renderSceneInput = z.object({
  id: featureId,
  name: featureName,
  environmentId: z.enum([
    'studio',
    'outdoor',
    'workshop',
    'sunset',
    'dark-room',
    'white-room',
    'custom',
  ]),
  customEnvironmentImage: z.string().max(2_000_000).optional(),
  customEnvironmentName: z.string().max(200).optional(),
  environmentRotation: num.min(-360).max(360),
  exposure: num.min(0.05).max(8),
  backgroundVisible: z.boolean(),
  ground: z.object({
    enabled: z.boolean(),
    shadowCatcher: z.boolean(),
    reflections: z.boolean(),
    offsetMm: num.min(0).max(10000),
  }),
  camera: z.object({
    azimuthDeg: num.min(-720).max(720),
    elevationDeg: num.min(-89).max(89),
    distanceScale: num.min(1.05).max(30),
    focalLengthMm: num.min(8).max(400),
    focusScale: num.min(0.1).max(10),
    aperture: num.min(0.7).max(64),
  }),
  resolution: z.object({
    preset: z.string().max(50),
    width: z.number().int().min(16).max(4096),
    height: z.number().int().min(16).max(4096),
  }),
  transparentBackground: z.boolean(),
  samples: z.number().int().min(1).max(3),
});
export const renderGalleryInput = z.object({
  id: featureId,
  name: featureName,
  sceneName: z.string().max(200),
  width: z.number().int().min(1).max(4096),
  height: z.number().int().min(1).max(4096),
  createdAt: z.string().max(50),
  dataUrl: z.string().max(1_500_000).optional(),
});
export const animationCameraInput = z.object({
  azimuthDeg: num.min(-720).max(720),
  elevationDeg: num.min(-89).max(89),
  distanceScale: num.min(1.05).max(30),
});
export const storyboardInput = z.object({
  id: featureId,
  name: featureName,
  kind: z.enum(['assembly', 'exploded', 'presentation']),
  durationSec: num.min(0.1).max(600),
  fps: z.number().int().min(1).max(60),
  trailLines: z.boolean(),
  actions: z
    .array(
      z.object({
        id: featureId,
        name: featureName,
        kind: z.enum(['transform', 'explode', 'camera', 'visibility', 'joint']),
        startSec: num.min(0).max(600),
        durationSec: num.min(0).max(600),
        easing: z.enum(['linear', 'ease-in', 'ease-out', 'ease-in-out', 'smooth']),
        targetId: featureId.optional(),
        fromTranslation: vec3Input.optional(),
        toTranslation: vec3Input.optional(),
        fromRotation: vec3Input.optional(),
        toRotation: vec3Input.optional(),
        fromFactor: num.min(-2).max(5).optional(),
        toFactor: num.min(-2).max(5).optional(),
        fromOpacity: num.min(0).max(1).optional(),
        toOpacity: num.min(0).max(1).optional(),
        jointId: featureId.optional(),
        fromJointValues: vec3Input.optional(),
        toJointValues: vec3Input.optional(),
        fromCamera: animationCameraInput.optional(),
        toCamera: animationCameraInput.optional(),
      }),
    )
    .max(500),
});

export const electronicsLinkInput = z.object({
  id: featureId,
  name: featureName,
  source: z.enum(['sketch', 'body-face', 'kicad-board', 'step', 'idf']),
  outline: z
    .array(z.tuple([num, num]))
    .min(3)
    .max(2000),
  thicknessMm: num.min(0.2).max(10),
  components: z
    .array(
      z.object({
        reference: z.string().min(1).max(60),
        value: z.string().max(200),
        libId: z.string().max(300),
        x: num,
        y: num,
        angleDeg: num.min(-720).max(720),
        side: z.enum(['top', 'bottom']),
        widthMm: num.min(0.05).max(1000),
        heightMm: num.min(0.05).max(1000),
        bodyHeightMm: num.min(0).max(500),
        powerW: num.min(0).max(10000).optional(),
      }),
    )
    .max(5000),
  keepOuts: z
    .array(
      z.object({
        id: featureId,
        name: featureName,
        kind: z.enum(['rect', 'circle']),
        x: num,
        y: num,
        widthMm: num.min(0.1).max(10000),
        heightMm: num.min(0.1).max(10000),
        clearanceHeightMm: num.min(0).max(1000),
        side: z.enum(['top', 'bottom', 'both']),
      }),
    )
    .max(500),
  placement: z.object({ origin: vec3Input, rotationDeg: num.min(-720).max(720) }),
  enclosureClearanceMm: num.min(0).max(50),
  syncedHash: z.string().max(64).optional(),
  linkedAt: z.string().max(50).optional(),
});
export const cadWorkspaceInput = z.enum([
  'design',
  'sketch',
  'solid',
  'surface',
  'form',
  'sheet-metal',
  'assemble',
  'inspect',
  'electronics',
]);
export const customisationInput = z.object({
  toolbarPins: z.partialRecord(cadWorkspaceInput, z.array(z.string().max(100)).max(64)),
  shortcutBar: z.array(z.string().max(100)).max(64),
  markingMenus: z.record(z.string().max(40), z.array(z.string().max(100)).max(64)),
  mousePreset: z.enum(['fusion', 'solidworks', 'inventor', 'tinkercad']),
  preferences: z.object({
    units: z.enum(['mm', 'cm', 'm', 'in', 'ft']),
    precision: z.number().int().min(0).max(6),
    graphicsQuality: z.enum(['low', 'medium', 'high']),
    autosaveIntervalSec: num.min(0).max(86400),
    defaultMaterialId: z.string().max(100),
    defaultAppearanceId: z.string().max(100),
    threadStandard: z.enum(['iso-metric', 'ansi-unified', 'bspt']),
    sketchInference: z.boolean(),
    sketchSnapping: z.boolean(),
    snapIncrementMm: num.min(0.001).max(1000),
    angleSnapDeg: num.min(0.1).max(90),
    viewportBackground: z.string().max(40),
    viewportEdgeColour: z.string().max(40),
  }),
  addIns: z
    .array(
      z.object({
        id: z.string().min(1).max(80),
        name: featureName,
        version: z.string().max(40),
        description: z.string().max(500),
        enabled: z.boolean(),
        commands: z
          .array(
            z.object({
              id: z.string().min(1).max(100),
              label: z.string().max(120),
              workspace: cadWorkspaceInput,
            }),
          )
          .max(64),
      }),
    )
    .max(50),
  macro: z
    .array(
      z.object({
        commandId: z.string().max(100),
        script: z.string().max(500),
        at: z.string().max(50),
      }),
    )
    .max(1000),
  macroRecording: z.boolean(),
});

export const accessibilityInput = z.object({
  prefs: z.object({
    announce: z.boolean(),
    highContrastViewport: z.boolean(),
    colourMap: z.enum(['viridis', 'cividis', 'monochrome']),
    motion: z.enum(['system', 'reduced', 'full']),
    largeTargets: z.boolean(),
    textScale: num.min(1).max(1.5),
  }),
  designAltText: z.string().max(1000),
  componentAltText: z.record(z.string().max(100), z.string().max(500)),
  renderAltText: z.record(z.string().max(100), z.string().max(500)),
});

export const documentMetaInput = z.object({
  partNumber: z.string().max(100),
  description: z.string().max(2000),
  project: z.string().max(120),
  folder: z.string().max(200),
  projectArchived: z.boolean(),
  pinned: z.boolean(),
  trashedAt: z.string().max(64).optional(),
  hiddenFromRecent: z.boolean(),
  readOnly: z.boolean(),
  directModelling: z.boolean(),
  templateId: z.string().max(60).optional(),
  lastOpenedAt: z.string().max(64).optional(),
  settings: z.object({
    displayUnit: z.enum(['mm', 'cm', 'm', 'in', 'ft']),
    fractionalInches: z.boolean(),
    precision: z.number().int().min(0).max(6),
    orientation: z.enum(['z-up', 'y-up']),
    standard: z.enum(['iso', 'asme']),
  }),
  customProperties: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(80),
        kind: z.enum(['text', 'number', 'date', 'yes-no']),
        value: z.string().max(500),
      }),
    )
    .max(50),
  autosave: z.object({
    enabled: z.boolean(),
    intervalMinutes: z.number().int().min(1).max(120),
  }),
});

export const poseInput = z.object({
  direction: vec3,
  up: vec3,
  target: vec3,
  distance: num.positive(),
});
export const viewportInput = z.object({
  pose: poseInput,
  homePose: poseInput,
  namedViews: z
    .array(
      z.object({
        id: z.string().min(1).max(100),
        name: z.string().max(120),
        pose: poseInput,
        workspace: z.enum(['design', 'render', 'animation']),
      }),
    )
    .max(100),
  cameraMode: z.enum(['perspective', 'orthographic']),
  focalLength: num.min(10).max(300),
  orbitMode: z.enum(['free', 'turntable', 'constrained']),
  displayStyle: z.enum(['shaded', 'shaded-edges', 'wireframe', 'wireframe-hidden']),
  hiddenLineQuality: z.enum(['low', 'medium', 'high']),
  background: z.string().max(16),
  backgroundGradient: z.boolean(),
  gridVisible: z.boolean(),
  gridSpacing: num.positive(),
  originVisible: z.boolean(),
  groundVisible: z.boolean(),
  shadowsVisible: z.boolean(),
  componentColourCycling: z.boolean(),
  bodyOpacity: num.min(0.05).max(1),
  sectionEnabled: z.boolean(),
  sectionAxis: z.enum(['x', 'y', 'z']),
  sectionOffset: num,
  sectionFlipped: z.boolean(),
  sectionCapColour: z.string().max(16),
  hiddenIds: z.array(z.string().max(200)).max(1000),
  selectionFilter: z.enum([
    'bodies',
    'faces',
    'edges',
    'vertices',
    'sketches',
    'components',
    'joints',
  ]),
  selectionSets: z
    .array(
      z.object({
        id: z.string().min(1).max(100),
        name: z.string().max(120),
        memberIds: z.array(z.string().max(200)).max(1000),
      }),
    )
    .max(100),
  treeFilter: z.string().max(200),
  treeCollapsedIds: z.array(z.string().max(200)).max(1000),
});

export const designInput = z
  .object({
    componentDefinitions: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          origin: transformInput.optional(),
          features: z.array(featureInput).max(1000).optional(),
          externalDesignId: z.number().int().positive().optional(),
          deriveFeatureIds: z.array(featureId).max(1000).optional(),
        }),
      )
      .max(200)
      .optional(),
    components: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          definitionId: featureId,
          parentId: featureId.optional(),
          transform: transformInput,
          grounded: z.boolean().optional(),
          suppressed: z.boolean().optional(),
          phantom: z.boolean().optional(),
        }),
      )
      .max(200)
      .optional(),
    bodies: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          componentId: featureId.optional(),
          materialId: featureId.optional(),
          appearanceId: featureId.optional(),
          visible: z.boolean().optional(),
          featureIds: z.array(featureId).max(1000).optional(),
        }),
      )
      .max(1000)
      .optional(),
    rigidGroups: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          instanceIds: z.array(featureId).min(2).max(200),
        }),
      )
      .max(200)
      .optional(),
    activeComponentId: featureId.optional(),
    joints: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          type: z.enum([
            'rigid',
            'revolute',
            'slider',
            'cylindrical',
            'pin-slot',
            'planar',
            'ball',
          ]),
          parentInstanceId: featureId,
          childInstanceId: featureId,
          origin: vec3,
          axis: vec3,
          slotDirection: vec3.optional(),
          offset: transformInput,
          values: vec3,
          limits: z
            .array(
              z.object({
                min: num.optional(),
                max: num.optional(),
                rest: num.optional(),
              }),
            )
            .max(3)
            .optional(),
          stiffness: num.min(0).optional(),
          damping: num.min(0).optional(),
          suppressed: z.boolean().optional(),
        }),
      )
      .max(500)
      .optional(),
    motionLinks: z
      .array(
        z.object({
          id: featureId,
          driverJointId: featureId,
          drivenJointId: featureId,
          ratio: num,
          offset: num.optional(),
        }),
      )
      .max(200)
      .optional(),
    version: z.literal(1),
    units: z.literal('mm'),
    documentMeta: documentMetaInput.optional(),
    versionInfo: z
      .object({
        designId: z.number().int().positive(),
        version: z.number().int().positive(),
        branch: z.string().max(80),
        authorId: z.string().max(120),
        authorName: z.string().max(120),
        comment: z.string().max(500),
        milestone: z.boolean(),
        source: z.enum(['save', 'manual', 'restore', 'branch', 'merge']),
        createdAt: z.string().max(64),
        contentHash: z.string().max(64),
      })
      .optional(),
    versioning: z
      .object({
        branchName: z.string().trim().min(1).max(80),
        branchedFrom: z
          .object({
            designId: z.number().int().positive(),
            version: z.number().int().positive(),
            branch: z.string().max(80),
          })
          .optional(),
        referencePins: z.record(
          z.string().max(120),
          z.object({
            designId: z.number().int().positive(),
            version: z.number().int().positive(),
          }),
        ),
      })
      .optional(),
    sheetMetalRule: z
      .object({
        name: z.string().trim().min(1).max(200),
        material: z.string().trim().min(1).max(200),
        thickness: num.positive(),
        bendRadius: num.positive(),
        kFactor: num.min(0).max(1),
        reliefShape: z.enum(['rectangular', 'round', 'tear']),
        reliefWidth: num.min(0),
        reliefDepth: num.min(0),
        density: num.positive(),
      })
      .optional(),
    parameters: z
      .array(
        z.object({
          name: z
            .string()
            .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, 'parameter name must be an identifier')
            .max(100),
          value: num,
          expression: z.string().max(500).optional(),
          comment: z.string().max(500).optional(),
          unit: z.enum(['mm', 'cm', 'm', 'in', 'deg', 'unitless']).optional(),
          favourite: z.boolean().optional(),
        }),
      )
      .max(1000)
      .optional(),
    timelineMarker: z.number().int().min(0).max(1000).optional(),
    featureGroups: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          featureIds: z.array(featureId).max(1000),
          collapsed: z.boolean().optional(),
        }),
      )
      .max(200)
      .optional(),
    configurations: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          partNumber: z.string().trim().max(100).optional(),
          parameterValues: z.record(z.string().max(100), num).optional(),
          suppressedFeatureIds: z.array(featureId).max(1000).optional(),
          componentChoices: z.record(featureId, featureId).optional(),
          materialId: featureId.optional(),
          appearanceId: featureId.optional(),
        }),
      )
      .max(200)
      .optional(),
    activeConfigurationId: featureId.optional(),
    customMaterials: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          category: z.string().trim().min(1).max(100),
          density: num.positive(),
          yieldStrength: num.min(0),
          ultimateStrength: num.min(0),
          youngsModulus: num.positive(),
          poissonRatio: num.min(0).max(0.5),
          thermalConductivity: num.min(0),
          thermalExpansion: num,
          specificHeat: num.positive().optional(),
          appearanceId: featureId.optional(),
          custom: z.boolean().optional(),
        }),
      )
      .max(200)
      .optional(),
    customAppearances: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          category: z.string().trim().min(1).max(100),
          color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
          roughness: num.min(0).max(1),
          metalness: num.min(0).max(1),
          reflectivity: num.min(0).max(1),
          opacity: num.min(0).max(1).optional(),
          texture: z
            .object({
              image: z.string().min(1).max(2_000_000),
              scale: num.positive(),
              rotation: num,
              bumpScale: num.min(0).max(2).optional(),
            })
            .optional(),
          custom: z.boolean().optional(),
        }),
      )
      .max(200)
      .optional(),
    bodyMaterialId: featureId.optional(),
    componentMaterialIds: z.record(featureId, featureId).optional(),
    bodyAppearanceId: featureId.optional(),
    faceAppearanceIds: z.record(z.string().max(20), featureId).optional(),
    appearanceFollowsMaterial: z.boolean().optional(),
    decals: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          image: z.string().min(1).max(2_000_000),
          faceIndex: z.number().int().min(0).max(10_000_000).optional(),
          position: z.tuple([num, num, num]),
          normal: z.tuple([num, num, num]),
          scale: num.positive(),
          rotation: num,
          opacity: num.min(0).max(1),
          chainFaces: z.boolean().optional(),
        }),
      )
      .max(100)
      .optional(),
    canvases: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          image: z.string().min(1).max(2_000_000),
          plane: z.enum(['XY', 'XZ', 'YZ']),
          origin: z.tuple([num, num, num]),
          width: num.positive(),
          opacity: num.min(0).max(1),
          visible: z.boolean().optional(),
          calibration: z.object({ from: num, to: num, distanceMm: num.positive() }).optional(),
        }),
      )
      .max(50)
      .optional(),
    simulationStudies: z.array(simulationStudyInput).max(100).optional(),
    generativeStudies: z.array(generativeStudyInput).max(100).optional(),
    camSetups: z.array(camSetupInput).max(50).optional(),
    camTools: z.array(camToolInput).max(500).optional(),
    camOperationTemplates: z.array(camTemplateInput).max(200).optional(),
    drawings: z.array(drawingInput).max(50).optional(),
    renderScenes: z.array(renderSceneInput).max(50).optional(),
    renderGallery: z.array(renderGalleryInput).max(24).optional(),
    storyboards: z.array(storyboardInput).max(50).optional(),
    electronicsLinks: z.array(electronicsLinkInput).max(50).optional(),
    customisation: customisationInput.optional(),
    accessibility: accessibilityInput.optional(),
    viewport: viewportInput.optional(),
    modelParameterNames: z.record(z.string().max(200), z.string().trim().max(100)).optional(),
    features: z.array(featureInput).max(1000),
  })
  .refine((doc) => Buffer.byteLength(JSON.stringify(doc), 'utf8') <= MAX_DOCUMENT_BYTES, {
    message: 'CAD document exceeds 16 MB',
  });
