import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { requestConfirm } from '@dockflow/lib/confirm/request-confirm';
import { useState } from 'react';
import { activeArtboard } from '../../functions/illustrator/active-artboard';
import { allArtboardPresets } from '../../functions/illustrator/all-artboard-presets';
import { applyLayerComp } from '../../functions/illustrator/apply-layer-comp';
import { arrangeNode } from '../../functions/illustrator/arrange-node';
import { captureLayerComp } from '../../functions/illustrator/capture-layer-comp';
import { collectInNewLayer } from '../../functions/illustrator/collect-in-new-layer';
import { convertRectangleToArtboard } from '../../functions/illustrator/convert-rectangle-to-artboard';
import { createArtboard } from '../../functions/illustrator/create-artboard';
import { createLayer } from '../../functions/illustrator/create-layer';
import { deleteArtboard } from '../../functions/illustrator/delete-artboard';
import { deleteLayer } from '../../functions/illustrator/delete-layer';
import { duplicateArtboard } from '../../functions/illustrator/duplicate-artboard';
import { duplicateLayer } from '../../functions/illustrator/duplicate-layer';
import { fitArtboardToArtwork } from '../../functions/illustrator/fit-artboard-to-artwork';
import { flattenArtwork } from '../../functions/illustrator/flatten-artwork';
import { groupNodes } from '../../functions/illustrator/group-nodes';
import { isolateLayerVisibility } from '../../functions/illustrator/isolate-layer-visibility';
import { layerNodes } from '../../functions/illustrator/layer-nodes';
import { layerTree } from '../../functions/illustrator/layer-tree';
import { lockAllAbove } from '../../functions/illustrator/lock-all-above';
import { lockOtherLayers } from '../../functions/illustrator/lock-other-layers';
import { mergeLayers } from '../../functions/illustrator/merge-layers';
import {
  defaultLayer,
  type VectorDocument,
  type VectorNode,
} from '../../functions/illustrator/model';
import { navigateArtboard } from '../../functions/illustrator/navigate-artboard';
import { pasteOnAllArtboards } from '../../functions/illustrator/paste-on-all-artboards';
import { rearrangeArtboards } from '../../functions/illustrator/rearrange-artboards';
import { releaseArtboardsToRectangles } from '../../functions/illustrator/release-artboards-to-rectangles';
import { releaseToLayers } from '../../functions/illustrator/release-to-layers';
import { reorderArtboard } from '../../functions/illustrator/reorder-artboard';
import { sendToLayer } from '../../functions/illustrator/send-to-layer';
import { ungroupNode } from '../../functions/illustrator/ungroup-node';
import { updateArtboard } from '../../functions/illustrator/update-artboard';
import { updateLayer } from '../../functions/illustrator/update-layer';
import { getVectorHost } from '../vector-host/get-vector-host';
import { panelHeading, panelSection } from './panel-controls';
import { Num } from './panel-controls-num';
import { Sel } from './panel-controls-sel';

/**
 * Artboards + Layers panels (parity §2/§13): one sidebar surface over
 * the shared structure engine; every control commits a whole document.
 */
export function StructurePanel({
  doc,
  selection,
  selectedIds,
  onDoc,
  onSelect,
  onStatus,
  onZoom,
}: {
  doc: VectorDocument;
  selection: VectorNode[];
  selectedIds: string[];
  onDoc: (doc: VectorDocument) => void;
  onSelect: (id: string | null, shift?: boolean | undefined) => void;
  onStatus: (status: string) => void;
  onZoom: (mode: 'fit-board' | 'fit-all' | 'actual') => void;
}) {
  const [preset, setPreset] = useState('A4');
  const [columns, setColumns] = useState(2);
  const [spacing, setSpacing] = useState(40);
  const [query, setQuery] = useState('');
  const [moveArtwork, setMoveArtwork] = useState(true);
  const board = activeArtboard(doc);
  const presets = allArtboardPresets(doc);
  const rows = layerTree(doc, selectedIds).filter(
    (row) => !query || row.layer.name.toLowerCase().includes(query.toLowerCase()),
  );
  const activeLayer =
    doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0] ?? defaultLayer();
  const small = 'h-6 shrink-0 px-1.5 text-caption';
  return (
    <div>
      <section className={panelSection} aria-label="Artboards">
        <h3 className={panelHeading}>Artboards ({doc.artboards.length})</h3>
        <div className="flex items-center gap-1">
          <ChoiceSelect
            aria-label="Artboard preset"
            className="min-w-0 flex-1 rounded border bg-transparent px-1 py-0.5 text-xs"
            value={preset}
            onValueChange={(e) => setPreset(e)}
          >
            {presets.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name} · {p.width}×{p.height}
              </option>
            ))}
          </ChoiceSelect>
          <Button
            size="sm"
            className={small}
            onClick={() => onDoc(createArtboard(doc, { preset }))}
          >
            Add
          </Button>
        </div>
        <div className="max-h-40 space-y-0.5 overflow-auto">
          {doc.artboards.map((b, index) => (
            <div
              key={b.id}
              data-highlight-active={b.id === board.id || undefined}
              className="flex items-center gap-1 rounded px-1 py-0.5 text-xs"
            >
              <Button
                variant="plain"
                size="none"
                type="button"
                className="min-w-0 flex-1 justify-start truncate text-start"
                onClick={() => onDoc({ ...doc, activeArtboardId: b.id })}
              >
                {index + 1}. {b.name} · {Math.round(b.width)}×{Math.round(b.height)}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className={small}
                aria-label={`Move ${b.name} earlier`}
                onClick={() => onDoc(reorderArtboard(doc, b.id, index - 1))}
              >
                ↑
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className={small}
                aria-label={`Duplicate ${b.name} with artwork`}
                onClick={() => onDoc(duplicateArtboard(doc, b.id, { copyArtwork: true }))}
              >
                ⧉
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className={small}
                aria-label={`Delete ${b.name}`}
                onClick={async () =>
                  onDoc(
                    deleteArtboard(doc, b.id, {
                      deleteArtwork: await requestConfirm({
                        title: getVectorHost().translate(
                          'confirmDialog.deleteArtboardArtworkTitle',
                        ),
                        actionLabel: getVectorHost().translate('confirmDialog.deleteArtworkToo'),
                        cancelLabel: getVectorHost().translate('confirmDialog.keepArtwork'),
                        destructive: true,
                      }),
                    }),
                  )
                }
              >
                ×
              </Button>
            </div>
          ))}
        </div>
        <label className="flex items-center justify-between gap-2 text-xs">
          <span className="text-muted-foreground">Name</span>
          <Input
            className="w-36 rounded border bg-transparent px-1 py-0.5"
            defaultValue={board.name}
            key={board.id + board.name}
            onBlur={(e) => onDoc(updateArtboard(doc, board.id, { name: e.target.value }))}
          />
        </label>
        <Num
          label="X"
          value={Math.round(board.x)}
          onCommit={(x) => onDoc(updateArtboard(doc, board.id, { x }))}
        />
        <Num
          label="Y"
          value={Math.round(board.y)}
          onCommit={(y) => onDoc(updateArtboard(doc, board.id, { y }))}
        />
        <Num
          label="Width"
          value={Math.round(board.width)}
          onCommit={(width) => onDoc(updateArtboard(doc, board.id, { width, referencePoint: 4 }))}
        />
        <Num
          label="Height"
          value={Math.round(board.height)}
          onCommit={(height) => onDoc(updateArtboard(doc, board.id, { height, referencePoint: 4 }))}
        />
        <div className="flex flex-wrap gap-1">
          {(
            [
              ['showCenterMark', 'Centre mark'],
              ['showCrossHairs', 'Cross hairs'],
              ['videoSafeAreas', 'Video safe'],
              ['fadeOutside', 'Fade outside'],
            ] as const
          ).map(([key, label]) => (
            <Button
              key={key}
              size="sm"
              variant={board[key] ? 'default' : 'outline'}
              className={small}
              aria-pressed={Boolean(board[key])}
              onClick={() => onDoc(updateArtboard(doc, board.id, { [key]: !board[key] }))}
            >
              {label}
            </Button>
          ))}
          <Button
            size="sm"
            variant={doc.viewPrefs.showArtboardNames ? 'default' : 'outline'}
            className={small}
            aria-pressed={doc.viewPrefs.showArtboardNames}
            onClick={() =>
              onDoc({
                ...doc,
                viewPrefs: {
                  ...doc.viewPrefs,
                  showArtboardNames: !doc.viewPrefs.showArtboardNames,
                },
              })
            }
          >
            Names on canvas
          </Button>
        </div>
        <div className="flex flex-wrap gap-1">
          {(['first', 'prev', 'next', 'last'] as const).map((direction) => (
            <Button
              key={direction}
              size="sm"
              variant="outline"
              className={small}
              onClick={() => onDoc(navigateArtboard(doc, direction))}
            >
              {direction}
            </Button>
          ))}
          <Button size="sm" variant="outline" className={small} onClick={() => onZoom('fit-board')}>
            Fit board
          </Button>
          <Button size="sm" variant="outline" className={small} onClick={() => onZoom('fit-all')}>
            Fit all
          </Button>
          <Button size="sm" variant="outline" className={small} onClick={() => onZoom('actual')}>
            Actual size
          </Button>
        </div>
        <Num label="Rearrange columns" value={columns} onCommit={setColumns} />
        <Num label="Spacing" value={spacing} onCommit={setSpacing} />
        <label className="flex items-center gap-2 text-xs">
          <Checkbox checked={moveArtwork} onCheckedChange={(e) => setMoveArtwork(e)} />
          Move artwork with artboards
        </label>
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            className={small}
            onClick={() => onDoc(rearrangeArtboards(doc, { columns, spacing, moveArtwork }))}
          >
            Rearrange all
          </Button>
          <Button
            size="sm"
            variant="outline"
            className={small}
            onClick={() => onDoc(fitArtboardToArtwork(doc, board.id))}
          >
            Fit to artwork
          </Button>
          <Button
            size="sm"
            variant="outline"
            className={small}
            disabled={selection.length === 0}
            onClick={() => onDoc(fitArtboardToArtwork(doc, board.id, selectedIds))}
          >
            Fit to selection
          </Button>
          <Button
            size="sm"
            variant="outline"
            className={small}
            disabled={selection[0]?.kind !== 'shape'}
            onClick={() => selection[0] && onDoc(convertRectangleToArtboard(doc, selection[0].id))}
          >
            Rectangle → artboard
          </Button>
          <Button
            size="sm"
            variant="outline"
            className={small}
            onClick={() => onDoc(releaseArtboardsToRectangles(doc))}
          >
            Release to rectangles
          </Button>
          <Button
            size="sm"
            variant="outline"
            className={small}
            disabled={selection.length === 0}
            onClick={() => onDoc(pasteOnAllArtboards(doc, selectedIds))}
          >
            Paste on all artboards
          </Button>
          <Button
            size="sm"
            variant="outline"
            className={small}
            onClick={() => {
              onDoc({
                ...doc,
                artboardPresets: [
                  ...doc.artboardPresets,
                  {
                    id: `preset-${Date.now()}`,
                    name: board.name,
                    width: board.width,
                    height: board.height,
                  },
                ],
              });
              onStatus(`Saved preset ${board.name}`);
            }}
          >
            Save as preset
          </Button>
        </div>
      </section>

      <section className={panelSection} aria-label="Layers">
        <h3 className={panelHeading}>Layers</h3>
        <Input
          aria-label="Search layers"
          placeholder="Search layers…"
          className="w-full rounded border bg-transparent px-2 py-1 text-xs"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="space-y-0.5">
          {rows.map(({ layer, depth, nodeCount, selectedCount }) => (
            <div
              key={layer.id}
              data-highlight-active={layer.id === doc.activeLayerId || undefined}
              className="flex items-center gap-1 rounded px-1 py-0.5 text-xs"
              style={{ marginInlineStart: depth * 14 }}
            >
              <Button
                variant="ghost"
                size="default"
                type="button"
                aria-label={`${layer.visible ? 'Hide' : 'Show'} ${layer.name} (Alt-click isolates, Ctrl-click outline)`}
                onClick={(e) => {
                  if (e.altKey) onDoc(isolateLayerVisibility(doc, layer.id));
                  else if (e.ctrlKey || e.metaKey)
                    onDoc(updateLayer(doc, layer.id, { outline: !layer.outline }));
                  else onDoc(updateLayer(doc, layer.id, { visible: !layer.visible }));
                }}
              >
                {layer.outline ? '◐' : layer.visible ? '👁' : '—'}
              </Button>
              <Button
                variant="ghost"
                size="default"
                type="button"
                aria-label={`${layer.locked ? 'Unlock' : 'Lock'} ${layer.name} (Alt-click locks others)`}
                onClick={(e) =>
                  onDoc(
                    e.altKey
                      ? lockOtherLayers(doc, layer.id)
                      : updateLayer(doc, layer.id, { locked: !layer.locked }),
                  )
                }
              >
                {layer.locked || layer.template ? '🔒' : '🔓'}
              </Button>
              <span
                aria-hidden="true"
                className="size-2.5 shrink-0 rounded-full border"
                style={{ background: layer.color }}
              />
              <Button
                variant="plain"
                size="none"
                type="button"
                className="min-w-0 flex-1 justify-start truncate text-start"
                aria-pressed={layer.id === doc.activeLayerId}
                onClick={() => onDoc({ ...doc, activeLayerId: layer.id })}
              >
                {layer.name}
                {layer.template ? ' (template)' : ''} · {nodeCount}
              </Button>
              {selectedCount > 0 && (
                <span
                  className="size-2.5 shrink-0"
                  style={{ background: layer.color }}
                  aria-hidden="true"
                />
              )}
              <span aria-hidden="true">{layer.id === doc.activeLayerId ? '◎' : '○'}</span>
            </div>
          ))}
        </div>
        <label className="flex items-center justify-between gap-2 text-xs">
          <span className="text-muted-foreground">Layer name</span>
          <Input
            className="w-36 rounded border bg-transparent px-1 py-0.5"
            defaultValue={activeLayer.name}
            key={activeLayer.id + activeLayer.name}
            onBlur={(e) => onDoc(updateLayer(doc, activeLayer.id, { name: e.target.value }))}
          />
        </label>
        <Sel
          label="Selection colour"
          value={activeLayer.color}
          options={[
            ['#4f8ff7', 'Blue'],
            ['#e03131', 'Red'],
            ['#2f9e44', 'Green'],
            ['#f08c00', 'Orange'],
            ['#7048e8', 'Violet'],
            ['#e64980', 'Pink'],
          ]}
          onCommit={(color) => onDoc(updateLayer(doc, activeLayer.id, { color }))}
        />
        <div className="flex flex-wrap gap-1">
          {(
            [
              ['template', 'Template'],
              ['print', 'Print'],
              ['preview', 'Preview'],
              ['outline', 'Outline'],
            ] as const
          ).map(([key, label]) => (
            <Button
              key={key}
              size="sm"
              variant={activeLayer[key] ? 'default' : 'outline'}
              className={small}
              aria-pressed={activeLayer[key]}
              onClick={() => onDoc(updateLayer(doc, activeLayer.id, { [key]: !activeLayer[key] }))}
            >
              {label}
            </Button>
          ))}
        </div>
        <Num
          label="Dim images %"
          value={activeLayer.dimImages}
          onCommit={(dimImages) => onDoc(updateLayer(doc, activeLayer.id, { dimImages }))}
        />
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            className={small}
            onClick={() => onDoc(createLayer(doc))}
          >
            New layer
          </Button>
          <Button
            size="sm"
            variant="outline"
            className={small}
            onClick={() => onDoc(createLayer(doc, { parentId: activeLayer.id }))}
          >
            New sublayer
          </Button>
          <Button
            size="sm"
            variant="outline"
            className={small}
            onClick={() => onDoc(createLayer(doc, { template: true, name: 'Template' }))}
          >
            Template layer
          </Button>
          <Button
            size="sm"
            variant="outline"
            className={small}
            onClick={() => onDoc(duplicateLayer(doc, activeLayer.id))}
          >
            Duplicate
          </Button>
          <Button
            size="sm"
            variant="outline"
            className={small}
            onClick={async () =>
              onDoc(
                deleteLayer(doc, activeLayer.id, {
                  deleteArtwork: await requestConfirm({
                    title: getVectorHost().translate('confirmDialog.deleteLayerArtworkTitle'),
                    actionLabel: getVectorHost().translate('confirmDialog.deleteArtworkToo'),
                    cancelLabel: getVectorHost().translate('confirmDialog.keepArtwork'),
                    destructive: true,
                  }),
                }),
              )
            }
          >
            Delete
          </Button>
          <Button
            size="sm"
            variant="outline"
            className={small}
            onClick={() =>
              onDoc(
                mergeLayers(
                  doc,
                  doc.layers.map((l) => l.id),
                ),
              )
            }
          >
            Merge all
          </Button>
          <Button
            size="sm"
            variant="outline"
            className={small}
            onClick={() => onDoc(flattenArtwork(doc))}
          >
            Flatten
          </Button>
          <Button
            size="sm"
            variant="outline"
            className={small}
            onClick={() => onDoc(releaseToLayers(doc, activeLayer.id, 'sequence'))}
          >
            Release (sequence)
          </Button>
          <Button
            size="sm"
            variant="outline"
            className={small}
            onClick={() => onDoc(releaseToLayers(doc, activeLayer.id, 'build'))}
          >
            Release (build)
          </Button>
          <Button
            size="sm"
            variant="outline"
            className={small}
            disabled={selection.length === 0}
            onClick={() => onDoc(collectInNewLayer(doc, selectedIds))}
          >
            Collect in new layer
          </Button>
          <Button
            size="sm"
            variant="outline"
            className={small}
            disabled={selection.length === 0}
            onClick={() => onDoc(sendToLayer(doc, selectedIds, activeLayer.id))}
          >
            Send to current layer
          </Button>
        </div>
        <label className="flex items-center gap-2 text-xs">
          <Checkbox
            checked={doc.pasteRemembersLayers}
            onCheckedChange={(e) => onDoc({ ...doc, pasteRemembersLayers: e })}
          />
          Paste remembers layers
        </label>
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            className={small}
            onClick={() => onDoc(captureLayerComp(doc, `Comp ${doc.layerComps.length + 1}`))}
          >
            Capture visibility comp
          </Button>
          {doc.layerComps.map((comp) => (
            <Button
              key={comp.id}
              size="sm"
              variant="outline"
              className={small}
              onClick={() => onDoc(applyLayerComp(doc, comp.id))}
            >
              {comp.name}
            </Button>
          ))}
        </div>
        <h4 className={panelHeading}>Objects</h4>
        <div className="space-y-0.5">
          {[...doc.nodes].reverse().map((node) => (
            <div
              key={node.id}
              data-highlight-active={selectedIds.includes(node.id) || undefined}
              className="flex items-center gap-1 rounded px-1 py-0.5 text-xs"
            >
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-full"
                style={{
                  background: doc.layers.find((l) => l.id === node.layerId)?.color ?? '#888',
                }}
              />
              <Button
                variant="plain"
                size="none"
                type="button"
                className="min-w-0 flex-1 justify-start truncate text-start"
                onClick={(e) => onSelect(node.id, e.shiftKey)}
              >
                {node.name} · {node.kind}
              </Button>
              <Button
                variant="ghost"
                size="default"
                type="button"
                aria-label={`${node.visible ? 'Hide' : 'Show'} ${node.name}`}
                onClick={() =>
                  onDoc({
                    ...doc,
                    nodes: doc.nodes.map((n) =>
                      n.id === node.id ? { ...n, visible: !n.visible } : n,
                    ),
                  })
                }
              >
                {node.visible ? '👁' : '—'}
              </Button>
              <Button
                variant="ghost"
                size="default"
                type="button"
                aria-label={`${node.locked ? 'Unlock' : 'Lock'} ${node.name}`}
                onClick={() =>
                  onDoc({
                    ...doc,
                    nodes: doc.nodes.map((n) =>
                      n.id === node.id ? { ...n, locked: !n.locked } : n,
                    ),
                  })
                }
              >
                {node.locked ? '🔒' : '🔓'}
              </Button>
            </div>
          ))}
          {doc.nodes.length === 0 && (
            <p className="text-xs text-muted-foreground">
              Draw with the shape or pen tools, or import an SVG. Artwork on{' '}
              {layerNodes(doc, activeLayer.id).length} objects in the active layer.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            className={small}
            disabled={selection.length < 2}
            onClick={() => onDoc(groupNodes(doc, selectedIds))}
          >
            Group (Ctrl+G)
          </Button>
          <Button
            size="sm"
            variant="outline"
            className={small}
            disabled={selection[0]?.kind !== 'group'}
            onClick={() => selection[0] && onDoc(ungroupNode(doc, selection[0].id))}
          >
            Ungroup
          </Button>
          {(['front', 'forward', 'backward', 'back'] as const).map((direction) => (
            <Button
              key={direction}
              size="sm"
              variant="outline"
              className={small}
              disabled={selection.length === 0}
              onClick={() => selection[0] && onDoc(arrangeNode(doc, selection[0].id, direction))}
            >
              {direction}
            </Button>
          ))}
          <Button
            size="sm"
            variant="outline"
            className={small}
            disabled={selection.length === 0}
            onClick={() => selection[0] && onDoc(lockAllAbove(doc, selection[0].id))}
          >
            Lock all above
          </Button>
        </div>
      </section>
    </div>
  );
}
