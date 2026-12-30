import { updateBoardFromSchematic } from '@dockflow/plugin-pcb/functions/board';
import { resolvePcbReducedMotion } from '@dockflow/plugin-pcb/functions/customisation';
import type { CSSProperties } from 'react';
import { SignInRequired } from '@/components/PanelStates';
import { PanelSkeleton } from '@/components/panel-states/PanelSkeleton';
import { KicadPanelSections } from './KicadPanelSections';
import { useKicadPanelCommands } from './use-kicad-panel-commands';
import { type KicadPanelState, useKicadPanelState } from './use-kicad-panel-state';
import { useKicadSchematicCanvas } from './use-kicad-schematic-canvas';

/**
 * KiCad panel slice 1 (.agents/notes/plans/kicad-editor.md §9.1-2): schematic
 * editor over the native .kicad_sch model — symbol library sidebar,
 * placement, orthogonal wiring, labels, ERC/netlist status, import and
 * export of real KiCad files. Tools live in the global toolbar.
 */
export function KicadPanel() {
  const base = useKicadPanelState();
  const { schematic, setBoard, setSubEditor, preferences } = base;
  const hitSymbol = (x: number, y: number) =>
    [...schematic.symbols]
      .reverse()
      .find((symbol) => Math.abs(symbol.x - x) <= 7.62 && Math.abs(symbol.y - y) <= 7.62);
  const updatePcb = () => {
    setBoard((current) => updateBoardFromSchematic(current, schematic).board);
    setSubEditor('pcb');
  };
  const pcbReducedMotion = resolvePcbReducedMotion(
    preferences,
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const state: KicadPanelState = { ...base, hitSymbol, updatePcb, pcbReducedMotion };
  useKicadPanelCommands(state);
  useKicadSchematicCanvas(state);
  if (state.isPending) return <PanelSkeleton layout="detail" stage="Loading PCB…" />;
  if (!state.session) return <SignInRequired />;
  return (
    <div
      className="flex h-full min-h-0 flex-col"
      data-pcb-reduced-motion={pcbReducedMotion ? 'reduce' : 'full'}
      style={pcbReducedMotion ? ({ '--pcb-motion-duration': '0ms' } as CSSProperties) : undefined}
    >
      <KicadPanelSections state={state} />
    </div>
  );
}
