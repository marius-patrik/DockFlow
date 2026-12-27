export const quoteSqlite = (name: string) => `"${name.replaceAll('"', '""')}"`;
