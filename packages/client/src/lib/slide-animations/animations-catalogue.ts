import { ANIMATION_CATALOGUE, ANIMATION_SOUNDS, EMPHASIS, ENTRANCE, EXIT, PATHS } from './part-01';

export function animationsCatalogue() {
  return {
    effects: ANIMATION_CATALOGUE,
    sounds: ANIMATION_SOUNDS,
    counts: {
      entrance: ENTRANCE.length,
      emphasis: EMPHASIS.length,
      exit: EXIT.length,
      path: PATHS.length,
      total: ANIMATION_CATALOGUE.length,
    },
  };
}
