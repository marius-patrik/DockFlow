import { defaultPrincipled } from './default-principled';
import { linearToHex } from './linear-to-hex';
import { normalizeMaterial } from './normalize-material';
import type { BlenderMaterial } from './scene-types';

export function defaultMaterial(
  id: string,
  name: string,
  patch: Partial<BlenderMaterial> = {},
): BlenderMaterial {
  const principled = defaultPrincipled(patch.principled);
  return normalizeMaterial({
    id,
    name,
    useNodes: true,
    blendMode: 'opaque',
    shadowMode: 'opaque',
    backfaceCulling: false,
    transparentShadow: false,
    passIndex: 0,
    lineArtAlpha: 1,
    displacementMethod: 'bump',
    displacementMidlevel: 0.5,
    displacementScale: 1,
    viewportColor: linearToHex(principled.baseColor),
    preview: 'sphere',
    fakeUser: false,
    ...patch,
    principled,
  });
}
