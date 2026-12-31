import { Button } from '@dockflow/lib/components/ui/button';
import { promptText } from '@dockflow/lib/prompt/prompt-text';
import { useState } from 'react';

import { applySavedSelection } from '../../functions/illustrator/apply-saved-selection';
import { applyTransformSpec } from '../../functions/illustrator/apply-transform-spec';
import { boundsOf } from '../../functions/illustrator/bounds-of';
import { copyNodes } from '../../functions/illustrator/copy-nodes';
import { cutNodes } from '../../functions/illustrator/cut-nodes';
import { defaultMagicWand } from '../../functions/illustrator/default-magic-wand';
import { deleteSavedSelection } from '../../functions/illustrator/delete-saved-selection';
import { findByName } from '../../functions/illustrator/find-by-name';
import { hideSelected } from '../../functions/illustrator/hide-selected';
import { identityTransform } from '../../functions/illustrator/identity-transform';
import { lockSelected } from '../../functions/illustrator/lock-selected';
import { magicWand } from '../../functions/illustrator/magic-wand';
import type { VectorDocument, VectorNode } from '../../functions/illustrator/model';
import { moveFromDistanceAngle } from '../../functions/illustrator/move-from-distance-angle';
import { pasteClipboard } from '../../functions/illustrator/paste-clipboard';
import { renameSavedSelection } from '../../functions/illustrator/rename-saved-selection';
import { saveSelection } from '../../functions/illustrator/save-selection';
import { selectAll } from '../../functions/illustrator/select-all';
import { selectInverse } from '../../functions/illustrator/select-inverse';
import { selectObject } from '../../functions/illustrator/select-object';
import { selectOnActiveArtboard } from '../../functions/illustrator/select-on-active-artboard';
import { selectSame } from '../../functions/illustrator/select-same';
import type {
  ClipboardPayload,
  MagicWandOptions,
  ObjectCriterion,
  PasteMode,
  SameCriterion,
} from '../../functions/illustrator/selection';
import { selectionHighlights } from '../../functions/illustrator/selection-highlights';
import type { TransformSpec } from '../../functions/illustrator/selection-transform';
import { setSelectionTransform } from '../../functions/illustrator/set-selection-transform';
import { showAll } from '../../functions/illustrator/show-all';
import { unlockAll } from '../../functions/illustrator/unlock-all';

import { panelHeading } from './panel-controls';
import { Num } from './panel-controls-num';
import { TransformPanel } from './TransformPanel';

const SectionTitle = ({ children }: { children: string }) => (
  <h3 className={panelHeading}>{children}</h3>
);
const PanelButton = (props: { onClick: () => void; children: string }) => (
  <Button
    variant="ghost"
    size="sm"
    type="button"
    className="rounded border px-1.5 py-1 text-xs hover:bg-accent"
    onClick={props.onClick}
  >
    {props.children}
  </Button>
);
const NumField = (props: { label: string; value: number; onChange: (value: number) => void }) => (
  <Num label={props.label} value={props.value} onCommit={props.onChange} />
);

const SAME: { id: SameCriterion; label: string }[] = [
  { id: 'appearance', label: 'Appearance' },
  { id: 'appearance-attribute', label: 'Appearance attribute' },
  { id: 'blending-mode', label: 'Blending mode' },
  { id: 'fill-and-stroke', label: 'Fill & stroke' },
  { id: 'fill-colour', label: 'Fill colour' },
  { id: 'opacity', label: 'Opacity' },
  { id: 'stroke-colour', label: 'Stroke colour' },
  { id: 'stroke-weight', label: 'Stroke weight' },
  { id: 'graphic-style', label: 'Graphic style' },
  { id: 'shape', label: 'Shape' },
  { id: 'symbol-instance', label: 'Symbol instance' },
  { id: 'link-block-series', label: 'Link block series' },
];
const OBJECTS: { id: ObjectCriterion; label: string }[] = [
  { id: 'all-text', label: 'All text' },
  { id: 'point-text', label: 'Point text' },
  { id: 'area-text', label: 'Area text' },
  { id: 'brushes', label: 'Brush strokes' },
  { id: 'clipping-masks', label: 'Clipping masks' },
  { id: 'stray-points', label: 'Stray points' },
  { id: 'direction-handles', label: 'Direction handles' },
];

/**
 * Select sidebar (parity §5): Select menu, Same/Object criteria, Magic
 * Wand options, saved selections, lock/hide, clipboard variants,
 * Transform-panel numeric entry, move dialog, Transform Again,
 * find-by-name and the selection preferences. All maths is the shared
 * pure engine; this is only the surface.
 */
export function SelectionPanel(props: {
  doc: VectorDocument;
  selection: VectorNode[];
  selectedIds: string[];
  anchorCount?: number;
  previousIds: string[];
  clipboard: ClipboardPayload | null;
  lastTransform: TransformSpec | null;
  onDoc: (doc: VectorDocument) => void;
  onSelect: (ids: string[]) => void;
  onClipboard: (payload: ClipboardPayload | null) => void;
  onLastTransform: (spec: TransformSpec) => void;
  onZoomSelection: () => void;
  onStatus: (status: string) => void;
}) {
  const { doc, selection, selectedIds } = props;
  const [same, setSame] = useState<SameCriterion>('fill-colour');
  const [objectKind, setObjectKind] = useState<ObjectCriterion>('all-text');
  const [wand, setWand] = useState<MagicWandOptions>(defaultMagicWand());
  const [savedName, setSavedName] = useState('');
  const [find, setFind] = useState('');
  const [move, setMove] = useState({ dx: 0, dy: 0, distance: 0, angle: 0, copy: false });
  const bounds = boundsOf(selection, doc.viewPrefs.usePreviewBounds ? 'preview' : 'geometric');
  const [numeric, setNumeric] = useState({ rotation: 0, shear: 0, referencePoint: 0 });
  const highlights = selectionHighlights(doc, selectedIds);
  const anchorCount = highlights.reduce((sum, h) => sum + h.anchors.length, 0);

  const choose = (ids: string[], label: string) => {
    props.onSelect(ids);
    props.onStatus(`${label}: ${ids.length} selected`);
  };
  const paste = (mode: PasteMode) => {
    if (!props.clipboard) return props.onStatus('Clipboard is empty');
    const result = pasteClipboard(doc, props.clipboard, mode);
    props.onDoc(result.document);
    props.onSelect(result.nodeIds);
    props.onStatus(`Pasted ${result.nodeIds.length} (${mode})`);
  };
  const applySpec = (spec: TransformSpec, label: string) => {
    const result = applyTransformSpec(doc, selectedIds, spec);
    props.onDoc(result.document);
    props.onSelect(result.nodeIds);
    props.onLastTransform(spec);
    props.onStatus(label);
  };
  const pref = (patch: Partial<VectorDocument['viewPrefs']>) =>
    props.onDoc({ ...doc, viewPrefs: { ...doc.viewPrefs, ...patch } });

  return (
    <div className="space-y-3 p-3 text-sm">
      <SectionTitle>Select</SectionTitle>
      <div className="flex flex-wrap gap-1">
        <PanelButton onClick={() => choose(selectAll(doc), 'All')}>All</PanelButton>
        <PanelButton onClick={() => choose(selectOnActiveArtboard(doc), 'Artboard')}>
          All on active artboard
        </PanelButton>
        <PanelButton onClick={() => choose([], 'Deselect')}>Deselect</PanelButton>
        <PanelButton onClick={() => choose(props.previousIds, 'Reselect')}>Reselect</PanelButton>
        <PanelButton onClick={() => choose(selectInverse(doc, selectedIds), 'Inverse')}>
          Inverse
        </PanelButton>
        <PanelButton onClick={props.onZoomSelection}>Zoom to selection</PanelButton>
      </div>
      <p className="text-xs text-muted-foreground">
        {selectedIds.length} selected · {anchorCount} anchors
        {props.anchorCount ? ` · ${props.anchorCount} direct-selected` : ''}
        {bounds &&
          ` · ${Math.round(bounds.width)}×${Math.round(bounds.height)} at ${Math.round(bounds.x)},${Math.round(bounds.y)}`}
      </p>

      <SectionTitle>Select same / object</SectionTitle>
      <div className="flex gap-1">
        <select
          aria-label="Same criterion"
          className="min-w-0 flex-1 rounded border bg-background px-1 py-1 text-xs"
          value={same}
          onChange={(e) => setSame(e.target.value as SameCriterion)}
        >
          {SAME.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <PanelButton
          onClick={() =>
            selectedIds[0]
              ? choose(selectSame(doc, selectedIds[0], same), `Same ${same}`)
              : props.onStatus('Select a reference object first')
          }
        >
          Same
        </PanelButton>
      </div>
      <div className="flex gap-1">
        <select
          aria-label="Object criterion"
          className="min-w-0 flex-1 rounded border bg-background px-1 py-1 text-xs"
          value={objectKind}
          onChange={(e) => setObjectKind(e.target.value as ObjectCriterion)}
        >
          {OBJECTS.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <PanelButton
          onClick={() => {
            const result = selectObject(doc, objectKind);
            choose(result.nodeIds, `Object ${objectKind}`);
          }}
        >
          Object
        </PanelButton>
      </div>

      <SectionTitle>Magic Wand</SectionTitle>
      <div className="flex flex-wrap gap-2 text-xs">
        {(
          [
            ['fillColour', 'Fill'],
            ['strokeColour', 'Stroke'],
            ['strokeWeight', 'Weight'],
            ['opacity', 'Opacity'],
            ['blendingMode', 'Blending'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={wand[key]}
              onChange={(e) => setWand({ ...wand, [key]: e.target.checked })}
            />
            {label}
          </label>
        ))}
      </div>
      <div className="flex items-end gap-1">
        <NumField
          label="Tolerance"
          value={wand.tolerance}
          onChange={(tolerance) => setWand({ ...wand, tolerance })}
        />
        <PanelButton
          onClick={() =>
            selectedIds[0]
              ? choose(magicWand(doc, selectedIds[0], wand), 'Magic Wand')
              : props.onStatus('Select a reference object first')
          }
        >
          Wand select
        </PanelButton>
      </div>

      <SectionTitle>Saved selections</SectionTitle>
      <div className="flex gap-1">
        <input
          aria-label="Saved selection name"
          className="min-w-0 flex-1 rounded border bg-background px-1 py-1 text-xs"
          placeholder="Name"
          value={savedName}
          onChange={(e) => setSavedName(e.target.value)}
        />
        <PanelButton
          onClick={() => {
            props.onDoc(saveSelection(doc, savedName, selectedIds));
            setSavedName('');
          }}
        >
          Save
        </PanelButton>
      </div>
      {doc.savedSelections.map((saved) => (
        <div key={saved.id} className="flex items-center gap-1 text-xs">
          <span className="min-w-0 flex-1 truncate">
            {saved.name} ({saved.nodeIds.length})
          </span>
          <PanelButton onClick={() => choose(applySavedSelection(doc, saved.id), saved.name)}>
            Apply
          </PanelButton>
          <PanelButton
            onClick={async () => {
              const name = await promptText({
                title: 'Rename selection',
                initialValue: saved.name,
              });
              if (name) props.onDoc(renameSavedSelection(doc, saved.id, name));
            }}
          >
            Rename
          </PanelButton>
          <PanelButton onClick={() => props.onDoc(deleteSavedSelection(doc, saved.id))}>
            Delete
          </PanelButton>
        </div>
      ))}

      <SectionTitle>Lock / hide</SectionTitle>
      <div className="flex flex-wrap gap-1">
        <PanelButton onClick={() => props.onDoc(lockSelected(doc, selectedIds))}>
          Lock selected
        </PanelButton>
        <PanelButton onClick={() => props.onDoc(unlockAll(doc))}>Unlock all</PanelButton>
        <PanelButton onClick={() => props.onDoc(hideSelected(doc, selectedIds))}>
          Hide selected
        </PanelButton>
        <PanelButton onClick={() => props.onDoc(showAll(doc))}>Show all</PanelButton>
      </div>

      <SectionTitle>Clipboard</SectionTitle>
      <div className="flex flex-wrap gap-1">
        <PanelButton
          onClick={() => {
            props.onClipboard(copyNodes(doc, selectedIds));
            props.onStatus(`Copied ${selectedIds.length}`);
          }}
        >
          Copy
        </PanelButton>
        <PanelButton
          onClick={() => {
            const result = cutNodes(doc, selectedIds);
            props.onClipboard(result.clipboard);
            props.onDoc(result.document);
            props.onSelect([]);
          }}
        >
          Cut
        </PanelButton>
        <PanelButton onClick={() => paste('front')}>Paste in front</PanelButton>
        <PanelButton onClick={() => paste('back')}>Paste in back</PanelButton>
        <PanelButton onClick={() => paste('in-place')}>Paste in place</PanelButton>
        <PanelButton onClick={() => paste('offset')}>Paste centred</PanelButton>
      </div>
      <label className="flex items-center gap-1 text-xs">
        <input
          type="checkbox"
          checked={doc.pasteRemembersLayers}
          onChange={(e) => props.onDoc({ ...doc, pasteRemembersLayers: e.target.checked })}
        />
        Paste remembers layers
      </label>

      <SectionTitle>Transform</SectionTitle>
      {bounds && (
        <div className="grid grid-cols-4 gap-1">
          <NumField
            label="X"
            value={Math.round(bounds.x)}
            onChange={(x) =>
              props.onDoc(
                setSelectionTransform(doc, selectedIds, { x }, numeric.referencePoint).document,
              )
            }
          />
          <NumField
            label="Y"
            value={Math.round(bounds.y)}
            onChange={(y) =>
              props.onDoc(
                setSelectionTransform(doc, selectedIds, { y }, numeric.referencePoint).document,
              )
            }
          />
          <NumField
            label="W"
            value={Math.round(bounds.width)}
            onChange={(width) =>
              props.onDoc(
                setSelectionTransform(doc, selectedIds, { width }, numeric.referencePoint).document,
              )
            }
          />
          <NumField
            label="H"
            value={Math.round(bounds.height)}
            onChange={(height) =>
              props.onDoc(
                setSelectionTransform(doc, selectedIds, { height }, numeric.referencePoint)
                  .document,
              )
            }
          />
        </div>
      )}
      <div className="flex items-end gap-1">
        <NumField
          label="Rotate°"
          value={numeric.rotation}
          onChange={(rotation) => setNumeric({ ...numeric, rotation })}
        />
        <NumField
          label="Shear°"
          value={numeric.shear}
          onChange={(shear) => setNumeric({ ...numeric, shear })}
        />
        <PanelButton
          onClick={() =>
            applySpec(
              { ...identityTransform(), rotation: numeric.rotation, shear: numeric.shear },
              'Transformed',
            )
          }
        >
          Apply
        </PanelButton>
      </div>
      <div className="grid w-16 grid-cols-3 gap-0.5" role="radiogroup" aria-label="Reference point">
        {(
          [
            'top-left',
            'top-centre',
            'top-right',
            'middle-left',
            'centre',
            'middle-right',
            'bottom-left',
            'bottom-centre',
            'bottom-right',
          ] as const
        ).map((name, i) => (
          <Button
            variant="secondary"
            size="default"
            key={name}
            type="button"
            aria-label={`Reference point ${i + 1}`}
            aria-pressed={numeric.referencePoint === i}
            data-highlight-active={numeric.referencePoint === i || undefined}
            className="size-4 rounded-sm border"
            onClick={() => setNumeric({ ...numeric, referencePoint: i })}
          />
        ))}
      </div>
      <div className="grid grid-cols-4 gap-1">
        <NumField label="Move X" value={move.dx} onChange={(dx) => setMove({ ...move, dx })} />
        <NumField label="Move Y" value={move.dy} onChange={(dy) => setMove({ ...move, dy })} />
        <NumField
          label="Distance"
          value={move.distance}
          onChange={(distance) => setMove({ ...move, distance })}
        />
        <NumField
          label="Angle°"
          value={move.angle}
          onChange={(angle) => setMove({ ...move, angle })}
        />
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <label className="flex items-center gap-1 text-xs">
          <input
            type="checkbox"
            checked={move.copy}
            onChange={(e) => setMove({ ...move, copy: e.target.checked })}
          />
          Copy
        </label>
        <PanelButton
          onClick={() => {
            const delta =
              move.distance !== 0
                ? moveFromDistanceAngle(move.distance, move.angle)
                : { x: move.dx, y: move.dy };
            applySpec(
              { ...identityTransform(), dx: delta.x, dy: delta.y, copy: move.copy },
              'Moved',
            );
          }}
        >
          Move
        </PanelButton>
        <PanelButton
          onClick={() =>
            props.lastTransform
              ? applySpec(props.lastTransform, 'Transform again')
              : props.onStatus('No transform to repeat yet')
          }
        >
          Transform again
        </PanelButton>
      </div>

      <SectionTitle>Find object</SectionTitle>
      <div className="flex gap-1">
        <input
          aria-label="Find object by name"
          className="min-w-0 flex-1 rounded border bg-background px-1 py-1 text-xs"
          placeholder="Object name"
          value={find}
          onChange={(e) => setFind(e.target.value)}
        />
        <PanelButton
          onClick={() => {
            const result = findByName(doc, find);
            choose(result.nodeIds, `Found “${find}”`);
            if (result.nodeIds.length) props.onZoomSelection();
          }}
        >
          Find
        </PanelButton>
      </div>

      <TransformPanel
        doc={doc}
        selectedIds={selectedIds}
        onDoc={props.onDoc}
        onSelect={props.onSelect}
        onStatus={props.onStatus}
      />

      <SectionTitle>Selection preferences</SectionTitle>
      <NumField
        label="Tolerance (px)"
        value={doc.viewPrefs.selectionTolerance}
        onChange={(selectionTolerance) => pref({ selectionTolerance })}
      />
      {(
        [
          ['objectSelectionByPathOnly', 'Object selection by path only'],
          ['highlightAnchorsOnHover', 'Highlight anchors on mouse-over'],
          ['scaleStrokesAndEffects', 'Scale strokes & effects'],
        ] as const
      ).map(([key, label]) => (
        <label key={key} className="flex items-center gap-1 text-xs">
          <input
            type="checkbox"
            checked={doc.viewPrefs[key]}
            onChange={(e) => pref({ [key]: e.target.checked })}
          />
          {label}
        </label>
      ))}
    </div>
  );
}
