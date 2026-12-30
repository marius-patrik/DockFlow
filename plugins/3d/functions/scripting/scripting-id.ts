let counter = 0;

export const scriptingId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${counter++}`;
