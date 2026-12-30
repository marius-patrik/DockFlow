import type { ToolbarAction } from '@dockflow/lib/toolbar';
import { addAnchorPoints } from '../../functions/illustrator/add-anchor-points';
import { alignNodes } from '../../functions/illustrator/align-nodes';
import { averageAnchors } from '../../functions/illustrator/average-anchors';
import { cleanUpNodes } from '../../functions/illustrator/clean-up-nodes';
import { distributeNodes } from '../../functions/illustrator/distribute-nodes';
import { joinNodes } from '../../functions/illustrator/join-nodes';
import { makeCompoundPath } from '../../functions/illustrator/make-compound-path';
import type { VectorDocument, VectorNode } from '../../functions/illustrator/model';
import type { Matrix } from '../../functions/illustrator/path-ops';
import { reflectMatrix } from '../../functions/illustrator/reflect-matrix';
import { releaseCompoundPath } from '../../functions/illustrator/release-compound-path';
import { reverseSubpaths } from '../../functions/illustrator/reverse-subpaths';
import { rotateMatrix } from '../../functions/illustrator/rotate-matrix';
import { scaleMatrix } from '../../functions/illustrator/scale-matrix';
import { selectionCentre } from '../../functions/illustrator/selection-centre';
import { shearMatrix } from '../../functions/illustrator/shear-matrix';
import { simplifySubpaths } from '../../functions/illustrator/simplify-subpaths';
import { transformEach } from '../../functions/illustrator/transform-each';
import type { PathfinderOp } from './use-vector-ops';

export interface VectorMenuContext {
  doc: VectorDocument;
  commit: (next: VectorDocument) => void;
  setStatus: (status: string) => void;
  save: () => Promise<void>;
  importSvgFile: () => void;
  exportSvgFile: () => Promise<void>;
  undo: () => void;
  redo: () => void;
  recolor: (mode: 'invert' | 'grayscale' | 'saturate' | 'desaturate') => Promise<void>;
  swatchMaintenance: (kind: 'add-used' | 'delete-unused') => Promise<void>;
  swapFillStroke: () => void;
  pathfinderOp: (op: PathfinderOp) => Promise<void>;
  offsetSelection: () => Promise<void>;
  outlineStrokeSelection: () => Promise<void>;
  promptNumber: (label: string, fallback: number) => Promise<number | null>;
  applyToSelection: (
    label: string,
    fn: (nodes: VectorNode[]) => VectorNode[],
    record?: (nodes: VectorNode[]) => Matrix,
  ) => void;
  transformSelection: (label: string, matrix: (nodes: VectorNode[]) => Matrix) => void;
  lastTransformRef: { current: { label: string; matrix: (nodes: VectorNode[]) => Matrix } | null };
}

/** Vector panel menu items (File/Edit/Pathfinder/Path/Transform/Align). */
export function buildVectorMenuItems(ctx: VectorMenuContext): ToolbarAction[] {
  const {
    doc,
    commit,
    setStatus,
    save,
    importSvgFile,
    exportSvgFile,
    undo,
    redo,
    recolor,
    swatchMaintenance,
    swapFillStroke,
    pathfinderOp,
    offsetSelection,
    outlineStrokeSelection,
    promptNumber,
    applyToSelection,
    transformSelection,
    lastTransformRef,
  } = ctx;
  return [
    { id: 'illustrator.save', label: 'Save', shortcut: 'mod+s', onSelect: () => void save() },
    { id: 'illustrator.import-svg', label: 'Import SVG…', onSelect: importSvgFile },
    {
      id: 'illustrator.export-svg',
      label: 'Export SVG',
      onSelect: () => void exportSvgFile(),
    },
    { id: 'illustrator.undo', label: 'Undo', shortcut: 'mod+z', onSelect: undo },
    { id: 'illustrator.redo', label: 'Redo', shortcut: 'mod+shift+z', onSelect: redo },
    {
      id: 'illustrator.recolor',
      label: 'Recolour artwork',
      submenu: (
        [
          ['invert', 'Invert'],
          ['grayscale', 'Convert to grayscale'],
          ['saturate', 'Saturate'],
          ['desaturate', 'Desaturate'],
        ] as const
      ).map(([mode, label]) => ({
        id: `illustrator.recolor-${mode}`,
        label,
        onSelect: () => void recolor(mode),
      })),
    },
    {
      id: 'illustrator.add-used-colours',
      label: 'Add used colours to swatches',
      onSelect: () => void swatchMaintenance('add-used'),
    },
    {
      id: 'illustrator.delete-unused-swatches',
      label: 'Delete unused swatches',
      onSelect: () => void swatchMaintenance('delete-unused'),
    },
    {
      id: 'illustrator.swap-fill-stroke',
      label: 'Swap fill and stroke',
      shortcut: 'X',
      onSelect: swapFillStroke,
    },
    {
      id: 'illustrator.pathfinder',
      label: 'Pathfinder',
      submenu: (
        [
          ['unite', 'Unite'],
          ['minusFront', 'Minus Front'],
          ['intersect', 'Intersect'],
          ['exclude', 'Exclude'],
          ['divide', 'Divide'],
          ['trim', 'Trim'],
          ['merge', 'Merge'],
          ['crop', 'Crop'],
          ['outline', 'Outline'],
          ['minusBack', 'Minus Back'],
        ] as const
      ).map(([op, label]) => ({
        id: `illustrator.pathfinder-${op}`,
        label,
        onSelect: () => void pathfinderOp(op),
      })),
    },
    {
      id: 'illustrator.object-path',
      label: 'Path',
      submenu: [
        {
          id: 'illustrator.offset-path',
          label: 'Offset Path…',
          onSelect: () => void offsetSelection(),
        },
        {
          id: 'illustrator.outline-stroke',
          label: 'Outline Stroke',
          onSelect: () => void outlineStrokeSelection(),
        },
        {
          id: 'illustrator.simplify',
          label: 'Simplify…',
          onSelect: async () => {
            const precision = await promptNumber('Simplify precision % (0-100)', 80);
            if (precision !== null)
              applyToSelection('Simplify', (nodes) =>
                nodes.map((n) =>
                  n.kind === 'path'
                    ? { ...n, subpaths: simplifySubpaths(n.subpaths, precision) }
                    : n,
                ),
              );
          },
        },
        {
          id: 'illustrator.add-anchors',
          label: 'Add Anchor Points',
          onSelect: () =>
            applyToSelection('Add anchor points', (nodes) =>
              nodes.map((n) =>
                n.kind === 'path' ? { ...n, subpaths: addAnchorPoints(n.subpaths) } : n,
              ),
            ),
        },
        {
          id: 'illustrator.join',
          label: 'Join',
          shortcut: 'mod+j',
          onSelect: () =>
            applyToSelection('Join', (nodes) => {
              const joined = joinNodes(nodes);
              return joined ? [joined] : nodes;
            }),
        },
        {
          id: 'illustrator.join-average',
          label: 'Average + Join',
          onSelect: () =>
            applyToSelection('Average + join', (nodes) => {
              const joined = joinNodes(nodes, true);
              return joined ? [joined] : nodes;
            }),
        },
        {
          id: 'illustrator.average',
          label: 'Average Anchors',
          onSelect: () =>
            applyToSelection('Average anchors', (nodes) =>
              nodes.map((n) =>
                n.kind === 'path' ? { ...n, subpaths: averageAnchors(n.subpaths, 'both') } : n,
              ),
            ),
        },
        {
          id: 'illustrator.reverse',
          label: 'Reverse Path Direction',
          onSelect: () =>
            applyToSelection('Reverse direction', (nodes) =>
              nodes.map((n) =>
                n.kind === 'path' ? { ...n, subpaths: reverseSubpaths(n.subpaths) } : n,
              ),
            ),
        },
        {
          id: 'illustrator.compound-make',
          label: 'Make Compound Path',
          shortcut: 'mod+8',
          onSelect: () =>
            applyToSelection('Compound path', (nodes) => {
              const compound = makeCompoundPath(nodes);
              return compound ? [compound] : nodes;
            }),
        },
        {
          id: 'illustrator.compound-release',
          label: 'Release Compound Path',
          onSelect: () =>
            applyToSelection('Release compound', (nodes) =>
              nodes.flatMap((n) => releaseCompoundPath(n)),
            ),
        },
        {
          id: 'illustrator.clean-up',
          label: 'Clean Up',
          onSelect: () => {
            commit({ ...doc, nodes: cleanUpNodes(doc.nodes) });
            setStatus('Clean up: stray/unpainted removed');
          },
        },
      ],
    },
    {
      id: 'illustrator.transform',
      label: 'Transform',
      submenu: [
        {
          id: 'illustrator.rotate',
          label: 'Rotate…',
          onSelect: async () => {
            const angle = await promptNumber('Rotate angle (degrees)', 45);
            if (angle !== null)
              transformSelection(`Rotate ${angle}°`, (nodes) =>
                rotateMatrix(angle, selectionCentre(nodes)),
              );
          },
        },
        {
          id: 'illustrator.scale',
          label: 'Scale…',
          onSelect: async () => {
            const percent = await promptNumber('Scale %', 150);
            if (percent !== null)
              transformSelection(`Scale ${percent}%`, (nodes) =>
                scaleMatrix(percent / 100, percent / 100, selectionCentre(nodes)),
              );
          },
        },
        {
          id: 'illustrator.shear',
          label: 'Shear…',
          onSelect: async () => {
            const angle = await promptNumber('Shear angle (degrees)', 15);
            if (angle !== null)
              transformSelection(`Shear ${angle}°`, (nodes) =>
                shearMatrix(angle, 'horizontal', selectionCentre(nodes)),
              );
          },
        },
        {
          id: 'illustrator.flip-horizontal',
          label: 'Reflect Horizontal',
          onSelect: () =>
            transformSelection('Reflect horizontal', (nodes) =>
              reflectMatrix('horizontal', selectionCentre(nodes)),
            ),
        },
        {
          id: 'illustrator.flip-vertical',
          label: 'Reflect Vertical',
          onSelect: () =>
            transformSelection('Reflect vertical', (nodes) =>
              reflectMatrix('vertical', selectionCentre(nodes)),
            ),
        },
        {
          id: 'illustrator.transform-each',
          label: 'Transform Each…',
          onSelect: async () => {
            const rotate = await promptNumber('Transform each: rotate degrees', 15);
            if (rotate === null) return;
            const scale = await promptNumber('Transform each: scale %', 110);
            if (scale === null) return;
            applyToSelection('Transform each', (nodes) =>
              transformEach(nodes, { rotate, scaleX: scale, scaleY: scale }),
            );
          },
        },
        {
          id: 'illustrator.transform-again',
          label: 'Transform Again',
          shortcut: 'mod+d',
          onSelect: () => {
            const last = lastTransformRef.current;
            if (last) transformSelection(`${last.label} again`, last.matrix);
            else setStatus('Nothing to repeat yet');
          },
        },
      ],
    },
    {
      id: 'illustrator.align',
      label: 'Align',
      submenu: [
        ...(
          [
            ['left', 'Align Left'],
            ['centre-x', 'Align Centre (horizontal)'],
            ['right', 'Align Right'],
            ['top', 'Align Top'],
            ['centre-y', 'Align Centre (vertical)'],
            ['bottom', 'Align Bottom'],
          ] as const
        ).map(([mode, label]) => ({
          id: `illustrator.align-${mode}`,
          label,
          onSelect: () => applyToSelection(label, (nodes) => alignNodes(nodes, mode)),
        })),
        {
          id: 'illustrator.distribute-horizontal',
          label: 'Distribute Horizontally',
          onSelect: () =>
            applyToSelection('Distribute horizontally', (nodes) =>
              distributeNodes(nodes, 'horizontal'),
            ),
        },
        {
          id: 'illustrator.distribute-vertical',
          label: 'Distribute Vertically',
          onSelect: () =>
            applyToSelection('Distribute vertically', (nodes) =>
              distributeNodes(nodes, 'vertical'),
            ),
        },
      ],
    },
  ];
}
