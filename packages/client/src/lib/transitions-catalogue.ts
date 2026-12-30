import { TRANSITION_CATALOGUE, TRANSITION_SOUNDS } from './slide-transitions';

export function transitionsCatalogue() {
  return {
    transitions: TRANSITION_CATALOGUE,
    sounds: TRANSITION_SOUNDS,
    subtle: TRANSITION_CATALOGUE.filter((t) => t.category === 'subtle').map((t) => t.kind),
    exciting: TRANSITION_CATALOGUE.filter((t) => t.category === 'exciting').map((t) => t.kind),
  };
}
