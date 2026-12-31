import { useToolbarContributions } from '@dockflow/lib/toolbar';
import { editableFromBoardFootprint } from '../functions/footprint-editor';
import { newUuid } from '../functions/schematic';
import { KicadSchematicSection } from './KicadSchematicSection';
import { Board3dView } from './kicad/Board3dView';
import { BoardEditor } from './kicad/BoardEditor';
import { CalculatorsPanel } from './kicad/CalculatorsPanel';
import { FieldsPanel } from './kicad/FieldsPanel';
import { FootprintEditor } from './kicad/FootprintEditor';
import { LibrariesPanel } from './kicad/LibrariesPanel';
import { OutputsPanel } from './kicad/OutputsPanel';
import { PreferencesPanel } from './kicad/PreferencesPanel';
import { ProjectPanel } from './kicad/ProjectPanel';
import { ScriptingPanel } from './kicad/ScriptingPanel';
import { SimulationPanel } from './kicad/SimulationPanel';
import { SymbolEditor } from './kicad/SymbolEditor';
import { TransferPanel } from './kicad/TransferPanel';
import { VerificationPanel } from './kicad/VerificationPanel';
import type { KicadPanelState } from './use-kicad-panel-state';

const subEditorLabel = (mode: string) =>
  mode === 'pcb' ? 'PCB' : mode === '3d' ? '3D' : mode[0]?.toUpperCase() + mode.slice(1);

export function KicadPanelSections({ state }: { state: KicadPanelState }) {
  const {
    session,
    preferences,
    schematic,
    setSchematic,
    board,
    setBoard,
    subEditor,
    setSubEditor,
    symbolEditorSeed,
    setSelected,
    footprintEditorSeed,
    setFootprintEditorSeed,
    probeFootprintUuid,
    setProbeFootprintUuid,
    setSelectedIds,
    commitSchematic,
    hierarchyRoot,
    updatePreferences,
    updatePcb,
  } = state;
  // Sub-editor switcher + update live in the global toolbar
  // (PanelToolbar fallback when not placed), not an in-panel row.
  useToolbarContributions('kicad', {
    actions: [
      {
        id: 'kicad.sub-editor',
        label: `PCB: ${subEditorLabel(subEditor)}`,
        submenu: (
          [
            'schematic',
            'pcb',
            'symbol',
            'footprint',
            '3d',
            'calculators',
            'simulation',
            'outputs',
            'transfer',
            'libraries',
            'scripting',
            'preferences',
            'verification',
            'project',
            'fields',
          ] as const
        ).map((mode) => ({
          id: `kicad.sub-editor-${mode}`,
          label: subEditorLabel(mode),
          checked: subEditor === mode,
          onSelect: () => setSubEditor(mode),
        })),
      },
      {
        id: 'kicad.update-pcb',
        label: 'Update PCB from schematic',
        onSelect: updatePcb,
      },
    ],
  });
  return (
    <>
      {subEditor === 'fields' ? (
        <FieldsPanel
          schematic={schematic}
          onChange={setSchematic}
          accountKey={session?.user?.id ?? 'anonymous'}
        />
      ) : subEditor === 'project' ? (
        <ProjectPanel
          board={board}
          schematic={schematic}
          accountKey={session?.user?.id ?? 'anonymous'}
          projectKey={hierarchyRoot.uuid}
          onSchematicChange={(next) => commitSchematic('Title block', next)}
          onBoardChange={setBoard}
        />
      ) : subEditor === 'verification' ? (
        <VerificationPanel />
      ) : subEditor === 'preferences' ? (
        <PreferencesPanel preferences={preferences} onChange={updatePreferences} />
      ) : subEditor === 'calculators' ? (
        <CalculatorsPanel
          accountKey={session?.user?.id ?? 'anonymous'}
          onInsertText={(text) => {
            setSchematic((current) => ({
              ...current,
              labels: [
                ...current.labels,
                { uuid: newUuid(), text, x: 25.4, y: 25.4, kind: 'label' as const },
              ],
            }));
            setBoard((current) => ({
              ...current,
              graphics: [
                ...current.graphics,
                {
                  uuid: newUuid(),
                  kind: 'text' as const,
                  layer: 'F.SilkS',
                  start: [10, 10] as [number, number],
                  end: [10, 10] as [number, number],
                  width: 0.15,
                  text,
                },
              ],
            }));
            setSubEditor('schematic');
          }}
        />
      ) : subEditor === 'outputs' ? (
        <OutputsPanel board={board} schematic={schematic} onBoardChange={setBoard} />
      ) : subEditor === 'transfer' ? (
        <TransferPanel
          board={board}
          schematic={schematic}
          onBoard={setBoard}
          onSchematic={setSchematic}
        />
      ) : subEditor === 'scripting' ? (
        <ScriptingPanel
          board={board}
          schematic={schematic}
          onBoard={setBoard}
          accountKey={session?.user?.id ?? 'anonymous'}
        />
      ) : subEditor === 'libraries' ? (
        <LibrariesPanel accountKey={session?.user?.id ?? 'anonymous'} />
      ) : subEditor === 'simulation' ? (
        <SimulationPanel
          schematic={schematic}
          accountKey={session?.user?.id ?? 'anonymous'}
          projectKey={hierarchyRoot.uuid}
        />
      ) : subEditor === 'symbol' ? (
        <SymbolEditor seed={symbolEditorSeed} preferences={preferences} />
      ) : subEditor === 'footprint' ? (
        <FootprintEditor seed={footprintEditorSeed} preferences={preferences} />
      ) : subEditor === '3d' ? (
        <div className="min-h-0 flex-1">
          <Board3dView
            board={board}
            accountKey={session?.user?.id ?? 'anonymous'}
            onCrossProbe={(reference) => {
              const footprint = board.footprints.find((entry) => entry.reference === reference);
              if (footprint) setProbeFootprintUuid(footprint.uuid);
              const symbol = schematic.symbols.find((entry) => entry.reference === reference);
              if (symbol) {
                setSelected(symbol.uuid);
                setSelectedIds([symbol.uuid]);
              }
            }}
          />
        </div>
      ) : subEditor === 'pcb' ? (
        <div className="min-h-0 flex-1">
          <BoardEditor
            board={board}
            onChange={setBoard}
            onUpdateFromSchematic={updatePcb}
            preferences={preferences}
            probeFootprintUuid={probeFootprintUuid}
            onCrossProbeSchematic={(reference) => {
              const symbol = schematic.symbols.find((entry) => entry.reference === reference);
              if (symbol) {
                setSelected(symbol.uuid);
                setSelectedIds([symbol.uuid]);
              }
              setSubEditor('schematic');
            }}
            onEditFootprint={(footprint) => {
              setFootprintEditorSeed({
                footprint: editableFromBoardFootprint(footprint),
                nonce: Date.now(),
              });
              setSubEditor('footprint');
            }}
          />
        </div>
      ) : (
        <KicadSchematicSection state={state} />
      )}
    </>
  );
}
