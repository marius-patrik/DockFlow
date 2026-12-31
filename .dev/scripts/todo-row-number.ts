export const todoRowNumber = (cells: string[]) => cells[0]!.match(/^(\d+)\.\s+/)?.[1] ?? '';
