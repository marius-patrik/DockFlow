let idCounter = 0;
export function newNodeId(existing: Set<string>): string {
  for (;;) {
    idCounter += 1;
    const id = `n${Date.now().toString(36)}${idCounter.toString(36)}`;
    if (!existing.has(id)) return id;
  }
}
