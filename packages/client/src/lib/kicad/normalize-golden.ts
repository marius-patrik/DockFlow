/** Strip volatile header lines (plot dates) before golden comparison. */
export const normalizeGolden = (text: string): string =>
  text.replace(/^.*\bdate \d{4}-\d{2}-\d{2}T[\d:.]+Z.*$/gm, ';date <normalized>');
