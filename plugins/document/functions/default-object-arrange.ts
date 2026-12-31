import type { ObjectArrange } from './arrange';

export function defaultObjectArrange(): ObjectArrange {
  return {
    name: '',
    wrap: 'inline',
    wrapSide: 'both',
    wrapPoints: [],
    distanceCm: { top: 0, bottom: 0, left: 0.32, right: 0.32 },
    horizontal: { relativeTo: 'column', align: 'left', offsetCm: 0 },
    vertical: { relativeTo: 'paragraph', align: 'top', offsetCm: 0 },
    zOrder: 0,
    hidden: false,
    groupId: null,
    rotation: 0,
    flipH: false,
    flipV: false,
    widthCm: null,
    heightCm: null,
    lockAspect: false,
    relativeWidth: null,
    relativeHeight: null,
    moveWithText: true,
    lockAnchor: false,
    anchorParagraph: -1,
  };
}
