export const cleanName = (name: string, fallback: string) => name.trim().slice(0, 200) || fallback;
