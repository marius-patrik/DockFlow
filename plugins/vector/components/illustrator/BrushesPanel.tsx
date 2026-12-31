import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { promptText } from '@dockflow/lib/prompt/prompt-text';
import { useState } from 'react';
import {
  applyBrush,
  createBrush,
  deleteUnusedBrushes,
  expandBrushStrokes,
  WIDTH_PROFILES,
} from '../../functions/illustrator/brushes';
import {
  type BrushDef,
  type BrushKind,
  newId,
  type VectorDocument,
  type VectorNode,
} from '../../functions/illustrator/model';

import { panelHeading, panelSection } from './panel-controls';
import { Num } from './panel-controls-num';
import { Sel } from './panel-controls-sel';

/** Brushes panel (parity §11). Actions call the same pure lib the
 * server router wraps as MCP tools. */
export function BrushesPanel({
  doc,
  selection,
  onDoc,
  onStatus,
  currentBrushId,
  onCurrentBrush,
}: {
  doc: VectorDocument;
  selection: VectorNode[];
  onDoc: (doc: VectorDocument) => void;
  onStatus: (status: string) => void;
  currentBrushId: string | null;
  onCurrentBrush: (id: string | null) => void;
}) {
  const [search, setSearch] = useState('');
  const [library, setLibrary] = useState('all');
  const [view, setView] = useState<'grid' | 'list'>('list');
  const libraries = [...new Set(doc.brushes.map((b) => b.library ?? 'Document'))];
  const brushes = doc.brushes.filter(
    (b) =>
      (library === 'all' || (b.library ?? 'Document') === library) &&
      b.name.toLowerCase().includes(search.toLowerCase()),
  );
  const current = doc.brushes.find((b) => b.id === currentBrushId) ?? null;
  const updateBrush = (patch: Partial<BrushDef>) => {
    if (!current) return;
    onDoc({
      ...doc,
      brushes: doc.brushes.map((b) => (b.id === current.id ? { ...b, ...patch } : b)),
    });
    onStatus(`${current.name} updated — strokes using it re-render live`);
  };
  const newBrush = async (kind: BrushKind) => {
    const name = await promptText({ title: 'Brush name', initialValue: `New ${kind} brush` });
    if (!name) return;
    const result = createBrush(
      doc,
      kind,
      name,
      selection.map((n) => n.id),
    );
    onDoc(result.document);
    onCurrentBrush(result.brush.id);
    onStatus(
      kind === 'calligraphic' || kind === 'bristle'
        ? `Created ${name}`
        : `Created ${name} from selected artwork`,
    );
  };
  const applyWidthProfile = (name: string) => {
    const profile =
      WIDTH_PROFILES.find((p) => p.name === name) ?? doc.widthProfiles.find((p) => p.name === name);
    if (!profile || selection.length === 0) return;
    const ids = new Set(selection.map((n) => n.id));
    onDoc({
      ...doc,
      nodes: doc.nodes.map((node) =>
        ids.has(node.id)
          ? {
              ...node,
              appearance: {
                ...node.appearance,
                items: node.appearance.items.map((item) =>
                  item.kind === 'stroke' && item.stroke
                    ? {
                        ...item,
                        stroke: {
                          ...item.stroke,
                          widthPoints: profile.points.length ? profile.points : undefined,
                          widthProfile: name,
                        },
                      }
                    : item,
                ),
              },
            }
          : node,
      ),
    });
    onStatus(`Width profile ${name} applied`);
  };
  return (
    <div className={panelSection}>
      <div className="flex gap-1">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search brushes"
          aria-label="Search brushes"
          className="min-w-0 flex-1 rounded border bg-transparent px-2 py-1 text-xs"
        />
        <ChoiceSelect
          value={library}
          aria-label="Brush library"
          className="rounded border bg-transparent px-1 text-xs"
          onValueChange={(e) => setLibrary(e)}
        >
          <option value="all">All libraries</option>
          {libraries.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </ChoiceSelect>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setView(view === 'grid' ? 'list' : 'grid')}
        >
          {view === 'grid' ? 'List' : 'Grid'}
        </Button>
      </div>
      <div className={view === 'grid' ? 'grid grid-cols-3 gap-1' : 'space-y-1'}>
        {brushes.map((brush) => (
          <Button
            variant="secondary"
            size="sm"
            key={brush.id}
            type="button"
            aria-pressed={brush.id === currentBrushId}
            data-highlight-active={brush.id === currentBrushId || undefined}
            className="rounded border px-2 py-1 text-start text-xs"
            onClick={() => onCurrentBrush(brush.id)}
            onDoubleClick={() => {
              if (selection.length) {
                onDoc(
                  applyBrush(
                    doc,
                    selection.map((n) => n.id),
                    brush.id,
                  ),
                );
                onStatus(`${brush.name} applied`);
              }
            }}
          >
            <span className="block truncate font-medium">{brush.name}</span>
            <span className="text-muted-foreground">{brush.kind}</span>
          </Button>
        ))}
        {brushes.length === 0 && <p className="text-xs text-muted-foreground">No brushes match.</p>}
      </div>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          disabled={!current || selection.length === 0}
          onClick={() => {
            if (current)
              onDoc(
                applyBrush(
                  doc,
                  selection.map((n) => n.id),
                  current.id,
                ),
              );
          }}
        >
          Apply to selection
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={selection.length === 0}
          onClick={() =>
            onDoc(
              applyBrush(
                doc,
                selection.map((n) => n.id),
                null,
              ),
            )
          }
        >
          Remove brush stroke
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={selection.length === 0}
          onClick={() =>
            onDoc(
              expandBrushStrokes(
                doc,
                selection.map((n) => n.id),
              ),
            )
          }
        >
          Expand brush stroke
        </Button>
      </div>
      <div>
        <p className={panelHeading}>New brush</p>
        <div className="mt-1 flex flex-wrap gap-1">
          {(['calligraphic', 'bristle', 'scatter', 'art', 'pattern'] as BrushKind[]).map((kind) => (
            <Button key={kind} size="sm" variant="outline" onClick={() => void newBrush(kind)}>
              {kind}
            </Button>
          ))}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Scatter/art/pattern brushes take the selected artwork; calligraphic/bristle start from
          scratch.
        </p>
      </div>
      {current && (
        <div className="space-y-1">
          <p className={panelHeading}>Brush options — {current.name}</p>
          {(current.kind === 'calligraphic' || current.kind === 'bristle') && (
            <>
              <Num
                label="Angle °"
                value={current.angle}
                onCommit={(v) => updateBrush({ angle: v })}
              />
              <Num
                label="Roundness %"
                value={current.roundness}
                onCommit={(v) => updateBrush({ roundness: v })}
              />
              <Num
                label="Diameter pt"
                value={current.diameter}
                onCommit={(v) => updateBrush({ diameter: v })}
              />
            </>
          )}
          <Sel
            label="Variation"
            value={current.variation}
            options={[
              ['fixed', 'Fixed'],
              ['random', 'Random'],
              ['pressure', 'Pressure'],
              ['tilt', 'Tilt'],
              ['bearing', 'Bearing'],
              ['rotation', 'Rotation'],
            ]}
            onCommit={(v) => updateBrush({ variation: v })}
          />
          <Num
            label="Variation %"
            value={current.variationAmount}
            onCommit={(v) => updateBrush({ variationAmount: v })}
          />
          {current.kind === 'scatter' && (
            <>
              <Num label="Size %" value={current.size} onCommit={(v) => updateBrush({ size: v })} />
              <Num
                label="Spacing %"
                value={current.spacing}
                onCommit={(v) => updateBrush({ spacing: v })}
              />
              <Num
                label="Scatter %"
                value={current.scatter}
                onCommit={(v) => updateBrush({ scatter: v })}
              />
              <Num
                label="Rotation °"
                value={current.rotation}
                onCommit={(v) => updateBrush({ rotation: v })}
              />
              <Sel
                label="Rotation relative to"
                value={current.rotationRelative}
                options={[
                  ['path', 'Path'],
                  ['page', 'Page'],
                ]}
                onCommit={(v) => updateBrush({ rotationRelative: v })}
              />
            </>
          )}
          {current.kind === 'art' && (
            <>
              <Sel
                label="Direction"
                value={current.direction}
                options={[
                  ['left-to-right', 'Left to right'],
                  ['right-to-left', 'Right to left'],
                  ['top-to-bottom', 'Top to bottom'],
                  ['bottom-to-top', 'Bottom to top'],
                ]}
                onCommit={(v) => updateBrush({ direction: v })}
              />
              <Sel
                label="Scale"
                value={current.scaleMode}
                options={[
                  ['stretch', 'Stretch to fit'],
                  ['proportional', 'Scale proportionally'],
                  ['between-guides', 'Stretch between guides'],
                ]}
                onCommit={(v) => updateBrush({ scaleMode: v })}
              />
              <Sel
                label="Overlap"
                value={current.overlap}
                options={[
                  ['none', 'Do not overlap'],
                  ['overlap', 'Overlap'],
                  ['adjust', 'Adjust width'],
                ]}
                onCommit={(v) => updateBrush({ overlap: v })}
              />
            </>
          )}
          {current.kind === 'pattern' && (
            <>
              <Sel
                label="Fit"
                value={current.fit}
                options={[
                  ['stretch', 'Stretch to fit'],
                  ['add-space', 'Add space to fit'],
                  ['approximate', 'Approximate path'],
                ]}
                onCommit={(v) => updateBrush({ fit: v })}
              />
              <Num
                label="Tile scale %"
                value={current.tileScale}
                onCommit={(v) => updateBrush({ tileScale: v })}
              />
            </>
          )}
          {current.kind === 'bristle' && (
            <>
              <Sel
                label="Shape"
                value={current.bristleShape}
                options={[
                  ['round', 'Round'],
                  ['flat', 'Flat'],
                  ['fan', 'Fan'],
                ]}
                onCommit={(v) => updateBrush({ bristleShape: v })}
              />
              <Num
                label="Length %"
                value={current.bristleLength}
                onCommit={(v) => updateBrush({ bristleLength: v })}
              />
              <Num
                label="Density %"
                value={current.density}
                onCommit={(v) => updateBrush({ density: v })}
              />
              <Num
                label="Thickness %"
                value={current.thickness}
                onCommit={(v) => updateBrush({ thickness: v })}
              />
              <Num
                label="Paint opacity %"
                value={current.paintOpacity}
                onCommit={(v) => updateBrush({ paintOpacity: v })}
              />
              <Num
                label="Stiffness %"
                value={current.stiffness}
                onCommit={(v) => updateBrush({ stiffness: v })}
              />
            </>
          )}
          <Sel
            label="Colourisation"
            value={current.colorization}
            options={[
              ['none', 'None'],
              ['tints', 'Tints'],
              ['tints-shades', 'Tints and shades'],
              ['hue-shift', 'Hue shift'],
            ]}
            onCommit={(v) => updateBrush({ colorization: v })}
          />
        </div>
      )}
      <div className="space-y-1">
        <p className={panelHeading}>Width profile</p>
        <div className="flex flex-wrap gap-1">
          {[...WIDTH_PROFILES.map((p) => p.name), ...doc.widthProfiles.map((p) => p.name)].map(
            (name) => (
              <Button
                key={name}
                size="sm"
                variant="outline"
                disabled={selection.length === 0}
                onClick={() => applyWidthProfile(name)}
              >
                {name}
              </Button>
            ),
          )}
          <Button
            size="sm"
            variant="ghost"
            disabled={selection.length === 0}
            onClick={async () => {
              const name = await promptText({ title: 'Width profile name' });
              const points = selection[0]?.appearance.items.find((i) => i.kind === 'stroke')?.stroke
                ?.widthPoints;
              if (name && points) {
                onDoc({
                  ...doc,
                  widthProfiles: [
                    ...doc.widthProfiles,
                    { id: newId('width-profile'), name, points },
                  ],
                });
                onStatus(`Saved width profile ${name}`);
              } else onStatus('Select a stroke with width points first (Width tool, Shift+W)');
            }}
          >
            Save profile…
          </Button>
        </div>
      </div>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => {
          onDoc(deleteUnusedBrushes(doc));
          onStatus('Unused brushes deleted');
        }}
      >
        Delete unused brushes
      </Button>
    </div>
  );
}
