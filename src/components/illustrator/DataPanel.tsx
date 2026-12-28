import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  ACTION_OPS,
  applyDataSet,
  captureDataSet,
  createGraph,
  exportActionSet,
  exportVariablesXml,
  importActionSet,
  importVariablesXml,
  parseGraphData,
  playAction,
  regenerateGraph,
  runScript,
} from '@/lib/illustrator/automation';
import {
  type ActionStep,
  type GraphType,
  newId,
  nodeBounds,
  normalizeDocument,
  type VectorDocument,
  type VectorNode,
} from '@/lib/illustrator/model';
import {
  attachToPlane,
  dimensionArtwork,
  formatMeasure,
  measurePoints,
  PERSPECTIVE_PRESETS,
} from '@/lib/illustrator/perspective';
import { effectivePpi, TRACE_PRESETS } from '@/lib/illustrator/trace';
import { useTRPCClient } from '@/lib/trpc';
import { Num, panelHeading, panelSection, Sel } from './panel-controls';

/**
 * Trace & Data panel (slice 8, parity §15/§18–§20): placed images +
 * links, image trace, perspective grid, measure/dimensions, variables
 * + data sets, graphs, actions and the script API. Heavy work (image
 * decode, trace, batch zip) runs server-side; the pure engines also run
 * locally for instant feedback where pixels are not needed.
 */
export function DataPanel({
  doc,
  selection,
  onDoc,
  onStatus,
}: {
  doc: VectorDocument;
  selection: VectorNode[];
  onDoc: (doc: VectorDocument) => void;
  onStatus: (status: string) => void;
}) {
  const client = useTRPCClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [preset, setPreset] = useState('low-fidelity-photo');
  const [traceColors, setTraceColors] = useState(16);
  const [traceMethod, setTraceMethod] = useState<'abutting' | 'overlapping'>('abutting');
  const [ignoreWhite, setIgnoreWhite] = useState(false);
  const [preview, setPreview] = useState('result');
  const [graphType, setGraphType] = useState<GraphType>('column');
  const [graphText, setGraphText] = useState(
    'Category\tSales\tCosts\nQ1\t42\t18\nQ2\t55\t22\nQ3\t38\t15\nQ4\t61\t25',
  );
  const [script, setScript] = useState('addRect(80, 80, 160, 100, "#1971c2")\nlog("done")');
  const [scriptLog, setScriptLog] = useState<string[]>([]);
  const [recording, setRecording] = useState<ActionStep[] | null>(null);
  const [actionName, setActionName] = useState('My action');
  const [varName, setVarName] = useState('Headline');
  const [varKind, setVarKind] = useState<'visibility' | 'text' | 'linked-file' | 'graph-data'>(
    'text',
  );
  const images = useMemo(
    () => doc.nodes.filter((n): n is Extract<VectorNode, { kind: 'image' }> => n.kind === 'image'),
    [doc],
  );
  const selected = selection[0];
  const selectedImage = selected?.kind === 'image' ? selected : images[0];
  const measure = useMemo(() => {
    if (selection.length < 2) return null;
    const a = nodeBounds(selection[0]);
    const b = nodeBounds(selection[1]);
    return measurePoints(
      { x: a.x + a.width / 2, y: a.y + a.height / 2 },
      { x: b.x + b.width / 2, y: b.y + b.height / 2 },
    );
  }, [selection]);

  const run = async (label: string, fn: () => Promise<void>) => {
    try {
      await fn();
      onStatus(label);
    } catch {
      onStatus(`${label} needs sign-in (server)`);
    }
  };
  const download = (filename: string, blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };
  const downloadBase64 = (filename: string, base64: string, type: string) =>
    download(filename, new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type }));

  const placeFiles = async (files: FileList) => {
    for (const file of Array.from(files)) {
      const reader = new FileReader();
      const dataUrl = await new Promise<string>((resolve) => {
        reader.onload = () => resolve(String(reader.result));
        reader.readAsDataURL(file);
      });
      const payload = dataUrl.split(',')[1] ?? '';
      await run(`Placed ${file.name}`, async () => {
        const result = await client.illustrator.placeImage.mutate({
          document: doc as never,
          name: file.name.replace(/\.[^.]+$/, ''),
          base64: payload,
          embedded: true,
        });
        onDoc(normalizeDocument(result.document));
      });
    }
  };

  const trace = (expand: boolean) =>
    run(expand ? 'Trace expanded to paths' : 'Trace preview ready', async () => {
      if (!selectedImage) {
        onStatus('Place an image first');
        return;
      }
      const result = await client.illustrator.traceImage.mutate({
        document: doc as never,
        nodeId: selectedImage.id,
        options: { preset, colors: traceColors, method: traceMethod, ignoreWhite },
        expand,
        keepSource: preview === 'outlines-source' || preview === 'source',
      });
      onDoc(normalizeDocument(result.document));
      onStatus(
        `Trace: ${result.palette.length} colours, ${result.regionCount} regions, ${result.anchorCount} anchors`,
      );
    });

  const addDimension = (kind: 'linear' | 'angular' | 'radius') => {
    const a = selection[0] ? nodeBounds(selection[0]) : { x: 100, y: 100, width: 200, height: 120 };
    const spec = {
      id: newId('dimension'),
      nodeId: newId('dimension-node'),
      kind,
      p1: { x: a.x, y: a.y + a.height },
      p2: { x: a.x + a.width, y: a.y + a.height },
      center: { x: a.x, y: a.y + a.height },
      offset: kind === 'angular' ? 60 : 28,
      precision: 1,
      units: 'mm' as const,
    };
    if (kind === 'angular') spec.p2 = { x: a.x + a.width, y: a.y };
    if (kind === 'radius') spec.p2 = { x: a.x + a.width / 2, y: a.y + a.height / 2 };
    onDoc({
      ...doc,
      dimensions: [...doc.dimensions, spec],
      nodes: [...doc.nodes, dimensionArtwork(spec)],
    });
    onStatus(`Dimension (${kind}) added`);
  };

  const recordStep = (op: string) => {
    if (!recording) return;
    const params: Record<string, string | number | boolean> | undefined =
      op === 'move' ? { dx: 10, dy: 0 } : op === 'recolor-fill' ? { color: '#e03131' } : undefined;
    const step: ActionStep = { type: 'op', op, params };
    setRecording([...recording, step]);
  };

  return (
    <div className="divide-y">
      <section className={panelSection}>
        <h3 className={panelHeading}>Placed images & links</h3>
        <input
          ref={fileRef}
          type="file"
          accept="image/*,.psd,.tif,.tiff"
          multiple
          className="hidden"
          onChange={(e) => e.target.files && void placeFiles(e.target.files)}
        />
        <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
          Place image…
        </Button>
        {images.length === 0 && (
          <p className="text-xs text-muted-foreground">No placed images yet.</p>
        )}
        {images.map((image) => {
          const ppi = effectivePpi(image.naturalWidth, image.width);
          return (
            <div key={image.id} className="space-y-1 rounded border p-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="truncate font-medium">{image.name}</span>
                <span>{image.linkStatus ?? 'ok'}</span>
              </div>
              <p className="text-muted-foreground">
                {image.format.toUpperCase()} · {image.naturalWidth}×{image.naturalHeight}px ·{' '}
                {image.colorSpace} · {image.embedded ? 'embedded' : (image.linkPath ?? 'linked')} ·{' '}
                {ppi} ppi{ppi < 150 ? ' (low resolution)' : ''}
              </p>
              <div className="flex flex-wrap gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    onDoc({
                      ...doc,
                      nodes: doc.nodes.map((n) =>
                        n.id === image.id && n.kind === 'image'
                          ? { ...n, crop: { top: 0.1, right: 0.1, bottom: 0.1, left: 0.1 } }
                          : n,
                      ),
                    })
                  }
                >
                  Crop 10%
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    onDoc({
                      ...doc,
                      nodes: doc.nodes.map((n) =>
                        n.id === image.id && n.kind === 'image' ? { ...n, crop: undefined } : n,
                      ),
                    })
                  }
                >
                  Reset crop
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    void run('Image extracted', async () => {
                      const result = await client.illustrator.updateLink.mutate({
                        document: doc as never,
                        nodeId: image.id,
                        action: 'unembed',
                      });
                      if ('base64' in result && result.base64)
                        downloadBase64(result.filename ?? 'image.png', result.base64, 'image/png');
                      onDoc(normalizeDocument(result.document));
                    })
                  }
                >
                  Unembed
                </Button>
              </div>
            </div>
          );
        })}
      </section>

      <section className={panelSection}>
        <h3 className={panelHeading}>Image Trace</h3>
        <Sel
          label="Preset"
          value={preset}
          options={Object.keys(TRACE_PRESETS).map(
            (k) => [k, k.replace(/-/g, ' ')] as [string, string],
          )}
          onCommit={setPreset}
        />
        <Num
          label="Colours"
          value={traceColors}
          onCommit={(v) => setTraceColors(Math.max(2, Math.min(256, v)))}
        />
        <Sel
          label="Method"
          value={traceMethod}
          options={[
            ['abutting', 'Abutting'],
            ['overlapping', 'Overlapping'],
          ]}
          onCommit={setTraceMethod}
        />
        <Sel
          label="Preview"
          value={preview}
          options={[
            ['result', 'Tracing result'],
            ['source', 'Source image'],
            ['outlines', 'Outlines'],
            ['outlines-source', 'Outlines with source'],
            ['none', 'No image'],
          ]}
          onCommit={setPreview}
        />
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={ignoreWhite}
            onChange={(e) => setIgnoreWhite(e.target.checked)}
          />
          Ignore white
        </label>
        <div className="flex gap-1">
          <Button size="sm" variant="outline" onClick={() => void trace(false)}>
            Preview trace
          </Button>
          <Button size="sm" onClick={() => void trace(true)}>
            Expand
          </Button>
        </div>
      </section>

      <section className={panelSection}>
        <h3 className={panelHeading}>Perspective & measure</h3>
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={doc.perspective.visible}
            onChange={(e) =>
              onDoc({ ...doc, perspective: { ...doc.perspective, visible: e.target.checked } })
            }
          />
          Show perspective grid (Shift+P)
        </label>
        <Sel
          label="Preset"
          value={doc.perspective.type}
          options={[
            ['one-point', 'One point'],
            ['two-point', 'Two point'],
            ['three-point', 'Three point'],
          ]}
          onCommit={(type) =>
            onDoc({
              ...doc,
              perspective: { ...doc.perspective, ...PERSPECTIVE_PRESETS[type], visible: true },
            })
          }
        />
        <Sel
          label="Active plane"
          value={doc.perspective.activePlane}
          options={[
            ['left', 'Left (1)'],
            ['right', 'Right (2)'],
            ['horizontal', 'Horizontal (3)'],
          ]}
          onCommit={(activePlane) =>
            onDoc({ ...doc, perspective: { ...doc.perspective, activePlane } })
          }
        />
        <Num
          label="Grid spacing"
          value={doc.perspective.spacing}
          onCommit={(spacing) => onDoc({ ...doc, perspective: { ...doc.perspective, spacing } })}
        />
        <Num
          label="Horizon Y"
          value={doc.perspective.horizonY}
          onCommit={(horizonY) =>
            onDoc({
              ...doc,
              perspective: {
                ...doc.perspective,
                horizonY,
                vanishingLeft: { ...doc.perspective.vanishingLeft, y: horizonY },
                vanishingRight: { ...doc.perspective.vanishingRight, y: horizonY },
              },
            })
          }
        />
        <Button
          size="sm"
          variant="outline"
          disabled={!selected}
          onClick={() => {
            if (!selected) return;
            const attached = attachToPlane(
              selected,
              doc.perspective,
              doc.perspective.activePlane,
              doc.artboards[0],
            );
            onDoc({ ...doc, nodes: doc.nodes.map((n) => (n.id === selected.id ? attached : n)) });
            onStatus(`Attached to ${doc.perspective.activePlane} plane`);
          }}
        >
          Attach selection to plane
        </Button>
        {measure && (
          <p className="text-xs text-muted-foreground">
            Measure: {formatMeasure(measure.distance, 'mm', 1)} · angle{' '}
            {measure.angleDeg.toFixed(1)}° · Δ {measure.dx.toFixed(0)}, {measure.dy.toFixed(0)} pt
          </p>
        )}
        {selected && (
          <p className="text-xs text-muted-foreground">
            Info: {selected.name} · {nodeBounds(selected).width.toFixed(0)}×
            {nodeBounds(selected).height.toFixed(0)} pt at {nodeBounds(selected).x.toFixed(0)},{' '}
            {nodeBounds(selected).y.toFixed(0)}
          </p>
        )}
        <div className="flex flex-wrap gap-1">
          {(['linear', 'angular', 'radius'] as const).map((kind) => (
            <Button key={kind} size="sm" variant="ghost" onClick={() => addDimension(kind)}>
              {kind} dimension
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
          {(
            [
              ['rulers', 'Rulers'],
              ['grid', 'Grid'],
              ['snapToGrid', 'Snap to grid'],
              ['snapToPixel', 'Snap to pixel'],
              ['trimView', 'Trim view'],
              ['outlinePreview', 'Outline preview'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={doc.viewPrefs[key]}
                onChange={(e) =>
                  onDoc({ ...doc, viewPrefs: { ...doc.viewPrefs, [key]: e.target.checked } })
                }
              />
              {label}
            </label>
          ))}
        </div>
      </section>

      <section className={panelSection}>
        <h3 className={panelHeading}>Variables & data sets</h3>
        <div className="flex gap-1">
          <input
            value={varName}
            onChange={(e) => setVarName(e.target.value)}
            className="min-w-0 flex-1 rounded border bg-transparent px-1 py-0.5 text-xs"
            aria-label="Variable name"
          />
          <select
            value={varKind}
            onChange={(e) => setVarKind(e.target.value as typeof varKind)}
            className="rounded border bg-transparent px-1 py-0.5 text-xs"
            aria-label="Variable kind"
          >
            <option value="text">Text</option>
            <option value="visibility">Visibility</option>
            <option value="linked-file">Linked file</option>
            <option value="graph-data">Graph data</option>
          </select>
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={!selected}
          onClick={() => {
            if (!selected) return;
            onDoc({
              ...doc,
              variables: [
                ...doc.variables,
                { id: newId('variable'), name: varName, kind: varKind, nodeId: selected.id },
              ],
            });
            onStatus(`Variable ${varName} bound to ${selected.name}`);
          }}
        >
          Bind to selection
        </Button>
        {doc.variables.map((variable) => (
          <p key={variable.id} className="text-xs text-muted-foreground">
            {variable.name} · {variable.kind}
          </p>
        ))}
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              const set = captureDataSet(doc, `Data set ${doc.dataSets.length + 1}`);
              onDoc({ ...doc, dataSets: [...doc.dataSets, set] });
            }}
          >
            Capture data set
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              download('variables.xml', new Blob([exportVariablesXml(doc)], { type: 'text/xml' }))
            }
          >
            Export XML
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={doc.dataSets.length === 0}
            onClick={() =>
              void run('Batch exported data sets', async () => {
                const result = await client.illustrator.batchExportDataSets.mutate({
                  document: doc as never,
                  format: 'svg',
                });
                downloadBase64(result.filename, result.base64, 'application/zip');
              })
            }
          >
            Batch export
          </Button>
        </div>
        {doc.dataSets.map((set) => (
          <div key={set.id} className="flex items-center justify-between gap-2 text-xs">
            <span className="truncate">{set.name}</span>
            <span className="flex gap-1">
              <Button size="sm" variant="ghost" onClick={() => onDoc(applyDataSet(doc, set))}>
                Apply
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  onDoc({
                    ...doc,
                    dataSets: [
                      ...doc.dataSets,
                      { ...set, id: newId('dataset'), name: `${set.name} copy` },
                    ],
                  })
                }
              >
                Duplicate
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  onDoc({ ...doc, dataSets: doc.dataSets.filter((d) => d.id !== set.id) })
                }
              >
                Delete
              </Button>
            </span>
          </div>
        ))}
        <label className="text-xs text-muted-foreground">
          Import variables XML
          <input
            type="file"
            accept=".xml"
            className="mt-1 block w-full text-xs"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const result = importVariablesXml(doc, await file.text());
              onDoc(result.document);
              onStatus(`Imported ${result.variables} variables, ${result.dataSets} data sets`);
            }}
          />
        </label>
      </section>

      <section className={panelSection}>
        <h3 className={panelHeading}>Graphs</h3>
        <Sel
          label="Type"
          value={graphType}
          options={[
            ['column', 'Column'],
            ['stacked-column', 'Stacked column'],
            ['bar', 'Bar'],
            ['stacked-bar', 'Stacked bar'],
            ['line', 'Line'],
            ['area', 'Area'],
            ['scatter', 'Scatter'],
            ['pie', 'Pie'],
            ['radar', 'Radar'],
          ]}
          onCommit={setGraphType}
        />
        <textarea
          value={graphText}
          onChange={(e) => setGraphText(e.target.value)}
          rows={5}
          className="w-full rounded border bg-transparent p-1 font-mono text-[11px]"
          aria-label="Graph data (tab or comma separated)"
        />
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            onClick={() => {
              const parsed = parseGraphData(graphText);
              const result = createGraph(
                doc,
                graphType,
                parsed.data,
                parsed.categories,
                parsed.seriesNames,
              );
              onDoc(result.document);
              onStatus(`Graph (${graphType}) created`);
            }}
          >
            Create graph
          </Button>
          {doc.graphs.map((graph) => (
            <span key={graph.id} className="flex gap-1">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  const parsed = parseGraphData(graphText);
                  onDoc(
                    regenerateGraph(doc, {
                      ...graph,
                      type: graphType,
                      data: parsed.data,
                      categories: parsed.categories,
                      seriesNames: parsed.seriesNames,
                    }),
                  );
                }}
              >
                Update {graph.type}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  onDoc({
                    ...doc,
                    nodes: doc.nodes.flatMap((n) =>
                      n.id === graph.nodeId && n.kind === 'group' ? n.children : [n],
                    ),
                    graphs: doc.graphs.filter((g) => g.id !== graph.id),
                  })
                }
              >
                Ungroup
              </Button>
            </span>
          ))}
        </div>
      </section>

      <section className={panelSection}>
        <h3 className={panelHeading}>Actions</h3>
        <div className="flex gap-1">
          <input
            value={actionName}
            onChange={(e) => setActionName(e.target.value)}
            className="min-w-0 flex-1 rounded border bg-transparent px-1 py-0.5 text-xs"
            aria-label="Action name"
          />
          {recording ? (
            <Button
              size="sm"
              onClick={() => {
                onDoc({
                  ...doc,
                  actions: [
                    ...doc.actions,
                    { id: newId('action'), name: actionName, set: 'Default', steps: recording },
                  ],
                });
                setRecording(null);
                onStatus(`Action ${actionName} saved (${recording.length} steps)`);
              }}
            >
              Stop & save
            </Button>
          ) : (
            <Button size="sm" variant="outline" onClick={() => setRecording([])}>
              Record
            </Button>
          )}
        </div>
        {recording && (
          <div className="flex flex-wrap gap-1">
            {ACTION_OPS.slice(0, 12).map((op) => (
              <Button key={op} size="sm" variant="ghost" onClick={() => recordStep(op)}>
                + {op}
              </Button>
            ))}
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                setRecording([...recording, { type: 'stop', message: 'Check artwork' }])
              }
            >
              + stop
            </Button>
            <p className="w-full text-xs text-muted-foreground">
              {recording.length} steps recorded
            </p>
          </div>
        )}
        {doc.actions.map((action) => (
          <div key={action.id} className="flex items-center justify-between gap-2 text-xs">
            <span className="truncate">
              {action.name} · {action.steps.length} steps
            </span>
            <span className="flex gap-1">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  const result = playAction(
                    doc,
                    action,
                    selection.map((n) => n.id),
                  );
                  onDoc(result.document);
                  onStatus(
                    result.stopped ? `Action stopped: ${result.stopped}` : `Played ${action.name}`,
                  );
                }}
              >
                Play
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  onDoc({ ...doc, actions: doc.actions.filter((a) => a.id !== action.id) })
                }
              >
                Delete
              </Button>
            </span>
          </div>
        ))}
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              download(
                'actions.aia.json',
                new Blob([exportActionSet(doc.actions, 'Default')], { type: 'application/json' }),
              )
            }
          >
            Save set
          </Button>
          <label className="text-xs">
            Load set
            <input
              type="file"
              accept=".json,.aia"
              className="mt-1 block w-full text-xs"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const imported = importActionSet(await file.text());
                  onDoc({ ...doc, actions: [...doc.actions, ...imported] });
                  onStatus(`Imported ${imported.length} actions`);
                } catch {
                  onStatus('Not a Dockflow action set');
                }
              }}
            />
          </label>
        </div>
      </section>

      <section className={panelSection}>
        <h3 className={panelHeading}>Script</h3>
        <textarea
          value={script}
          onChange={(e) => setScript(e.target.value)}
          rows={6}
          className="w-full rounded border bg-transparent p-1 font-mono text-[11px]"
          aria-label="Dockflow script"
        />
        <Button
          size="sm"
          onClick={() => {
            const result = runScript(doc, script);
            onDoc(result.document);
            setScriptLog([...result.log, ...result.errors]);
            onStatus(result.errors.length ? `Script: ${result.errors[0]}` : 'Script ran');
          }}
        >
          Run script
        </Button>
        {scriptLog.map((line) => (
          <p key={line} className="font-mono text-[11px] text-muted-foreground">
            {line}
          </p>
        ))}
        <p className="text-[11px] text-muted-foreground">
          Sandboxed document API: addRect/addEllipse/addText/addLine, selectAll, move, recolor,
          opacity, duplicate, deleteSelection, log, repeat n … end.
        </p>
      </section>
    </div>
  );
}
