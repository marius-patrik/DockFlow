import type { AnchorRef } from './selection';

export const refKey = (ref: AnchorRef) => `${ref.nodeId}:${ref.subpath}:${ref.anchor}`;
