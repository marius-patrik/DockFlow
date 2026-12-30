export const joinPath = (dir: string, name: string) =>
  dir ? `${dir.replace(/[\\/]+$/, '')}/${name}` : name;
