let nodeCounter = 0;

export function nextNodeCounter(): number {
  nodeCounter += 1;
  return nodeCounter;
}
