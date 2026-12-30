let autoId = 0;

export const nextId = (prefix: string) => `${prefix}-${++autoId}`;
