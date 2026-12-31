export const layerSet = (colours: string[]): Record<string, string> => {
  const names = [
    'F.Cu',
    'B.Cu',
    'In1.Cu',
    'In2.Cu',
    'F.SilkS',
    'B.SilkS',
    'F.Mask',
    'B.Mask',
    'Edge.Cuts',
    'F.CrtYd',
    'B.CrtYd',
    'F.Fab',
    'B.Fab',
    'Dwgs.User',
    'Cmts.User',
  ];
  return Object.fromEntries(names.map((name, index) => [name, colours[index % colours.length]!]));
};
