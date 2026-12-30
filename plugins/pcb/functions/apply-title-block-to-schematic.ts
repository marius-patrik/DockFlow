import { applyTitleBlockEdit } from './apply-title-block-edit';
import type { TitleBlockEdit } from './project-home';
import type { Schematic } from './schematic';

export function applyTitleBlockToSchematic(schematic: Schematic, edit: TitleBlockEdit): Schematic {
  const pageSetup = applyTitleBlockEdit(schematic.pageSetup, edit);
  return { ...schematic, pageSetup, paper: pageSetup.paper };
}
