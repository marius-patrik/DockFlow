export const mirrorBoneName = (name: string): string => {
  const swaps: Array<[RegExp, string]> = [
    [/\.L$/, '.R'],
    [/\.R$/, '.L'],
    [/_L$/, '_R'],
    [/_R$/, '_L'],
    [/\.l$/, '.r'],
    [/\.r$/, '.l'],
    [/Left/, 'Right'],
    [/Right/, 'Left'],
    [/left/, 'right'],
    [/right/, 'left'],
  ];
  for (const [pattern, replacement] of swaps) {
    if (pattern.test(name)) return name.replace(pattern, replacement);
  }
  return name;
};
