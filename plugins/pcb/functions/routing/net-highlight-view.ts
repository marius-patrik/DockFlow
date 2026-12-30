import type { Board } from '../board';

/**
 * Net highlighting view state (slice 42): per-net colour override
 * (validated hex), dimming of non-highlighted nets, and isolated view
 * hiding every other net. Canvas and agents share this projection.
 */
export function netHighlightView(
  board: Board,
  highlightNet: number | null,
  colourOverrides: Record<number, string> = {},
  isolated = false,
): Array<{
  netId: number;
  name: string;
  colour: string | null;
  alpha: number;
  visible: boolean;
}> {
  const validColour = (value: string | undefined) =>
    value && /^#[0-9a-fA-F]{6}$/.test(value) ? value : null;
  return board.nets.map((net) => {
    const highlighted = highlightNet !== null && net.id === highlightNet;
    const dimmed = highlightNet !== null && !highlighted;
    return {
      netId: net.id,
      name: net.name,
      colour: validColour(colourOverrides[net.id]),
      alpha: dimmed ? 0.2 : 1,
      visible: !(isolated && dimmed),
    };
  });
}
