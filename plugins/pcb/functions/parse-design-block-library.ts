import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { DesignBlock } from './schematic-design-blocks';

export function parseDesignBlockLibrary(text: string): DesignBlock[] {
  try {
    const parsed = JSON.parse(text) as { blocks?: unknown };
    const blocks = Array.isArray(parsed?.blocks)
      ? parsed.blocks
      : Array.isArray(parsed)
        ? parsed
        : [];
    return blocks.filter(
      (block): block is DesignBlock =>
        Boolean(block) &&
        typeof (block as DesignBlock).name === 'string' &&
        Array.isArray((block as DesignBlock).symbols) &&
        Array.isArray((block as DesignBlock).wires),
    );
  } catch (error) {
    ignoreCaughtError(
      'parse design block library',
      error,
      'a non-JSON library reads as no design blocks',
    );
    return [];
  }
}
