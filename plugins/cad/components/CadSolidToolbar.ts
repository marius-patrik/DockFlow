import type { ToolbarAction } from '@dockflow/lib/toolbar';
import { Box } from 'lucide-react';
import { embossFeature } from '@/lib/cad/solid-emboss';
import type { ToolbarAction } from '@/lib/toolbar';
import { type CadToolbarContext, nextFeatureId } from './CadToolbarContext';

/** Solid submenu of the CAD toolbar (split from useCadToolbar). */
export function cadSolidToolbarAction(ctx: CadToolbarContext): ToolbarAction {
  const { sketch, addSolidFeature } = ctx;
  return {
    id: 'cad.solid',
    label: 'Solid',
    icon: Box,
    submenu: [
      {
        id: 'cad.solid.box',
        label: 'Box',
        onSelect: () =>
          addSolidFeature({
            id: nextFeatureId('box'),
            kind: 'primitive',
            name: 'Box',
            shape: 'box',
            size: [20, 20, 10],
            origin: [0, 0, 5],
            operation: 'join',
          }),
      },
      {
        id: 'cad.solid.cylinder',
        label: 'Cylinder',
        onSelect: () =>
          addSolidFeature({
            id: nextFeatureId('cylinder'),
            kind: 'primitive',
            name: 'Cylinder',
            shape: 'cylinder',
            size: [10, 10, 0],
            origin: [0, 0, 5],
            operation: 'join',
          }),
      },
      {
        id: 'cad.solid.sphere',
        label: 'Sphere',
        onSelect: () =>
          addSolidFeature({
            id: nextFeatureId('sphere'),
            kind: 'primitive',
            name: 'Sphere',
            shape: 'sphere',
            size: [10, 0, 0],
            origin: [0, 0, 10],
            operation: 'join',
          }),
      },
      {
        id: 'cad.solid.revolve',
        label: 'Revolve sketch',
        disabled: !sketch,
        onSelect: () =>
          sketch &&
          addSolidFeature({
            id: nextFeatureId('revolve'),
            kind: 'revolve',
            name: 'Revolve',
            sketchId: sketch.id,
            axis: 'y',
            angle: 360,
            operation: 'join',
          }),
      },
      {
        id: 'cad.solid.fillet',
        label: 'Fillet vertical edges',
        onSelect: () =>
          addSolidFeature({
            id: nextFeatureId('fillet'),
            kind: 'fillet',
            name: 'Fillet',
            radius: 2,
            edges: 'vertical',
          }),
      },
      {
        id: 'cad.solid.chamfer',
        label: 'Chamfer vertical edges',
        onSelect: () =>
          addSolidFeature({
            id: nextFeatureId('chamfer'),
            kind: 'chamfer',
            name: 'Chamfer',
            distance: 2,
            edges: 'vertical',
          }),
      },
      {
        id: 'cad.solid.shell',
        label: 'Shell (open top)',
        onSelect: () =>
          addSolidFeature({
            id: nextFeatureId('shell'),
            kind: 'shell',
            name: 'Shell',
            thickness: 2,
            openFaces: 'top',
          }),
      },
      {
        id: 'cad.solid.draft',
        label: 'Draft faces',
        onSelect: () =>
          addSolidFeature({
            id: nextFeatureId('draft'),
            kind: 'draft',
            name: 'Draft',
            angle: 5,
          }),
      },
      {
        id: 'cad.solid.hole',
        label: 'Hole (through)',
        onSelect: () =>
          addSolidFeature({
            id: nextFeatureId('hole'),
            kind: 'hole',
            name: 'Hole',
            position: [0, 0],
            diameter: 6,
            depth: 10,
            throughAll: true,
            holeType: 'simple',
          }),
      },
      {
        id: 'cad.solid.mirror',
        label: 'Mirror (YZ plane)',
        onSelect: () =>
          addSolidFeature({
            id: nextFeatureId('mirror'),
            kind: 'mirror',
            name: 'Mirror',
            plane: 'YZ',
            offset: 0,
            operation: 'join',
          }),
      },
      {
        id: 'cad.solid.patternRect',
        label: 'Rectangular pattern',
        onSelect: () =>
          addSolidFeature({
            id: nextFeatureId('pattern'),
            kind: 'pattern',
            name: 'Rectangular pattern',
            patternType: 'rectangular',
            counts: [2, 1, 1],
            spacing: [60, 0, 0],
          }),
      },
      {
        id: 'cad.solid.patternCirc',
        label: 'Circular pattern',
        onSelect: () =>
          addSolidFeature({
            id: nextFeatureId('pattern'),
            kind: 'pattern',
            name: 'Circular pattern',
            patternType: 'circular',
            count: 4,
            totalAngle: 360,
            axis: 'z',
          }),
      },
      {
        id: 'cad.solid.sweep',
        label: 'Sweep sketch',
        disabled: !sketch,
        onSelect: () =>
          sketch &&
          addSolidFeature({
            id: nextFeatureId('sweep'),
            kind: 'sweep',
            name: 'Sweep',
            sketchId: sketch.id,
            path: [
              [0, 0, 0],
              [0, 0, 30],
              [30, 0, 30],
            ],
            operation: 'join',
          }),
      },
      {
        id: 'cad.solid.sweepTwist',
        label: 'Sweep sketch (twist + scale)',
        disabled: !sketch,
        onSelect: () =>
          sketch &&
          addSolidFeature({
            id: nextFeatureId('sweep'),
            kind: 'sweep',
            name: 'Sweep (twist + scale)',
            sketchId: sketch.id,
            path: [
              [0, 0, 0],
              [0, 0, 40],
            ],
            orientation: 'perpendicular',
            twistAngle: 90,
            scaleEnd: 0.5,
            operation: 'join',
          }),
      },
      {
        id: 'cad.solid.loft',
        label: 'Loft sketch (tapered)',
        disabled: !sketch,
        onSelect: () =>
          sketch &&
          addSolidFeature({
            id: nextFeatureId('loft'),
            kind: 'loft',
            name: 'Loft',
            sections: [
              { sketchId: sketch.id, z: 0, scale: 1 },
              { sketchId: sketch.id, z: 30, scale: 0.5 },
            ],
            operation: 'join',
          }),
      },
      {
        id: 'cad.solid.loftGuided',
        label: 'Loft sketch (guide rail + centreline)',
        disabled: !sketch,
        onSelect: () =>
          sketch &&
          addSolidFeature({
            id: nextFeatureId('loft'),
            kind: 'loft',
            name: 'Loft (guided)',
            sections: [
              { sketchId: sketch.id, z: 0, scale: 1 },
              { sketchId: sketch.id, z: 30, scale: 1 },
            ],
            centreline: [
              [0, 0, 0],
              [6, 0, 15],
              [0, 0, 30],
            ],
            guideRails: [
              {
                points: [
                  [15, 0, 0],
                  [27, 0, 15],
                  [15, 0, 30],
                ],
              },
            ],
            startCondition: 'tangent',
            endCondition: 'smooth',
            operation: 'join',
          }),
      },
      {
        id: 'cad.solid.coil',
        label: 'Coil',
        onSelect: () =>
          addSolidFeature({
            id: nextFeatureId('coil'),
            kind: 'coil',
            name: 'Coil',
            radius: 15,
            height: 30,
            revolutions: 3,
            sectionDiameter: 4,
            origin: [0, 0, 0],
            operation: 'join',
          }),
      },
      {
        id: 'cad.solid.pipe',
        label: 'Pipe',
        onSelect: () =>
          addSolidFeature({
            id: nextFeatureId('pipe'),
            kind: 'pipe',
            name: 'Pipe',
            path: [
              [0, 0, 0],
              [0, 0, 30],
              [30, 0, 30],
            ],
            diameter: 8,
            hollowThickness: 1.5,
            operation: 'join',
          }),
      },
      {
        id: 'cad.solid.split',
        label: 'Split body (XY plane)',
        onSelect: () =>
          addSolidFeature({
            id: nextFeatureId('split'),
            kind: 'split',
            name: 'Split',
            plane: 'XY',
            offset: 5,
            keep: 'both',
          }),
      },
      {
        id: 'cad.solid.thinExtrude',
        label: 'Thin-wall extrude sketch',
        disabled: !sketch,
        onSelect: () =>
          sketch &&
          addSolidFeature({
            id: nextFeatureId('extrude'),
            kind: 'extrude',
            name: 'Thin extrude',
            sketchId: sketch.id,
            depth: 20,
            thinWall: 2,
            thinSide: 'inside',
            operation: 'join',
          }),
      },
      {
        id: 'cad.solid.throughAll',
        label: 'Extrude cut through all',
        disabled: !sketch,
        onSelect: () =>
          sketch &&
          addSolidFeature({
            id: nextFeatureId('extrude'),
            kind: 'extrude',
            name: 'Through-all cut',
            sketchId: sketch.id,
            depth: 1,
            extent: 'through-all',
            operation: 'cut',
          }),
      },
      {
        id: 'cad.solid.rib',
        label: 'Rib from sketch',
        disabled: !sketch,
        onSelect: () =>
          sketch &&
          addSolidFeature({
            id: nextFeatureId('rib'),
            kind: 'rib',
            name: 'Rib',
            sketchId: sketch.id,
            ribType: 'rib',
            thickness: 3,
            depth: 20,
            operation: 'join',
          }),
      },
      {
        id: 'cad.solid.emboss',
        label: 'Emboss sketch on cylinder (r10)',
        disabled: !sketch,
        onSelect: () =>
          sketch &&
          addSolidFeature(
            embossFeature({
              id: nextFeatureId('emboss'),
              name: 'Emboss',
              sketchId: sketch.id,
              mode: 'emboss',
              depth: 2,
              radius: 10,
            }),
          ),
      },
      {
        id: 'cad.solid.deboss',
        label: 'Deboss sketch on cylinder (r10)',
        disabled: !sketch,
        onSelect: () =>
          sketch &&
          addSolidFeature(
            embossFeature({
              id: nextFeatureId('deboss'),
              name: 'Deboss',
              sketchId: sketch.id,
              mode: 'deboss',
              depth: 2,
              radius: 10,
            }),
          ),
      },
      {
        id: 'cad.solid.offsetFace',
        label: 'Offset top face',
        onSelect: () =>
          addSolidFeature({
            id: nextFeatureId('offsetFace'),
            kind: 'offsetFace',
            name: 'Offset face',
            face: 'top',
            distance: 5,
          }),
      },
      {
        id: 'cad.solid.splitFace',
        label: 'Split face (XY plane)',
        onSelect: () =>
          addSolidFeature({
            id: nextFeatureId('splitFace'),
            kind: 'splitFace',
            name: 'Split face',
            plane: 'XY',
            offset: 5,
          }),
      },
    ],
  };
}
