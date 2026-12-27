export const quotePg = (name: string) => `"${name.replaceAll('"', '""')}"`;
