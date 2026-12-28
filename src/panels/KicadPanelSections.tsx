import { Board3dView } from '@/components/kicad/Board3dView';
import { BoardEditor } from '@/components/kicad/BoardEditor';
import { CalculatorsPanel } from '@/components/kicad/CalculatorsPanel';
import { FieldsPanel } from '@/components/kicad/FieldsPanel';
import { FootprintEditor } from '@/components/kicad/FootprintEditor';
import { LibrariesPanel } from '@/components/kicad/LibrariesPanel';
import { OutputsPanel } from '@/components/kicad/OutputsPanel';
import { PreferencesPanel } from '@/components/kicad/PreferencesPanel';
import { ProjectPanel } from '@/components/kicad/ProjectPanel';
import { ScriptingPanel } from '@/components/kicad/ScriptingPanel';
import { SimulationPanel } from '@/components/kicad/SimulationPanel';
import { SymbolEditor } from '@/components/kicad/SymbolEditor';
import { TransferPanel } from '@/components/kicad/TransferPanel';
import { VerificationPanel } from '@/components/kicad/VerificationPanel';
import { Button } from '@/components/ui/button';
import { handleRovingKeyDown } from '@/lib/accessibility/handle-roving-key-down';
import { pcbTouchTargetMinHeightPx } from '@/lib/kicad/customisation';
import { editableFromBoardFootprint } from '@/lib/kicad/footprint-editor';
import { newUuid } from '@/lib/kicad/schematic';
import type { KicadPanelState } from '@/panels/use-kicad-panel-state';
import { KicadSchematicSection } from './KicadSchematicSection';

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
    updatePreferences,
    updatePcb,
  } = state;
  return (
    <>
      <div
        className="flex shrink-0 gap-1 border-b p-1"
        role="tablist"
        aria-label="PCB sub-editors"
        onKeyDown={(event) => handleRovingKeyDown(event, '[role="tab"]')}
      >
        {(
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
        ).map((mode) => (
          <Button
            key={mode}
            size="sm"
            role="tab"
            aria-selected={subEditor === mode}
            tabIndex={subEditor === mode ? 0 : -1}
            variant={subEditor === mode ? 'default' : 'ghost'}
            style={{ minHeight: pcbTouchTargetMinHeightPx(preferences) }}
            onClick={() => setSubEditor(mode)}
          >
            {subEditorLabel(mode)}
          </Button>
        ))}
        <Button size="sm" variant="ghost" onClick={updatePcb}>
          Update PCB from schematic
        </Button>
      </div>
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
        <OutputsPanel board={board} schematic={schematic} />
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
        <SimulationPanel schematic={schematic} accountKey={session?.user?.id ?? 'anonymous'} />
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
