import type { ProjectTemplate } from './project-templates';

/** Read a user template manifest (`template.json`) back into a template. */
export function parseUserTemplate(text: string): ProjectTemplate {
  const parsed: unknown = JSON.parse(text);
  if (typeof parsed !== 'object' || parsed === null) throw new Error('Invalid template manifest');
  const record = parsed as Record<string, unknown>;
  if (typeof record.id !== 'string' || typeof record.name !== 'string') {
    throw new Error('Invalid template manifest: id and name are required');
  }
  const board = (record.board ?? {}) as Record<string, unknown>;
  const number = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return {
    id: record.id,
    name: record.name,
    category: 'General',
    description: typeof record.description === 'string' ? record.description : '',
    board: {
      widthMm: number(board.widthMm, 100),
      heightMm: number(board.heightMm, 80),
      thicknessMm: number(board.thicknessMm, 1.6),
      copperLayers: board.copperLayers === 4 ? 4 : 2,
      clearanceMm: number(board.clearanceMm, 0.2),
      trackWidthMm: number(board.trackWidthMm, 0.25),
      viaSizeMm: number(board.viaSizeMm, 0.6),
      viaDrillMm: number(board.viaDrillMm, 0.3),
    },
    variables:
      typeof record.variables === 'object' && record.variables !== null
        ? (record.variables as Record<string, string>)
        : {},
    readme: typeof record.readme === 'string' ? record.readme : '# ${PROJECT}\n',
  };
}
