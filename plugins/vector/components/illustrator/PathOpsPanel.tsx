import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { Button } from '@dockflow/lib/components/ui/button';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { defaultPathfinderOptions } from '@/lib/illustrator/default-pathfinder-options';
import { defaultSimplifyOptions } from '@/lib/illustrator/default-simplify-options';
import { defaultSplitGridOptions } from '@/lib/illustrator/default-split-grid-options';
import {
  type CompoundShapeOp,
  nodeSubpaths,
  type Subpath,
  type VectorDocument,
  type VectorNode,
} from '@/lib/illustrator/model';
import { normalizePathfinderOptions } from '@/lib/illustrator/normalize-pathfinder-options';
import { pathDirection } from '@/lib/illustrator/path-direction';
import type {
  PathfinderOptions,
  SimplifyOptions,
  SplitGridOptions,
} from '@/lib/illustrator/path-operations';
import { simplifyWithOptions } from '@/lib/illustrator/simplify-with-options';
import { useTRPCClient } from '@/lib/trpc';
import { panelHeading, panelSection } from './panel-controls';
import { Num } from './panel-controls-num';
import { Sel } from './panel-controls-sel';
import type { PathfinderOp } from './use-vector-ops';

const btn = 'rounded border px-1.5 py-1 text-xs hover:bg-accent disabled:opacity-50';

const SHAPE_MODES: [PathfinderOp, string][] = [
  ['unite', 'Unite'],
  ['minusFront', 'Minus Front'],
  ['intersect', 'Intersect'],
  ['exclude', 'Exclude'],
  ['minusBack', 'Minus Back'],
];
const PATHFINDERS: [PathfinderOp, string][] = [
  ['divide', 'Divide'],
  ['trim', 'Trim'],
  ['merge', 'Merge'],
  ['crop', 'Crop'],
  ['outline', 'Outline'],
];

function loadOptions(): PathfinderOptions {
  try {
    return normalizePathfinderOptions(
      JSON.parse(readScopedMirror('dockflow:illustrator:pathfinder') ?? 'null'),
    );
  } catch (error) {
    ignoreCaughtError(
      'illustrator pathfinder options',
      error,
      'corrupt persisted prefs fall back to defaults',
    );
    return defaultPathfinderOptions();
  }
}

/**
 * Path sidebar (parity §6): Pathfinder shape modes + pathfinders with
 * options (Alt-click a shape mode makes a live compound shape),
 * Simplify with anchor-count readout + show-original ghost, Average /
 * Reverse with direction readout, Split into Grid, Make/Release
 * Guides, Trim Marks and Expand Gradient. Operations run server-side
 * (auto-MCP) over the shared engine.
 */
export function PathOpsPanel({
  doc,
  selection,
  selected,
  commit,
  selectMany,
  onStatus,
  onPathfinder,
  onGhost,
}: {
  doc: VectorDocument;
  selection: VectorNode[];
  selected: VectorNode | null;
  commit: (next: VectorDocument) => void;
  selectMany: (ids: string[]) => void;
  onStatus: (status: string) => void;
  onPathfinder: (op: PathfinderOp, options: PathfinderOptions) => void;
  onGhost: (subpaths: Subpath[] | null) => void;
}) {
  const client = getVectorHost().useClient();
  const [options, setOptions] = useState<PathfinderOptions>(loadOptions);
  const [simplify, setSimplify] = useState<SimplifyOptions>(defaultSimplifyOptions);
  const [showOriginal, setShowOriginal] = useState(false);
  const [grid, setGrid] = useState<SplitGridOptions>(defaultSplitGridOptions);
  const [gradientCount, setGradientCount] = useState(16);
  const [trimOffset, setTrimOffset] = useState(12);
  const [trimLength, setTrimLength] = useState(24);
  const ids = selection.length ? selection.map((n) => n.id) : selected ? [selected.id] : [];
  const compound = selected?.kind === 'group' && selected.compoundShape ? selected : null;
  const direction = selected ? pathDirection(nodeSubpaths(selected)) : null;

  useEffect(() => {
    writeScopedMirror('dockflow:illustrator:pathfinder', JSON.stringify(options));
  }, [options]);

  const simplifyPreview = useMemo(() => {
    if (!selected) return null;
    return simplifyWithOptions(nodeSubpaths(selected), simplify);
  }, [selected, simplify]);

  useEffect(() => {
    onGhost(showOriginal && selected ? nodeSubpaths(selected) : null);
    return () => onGhost(null);
  }, [showOriginal, selected, onGhost]);

  const run = async (
    label: string,
    call: () => Promise<{ document: unknown; nodeIds: string[] }>,
  ) => {
    try {
      const result = await call();
      commit(result.document as VectorDocument);
      if (result.nodeIds.length) selectMany(result.nodeIds);
      onStatus(label);
    } catch (error) {
      onStatus(error instanceof Error ? error.message : `${label} needs sign-in (server)`);
    }
  };

  const compoundAction = (
    action: 'create' | 'change-op' | 'expand' | 'release',
    op: CompoundShapeOp,
  ) =>
    run(
      action === 'create'
        ? `Compound shape (${op}) — operands stay editable`
        : action === 'expand'
          ? 'Compound shape expanded'
          : action === 'release'
            ? 'Compound shape released'
            : `Compound shape operation: ${op}`,
      () =>
        client.illustrator.compoundShape.mutate({
          document: doc as never,
          ids: action === 'create' ? ids : compound ? [compound.id] : ids,
          action,
          op,
          options,
        }),
    );

  const check = (label: string, value: boolean, onChange: (v: boolean) => void) => (
    <label className="flex items-center justify-between gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );

  return (
    <div className={panelSection}>
      <h3 className={panelHeading}>Pathfinder</h3>
      <p className="text-xs text-muted-foreground">
        Shape modes combine the selection; Alt-click a shape mode to make a live compound shape
        whose operands stay editable.
      </p>
      <div className="flex flex-wrap gap-1">
        {SHAPE_MODES.map(([op, label]) => (
          <Button
            variant="ghost"
            size="sm"
            key={op}
            type="button"
            className={btn}
            disabled={ids.length < 2}
            onClick={(event) => {
              if (event.altKey) void compoundAction('create', op as CompoundShapeOp);
              else onPathfinder(op, options);
            }}
          >
            {label}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        {PATHFINDERS.map(([op, label]) => (
          <Button
            variant="ghost"
            size="sm"
            key={op}
            type="button"
            className={btn}
            disabled={ids.length < 2}
            onClick={() => onPathfinder(op, options)}
          >
            {label}
          </Button>
        ))}
      </div>
      <Num
        label="Precision (decimals)"
        value={options.precision}
        min={0}
        max={6}
        onCommit={(precision) => setOptions({ ...options, precision })}
      />
      {check('Remove redundant points', options.removeRedundantPoints, (v) =>
        setOptions({ ...options, removeRedundantPoints: v }),
      )}
      {check('Divide removes unpainted', options.divideRemoveUnpainted, (v) =>
        setOptions({ ...options, divideRemoveUnpainted: v }),
      )}
      {check('Outline removes unpainted', options.outlineRemoveUnpainted, (v) =>
        setOptions({ ...options, outlineRemoveUnpainted: v }),
      )}
      {compound?.compoundShape && (
        <>
          <h3 className={panelHeading}>Compound shape</h3>
          <Sel
            label="Operation"
            value={compound.compoundShape.op}
            options={SHAPE_MODES.map(([op, label]) => [op as CompoundShapeOp, label])}
            onCommit={(op) => void compoundAction('change-op', op)}
          />
          <div className="flex flex-wrap gap-1">
            <Button
              variant="ghost"
              size="sm"
              type="button"
              className={btn}
              onClick={() => void compoundAction('expand', compound.compoundShape?.op ?? 'unite')}
            >
              Expand
            </Button>
            <Button
              variant="ghost"
              size="sm"
              type="button"
              className={btn}
              onClick={() => void compoundAction('release', compound.compoundShape?.op ?? 'unite')}
            >
              Release
            </Button>
          </div>
        </>
      )}

      <h3 className={panelHeading}>Simplify</h3>
      <Num
        label="Curve precision %"
        value={simplify.curvePrecision}
        min={0}
        max={100}
        onCommit={(curvePrecision) => setSimplify({ ...simplify, curvePrecision })}
      />
      <Num
        label="Angle threshold °"
        value={simplify.angleThreshold}
        min={0}
        max={180}
        onCommit={(angleThreshold) => setSimplify({ ...simplify, angleThreshold })}
      />
      {check('Straight lines', simplify.straightLines, (v) =>
        setSimplify({ ...simplify, straightLines: v }),
      )}
      {check('Auto-simplify', simplify.auto, (v) => setSimplify({ ...simplify, auto: v }))}
      {check('Show original', showOriginal, setShowOriginal)}
      {simplifyPreview && (
        <p className="text-xs text-muted-foreground">
          Anchors {simplifyPreview.originalPoints} → {simplifyPreview.simplifiedPoints}
          {simplify.auto ? ` (auto precision ${Math.round(simplifyPreview.precision)}%)` : ''}
        </p>
      )}
      <Button
        variant="ghost"
        size="sm"
        type="button"
        className={btn}
        disabled={!ids.length}
        onClick={() =>
          void run('Path simplified', async () => {
            const result = await client.illustrator.simplifyPath.mutate({
              document: doc as never,
              ids,
              options: simplify,
            });
            onStatus(`Simplified: ${result.originalPoints} → ${result.simplifiedPoints} anchors`);
            return result;
          })
        }
      >
        Simplify
      </Button>

      <h3 className={panelHeading}>Average / direction</h3>
      {direction && <p className="text-xs text-muted-foreground">Path direction: {direction}</p>}
      <div className="flex flex-wrap gap-1">
        {(
          [
            ['average-horizontal', 'Average H'],
            ['average-vertical', 'Average V'],
            ['average-both', 'Average both'],
            ['reverse', 'Reverse direction'],
          ] as const
        ).map(([action, label]) => (
          <Button
            variant="ghost"
            size="sm"
            key={action}
            type="button"
            className={btn}
            disabled={!ids.length}
            onClick={() =>
              void run(label, () =>
                client.illustrator.averageReverse.mutate({ document: doc as never, ids, action }),
              )
            }
          >
            {label}
          </Button>
        ))}
      </div>

      <h3 className={panelHeading}>Split into grid</h3>
      <Num
        label="Rows"
        value={grid.rows}
        min={1}
        max={100}
        onCommit={(rows) => setGrid({ ...grid, rows })}
      />
      <Num
        label="Columns"
        value={grid.columns}
        min={1}
        max={100}
        onCommit={(columns) => setGrid({ ...grid, columns })}
      />
      <Num
        label="Row gutter (pt)"
        value={grid.rowGutter}
        min={0}
        onCommit={(rowGutter) => setGrid({ ...grid, rowGutter })}
      />
      <Num
        label="Column gutter (pt)"
        value={grid.columnGutter}
        min={0}
        onCommit={(columnGutter) => setGrid({ ...grid, columnGutter })}
      />
      {check('Add guides', grid.addGuides, (v) => setGrid({ ...grid, addGuides: v }))}
      <Button
        variant="ghost"
        size="sm"
        type="button"
        className={btn}
        disabled={!ids.length}
        onClick={() =>
          void run('Split into grid', () =>
            client.illustrator.splitIntoGrid.mutate({ document: doc as never, ids, options: grid }),
          )
        }
      >
        Split into grid
      </Button>

      <h3 className={panelHeading}>Guides / trim marks</h3>
      <div className="flex flex-wrap gap-1">
        <Button
          variant="ghost"
          size="sm"
          type="button"
          className={btn}
          disabled={!ids.length}
          onClick={() =>
            void run('Guides made from path', () =>
              client.illustrator.pathGuides.mutate({ document: doc as never, ids, action: 'make' }),
            )
          }
        >
          Make guides
        </Button>
        <Button
          variant="ghost"
          size="sm"
          type="button"
          className={btn}
          disabled={doc.guides.length === 0}
          onClick={() =>
            void run('Guides released', () =>
              client.illustrator.pathGuides.mutate({ document: doc as never, action: 'release' }),
            )
          }
        >
          Release guides
        </Button>
      </div>
      <Num label="Trim offset (pt)" value={trimOffset} min={0} onCommit={setTrimOffset} />
      <Num label="Trim length (pt)" value={trimLength} min={0} onCommit={setTrimLength} />
      <div className="flex flex-wrap gap-1">
        <Button
          variant="ghost"
          size="sm"
          type="button"
          className={btn}
          disabled={!ids.length}
          onClick={() =>
            void run('Trim marks created', () =>
              client.illustrator.trimMarks.mutate({
                document: doc as never,
                ids,
                around: 'selection',
                options: { offset: trimOffset, length: trimLength },
              }),
            )
          }
        >
          Trim marks (selection)
        </Button>
        <Button
          variant="ghost"
          size="sm"
          type="button"
          className={btn}
          onClick={() =>
            void run('Trim marks created', () =>
              client.illustrator.trimMarks.mutate({
                document: doc as never,
                around: 'artboard',
                options: { offset: trimOffset, length: trimLength },
              }),
            )
          }
        >
          Trim marks (artboard)
        </Button>
      </div>

      <h3 className={panelHeading}>Expand gradient</h3>
      <Num
        label="Bands / rings"
        value={gradientCount}
        min={2}
        max={256}
        onCommit={setGradientCount}
      />
      <Button
        variant="ghost"
        size="sm"
        type="button"
        className={btn}
        disabled={!ids.length}
        onClick={() =>
          void run('Gradient expanded', () =>
            client.illustrator.expandGradient.mutate({
              document: doc as never,
              ids,
              count: gradientCount,
            }),
          )
        }
      >
        Expand gradient to objects
      </Button>
    </div>
  );
}
