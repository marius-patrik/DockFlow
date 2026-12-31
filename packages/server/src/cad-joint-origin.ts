import {
  type CadJointSnapCandidate,
  snapJointOrigin,
} from '@dockflow/plugin-cad/functions/joint-origin-snap';
import { z } from 'zod';
import { num } from './cad-input';
import { protectedProcedure, t } from './procedure';

/**
 * Joint origin placement (Fusion parity §8): snap resolution to face
 * centre, edge midpoint, vertex or hole axis over the pure engine in
 * lib/cad/joint-origin-snap. Auto-MCP (dockflow_cad_jointOrigin_*).
 * Viewport snap picking remains panel work.
 */

const vec3 = z.tuple([num, num, num]);
const id = z.string().min(1).max(200);

const candidateInput = z.discriminatedUnion('kind', [
  z.object({ id, kind: z.literal('face'), corners: z.array(vec3).min(3).max(1000) }),
  z.object({ id, kind: z.literal('edge'), from: vec3, to: vec3 }),
  z.object({ id, kind: z.literal('vertex'), point: vec3 }),
  z.object({
    id,
    kind: z.literal('hole'),
    center: vec3,
    axis: vec3,
    depthRange: z.tuple([num, num]).optional(),
  }),
]);

type CandidateInput = z.infer<typeof candidateInput>;
type Vec3 = [number, number, number];

const centroid = (corners: Vec3[]): Vec3 => [
  corners.reduce((sum, c) => sum + c[0], 0) / corners.length,
  corners.reduce((sum, c) => sum + c[1], 0) / corners.length,
  corners.reduce((sum, c) => sum + c[2], 0) / corners.length,
];

/** Newell normal; undefined when the corners define no plane. */
function faceNormal(corners: Vec3[]): Vec3 | undefined {
  const normal: Vec3 = [0, 0, 0];
  corners.forEach((current, index) => {
    const next = corners[(index + 1) % corners.length] as Vec3;
    normal[0] += (current[1] - next[1]) * (current[2] + next[2]);
    normal[1] += (current[2] - next[2]) * (current[0] + next[0]);
    normal[2] += (current[0] - next[0]) * (current[1] + next[1]);
  });
  return Math.hypot(...normal) > 1e-12 ? normal : undefined;
}

function toSnapCandidate(candidate: CandidateInput): CadJointSnapCandidate {
  switch (candidate.kind) {
    case 'face':
      return {
        id: candidate.id,
        kind: 'face-centre',
        position: centroid(candidate.corners),
        axis: faceNormal(candidate.corners),
      };
    case 'edge':
      return {
        id: candidate.id,
        kind: 'edge-midpoint',
        position: [
          (candidate.from[0] + candidate.to[0]) / 2,
          (candidate.from[1] + candidate.to[1]) / 2,
          (candidate.from[2] + candidate.to[2]) / 2,
        ],
        axis: [
          candidate.to[0] - candidate.from[0],
          candidate.to[1] - candidate.from[1],
          candidate.to[2] - candidate.from[2],
        ],
      };
    case 'vertex':
      return { id: candidate.id, kind: 'vertex', position: candidate.point };
    case 'hole':
      return {
        id: candidate.id,
        kind: 'hole-axis',
        position: candidate.center,
        axis: candidate.axis,
      };
  }
}

export const cadJointOriginRouter = t.router({
  snap: protectedProcedure
    .input(
      z.object({
        cursor: vec3,
        candidates: z.array(candidateInput).max(10000),
        snapTolerance: num.positive().max(1000).optional(),
        enabledKinds: z
          .array(z.enum(['face', 'edge', 'vertex', 'hole']))
          .max(4)
          .optional(),
        planarityTolerance: num.min(0).max(100).optional(),
      }),
    )
    .mutation(({ input }) => {
      const enabled = input.enabledKinds ? new Set(input.enabledKinds) : null;
      const candidates = input.candidates.filter((candidate) => {
        if (enabled && !enabled.has(candidate.kind)) return false;
        if (candidate.kind === 'face' && input.planarityTolerance !== undefined) {
          const normal = faceNormal(candidate.corners);
          if (!normal) return false;
          const length = Math.hypot(...normal);
          const centre = centroid(candidate.corners);
          const deviation = Math.max(
            ...candidate.corners.map(
              (corner) =>
                Math.abs(
                  (corner[0] - centre[0]) * normal[0] +
                    (corner[1] - centre[1]) * normal[1] +
                    (corner[2] - centre[2]) * normal[2],
                ) / length,
            ),
          );
          if (deviation > input.planarityTolerance) return false;
        }
        return true;
      });
      const snap = snapJointOrigin(
        input.cursor,
        candidates.map(toSnapCandidate),
        input.snapTolerance ?? 5,
      );
      if (!snap) return null;
      // A hole's depth range bounds where along its axis the origin
      // may land; clamp the projection into it.
      const source = candidates.find((candidate) => candidate.id === snap.candidateId);
      if (source?.kind === 'hole' && source.depthRange && snap.axis) {
        const [min, max] = [Math.min(...source.depthRange), Math.max(...source.depthRange)] as [
          number,
          number,
        ];
        const along =
          (snap.origin[0] - source.center[0]) * snap.axis[0] +
          (snap.origin[1] - source.center[1]) * snap.axis[1] +
          (snap.origin[2] - source.center[2]) * snap.axis[2];
        const clamped = Math.min(max, Math.max(min, along));
        if (clamped !== along) {
          snap.origin = [
            source.center[0] + snap.axis[0] * clamped,
            source.center[1] + snap.axis[1] * clamped,
            source.center[2] + snap.axis[2] * clamped,
          ];
          snap.distanceMm = Math.hypot(
            input.cursor[0] - snap.origin[0],
            input.cursor[1] - snap.origin[1],
            input.cursor[2] - snap.origin[2],
          );
        }
      }
      return snap;
    }),
});
