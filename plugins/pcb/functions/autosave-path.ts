import { basename } from './project-lifecycle-basename';
import { dirname } from './project-lifecycle-dirname';
import { joinPath } from './project-lifecycle-join-path';

/** Autosave file name KiCad-style: `~<name>.kicad_sch` beside the original. */
export function autosavePath(path: string): string {
  return joinPath(dirname(path), `~${basename(path)}`);
}
