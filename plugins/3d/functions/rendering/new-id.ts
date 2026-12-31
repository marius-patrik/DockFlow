let counter = 0;

export const newId = (prefix: string): string =>
  `${prefix}-${Date.now().toString(36)}-${counter++}`;
