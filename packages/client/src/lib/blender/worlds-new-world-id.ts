let worldCounter = 0;

export function newWorldId(): string {
  worldCounter += 1;
  return `world:${Date.now().toString(36)}:${worldCounter}`;
}
