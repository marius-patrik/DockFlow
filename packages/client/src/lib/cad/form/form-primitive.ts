import type { CadFormBody, CadFormPrimitive } from '../../cad-types';
import { add } from './add';
import { clampInt } from './clamp-int';
import { finite } from './finite';
import type { Vec3 } from './form-types';
import { gridBody } from './grid-body';
import { scale } from './scale';
import { unit } from './unit';
import { weldCoincident } from './weld-coincident';

/**
 * Form primitive control net. `size` is the principal extent (mm);
 * segments set net density (Fusion length/width/height faces).
 */
export function formPrimitive(
  kind: CadFormPrimitive,
  size = 40,
  segments = 4,
): { body: CadFormBody; warnings: string[] } {
  const warnings: string[] = [];
  const extent = Math.max(0.1, finite(size, 40));
  const seg = clampInt(segments, 4, 1, 32);
  const half = extent / 2;
  let body: CadFormBody;
  if (kind === 'plane') {
    body = gridBody(seg + 1, seg + 1, (r, c) => [
      -half + (extent * c) / seg,
      -half + (extent * r) / seg,
      0,
    ]);
  } else if (kind === 'box' || kind === 'quadball') {
    const facesDef: Array<(u: number, v: number) => Vec3> = [
      (u, v) => [u, v, half],
      (u, v) => [v, u, -half],
      (u, v) => [u, -half, v],
      (u, v) => [v, half, u],
      (u, v) => [-half, u, v],
      (u, v) => [half, v, u],
    ];
    const vertices: Vec3[] = [];
    const faces: number[][] = [];
    for (const facePoint of facesDef) {
      const base = vertices.length;
      for (let r = 0; r <= seg; r++) {
        for (let c = 0; c <= seg; c++) {
          vertices.push(facePoint(-half + (extent * c) / seg, -half + (extent * r) / seg));
        }
      }
      for (let r = 0; r < seg; r++) {
        for (let c = 0; c < seg; c++) {
          const a = base + r * (seg + 1) + c;
          faces.push([a, a + 1, a + seg + 2, a + seg + 1]);
        }
      }
    }
    body = weldCoincident({
      vertices,
      faces,
      creases: [],
      symmetry: null,
      displayMode: 'smoothBox',
    });
    if (kind === 'quadball') {
      body = {
        ...body,
        vertices: body.vertices.map((v) => scale(unit(v), half)),
      };
    }
  } else if (kind === 'cylinder' || kind === 'pipe') {
    const radial = Math.max(4, seg * 2);
    const bend = kind === 'pipe' ? extent * 0.6 : 0;
    const side = gridBody(
      seg + 1,
      radial,
      (r, c) => {
        const t = r / seg;
        const angle = (2 * Math.PI * c) / radial;
        const centre: Vec3 = [bend * t * t, 0, -half + extent * t];
        return add(centre, [half * 0.5 * Math.cos(angle), half * 0.5 * Math.sin(angle), 0]);
      },
      true,
    );
    if (kind === 'pipe') {
      body = side;
    } else {
      const vertices = [...side.vertices, [0, 0, -half] as Vec3, [0, 0, half] as Vec3];
      const faces = [...side.faces];
      const bottomCentre = vertices.length - 2;
      const topCentre = vertices.length - 1;
      for (let c = 0; c < radial; c++) {
        const next = (c + 1) % radial;
        faces.push([bottomCentre, next, c]);
        const topBase = seg * radial;
        faces.push([topCentre, topBase + c, topBase + next]);
      }
      body = weldCoincident({ ...side, vertices, faces });
    }
  } else if (kind === 'sphere') {
    const radial = Math.max(4, seg * 2);
    body = gridBody(
      seg + 1,
      radial,
      (r, c) => {
        const phi = (Math.PI * r) / seg;
        const theta = (2 * Math.PI * c) / radial;
        return [
          half * Math.sin(phi) * Math.cos(theta),
          half * Math.sin(phi) * Math.sin(theta),
          half * Math.cos(phi),
        ];
      },
      true,
    );
  } else if (kind === 'torus') {
    const radial = Math.max(4, seg * 2);
    const major = half * 0.7;
    const minor = half * 0.3;
    body = gridBody(
      radial,
      radial,
      (r, c) => {
        const theta = (2 * Math.PI * c) / radial;
        const phi = (2 * Math.PI * r) / radial;
        const ring = major + minor * Math.cos(phi);
        return [ring * Math.cos(theta), ring * Math.sin(theta), minor * Math.sin(phi)];
      },
      true,
      true,
    );
  } else {
    warnings.push(`unknown form primitive: ${String(kind)}`);
    body = formPrimitive('box', extent, seg).body;
  }
  return { body, warnings };
}
