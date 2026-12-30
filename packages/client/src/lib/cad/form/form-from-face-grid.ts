import type { CadFormBody } from '../../cad-types';
import { add } from './add';
import { clampInt } from './clamp-int';
import { finite } from './finite';
import type { Vec3 } from './form-types';
import { gridBody } from './grid-body';
import { scale } from './scale';
import { unit } from './unit';

/** Convert a B-rep face extent (origin + u/v axes) to a form net. */
export function formFromFaceGrid(input: {
  origin?: Vec3 | undefined;
  uAxis?: Vec3 | undefined;
  vAxis?: Vec3 | undefined;
  width?: number | undefined;
  height?: number | undefined;
  segments?: number | undefined;
}): CadFormBody {
  const origin = input.origin ?? [0, 0, 0];
  const u = unit(input.uAxis ?? [1, 0, 0]);
  const v = unit(input.vAxis ?? [0, 1, 0]);
  const width = Math.max(0.1, finite(input.width, 40));
  const height = Math.max(0.1, finite(input.height, 40));
  const seg = clampInt(input.segments, 4, 1, 32);
  return gridBody(seg + 1, seg + 1, (r, c) =>
    add(origin, add(scale(u, (width * c) / seg), scale(v, (height * r) / seg))),
  );
}
