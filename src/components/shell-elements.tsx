/**
 * Renderers for shell-layout elements (see lib/shell-layout.ts registry).
 * Each receives the region it was placed in and adapts: bars are horizontal
 * and compact, the sidebar stacks vertically with labels.
 */

/** Split into declaration parts under ./shell-elements/ so no single file is a god-file. */
export type { ShellElementProps } from './shell-elements/part-01';
export { SHELL_ELEMENT_RENDERERS } from './shell-elements/part-02';
