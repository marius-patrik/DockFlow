let groupCounter = 0;

export function newGroupId(): string {
  groupCounter += 1;
  return `group:${Date.now().toString(36)}:${groupCounter}`;
}
