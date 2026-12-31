import type { BoardGraphic } from '@dockflow/lib/pcb/board';
import { normalizeGraphic } from '@dockflow/lib/pcb/board-graphics/normalize-graphic';

export const createGraphic = (input: unknown): BoardGraphic => normalizeGraphic(input);
