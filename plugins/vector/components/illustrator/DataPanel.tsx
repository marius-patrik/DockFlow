import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { applyDataSet } from '../../functions/illustrator/apply-data-set';
import { attachToPlane } from '../../functions/illustrator/attach-to-plane';
import { ACTION_OPS } from '../../functions/illustrator/automation';
import { captureDataSet } from '../../functions/illustrator/capture-data-set';
import { createGraph } from '../../functions/illustrator/create-graph';
import { effectivePpi } from '../../functions/illustrator/effective-ppi';
import { exportActionSet } from '../../functions/illustrator/export-action-set';
import { exportVariablesXml } from '../../functions/illustrator/export-variables-xml';
import { formatVectorMeasurement } from '../../functions/illustrator/format-vector-measurement';
import { importActionSet } from '../../functions/illustrator/import-action-set';
import { importVariablesXml } from '../../functions/illustrator/import-variables-xml';
import { newId, nodeBounds, normalizeDocument } from '../../functions/illustrator/model';
import { parseGraphData } from '../../functions/illustrator/parse-graph-data';
import { PERSPECTIVE_PRESETS } from '../../functions/illustrator/perspective';
import { playAction } from '../../functions/illustrator/play-action';
import { regenerateGraph } from '../../functions/illustrator/regenerate-graph';
import { runScript } from '../../functions/illustrator/run-script';
import { TRACE_PRESETS } from '../../functions/illustrator/trace';
import { type DataPanelProps, useDataPanel } from './data-panel-state';
import { panelHeading, panelSection } from './panel-controls';
import { Num } from './panel-controls-num';
import { Sel } from './panel-controls-sel';
import { useVectorPreferences } from './use-vector-preferences';

/**
 * Trace & Data panel (slice 8, parity §15/§18–§20): placed images +
 * links, image trace, perspective grid, measure/dimensions, variables
 * + data sets, graphs, actions and the script API. Heavy work (image
 * decode, trace, batch zip) runs server-side; the pure engines also run
 * locally for instant feedback where pixels are not needed.
 */
export function DataPanel(props: DataPanelProps) {
  const vectorPrefs = useVectorPreferences();
  const ctx = useDataPanel(props);
  const {
    doc,
    selection,
    onDoc,
    onStatus,
    client,
    fileRef,
    preset,
    setPreset,
    traceColors,
    setTraceColors,
    traceMethod,
    setTraceMethod,
    ignoreWhite,
    setIgnoreWhite,
    preview,
    setPreview,
    graphType,
    setGraphType,
    graphText,
    setGraphText,
    script,
    setScript,
    scriptLog,
    setScriptLog,
    recording,
    setRecording,
    actionName,
    setActionName,
    varName,
    setVarName,
    varKind,
    setVarKind,
    images,
    selected,
    measure,
    run,
    download,
    downloadBase64,
    placeFiles,
    trace,
    addDimension,
    recordStep,
  } = ctx;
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
          <Checkbox checked={ignoreWhite} onCheckedChange={(e) => setIgnoreWhite(e)} />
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
          <Checkbox
            checked={doc.perspective.visible}
            onCheckedChange={(e) =>
              onDoc({ ...doc, perspective: { ...doc.perspective, visible: e } })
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
              doc.artboards[0] ?? { x: 0, y: 0, width: 800, height: 600 },
            );
            onDoc({ ...doc, nodes: doc.nodes.map((n) => (n.id === selected.id ? attached : n)) });
            onStatus(`Attached to ${doc.perspective.activePlane} plane`);
          }}
        >
          Attach selection to plane
        </Button>
        {measure && (
          <p className="text-xs text-muted-foreground">
            Measure: {formatVectorMeasurement(vectorPrefs, measure.distance)} · angle{' '}
            {measure.angleDeg.toFixed(1)}° · Δ {formatVectorMeasurement(vectorPrefs, measure.dx)},{' '}
            {formatVectorMeasurement(vectorPrefs, measure.dy)}
          </p>
        )}
        {selected && (
          <p className="text-xs text-muted-foreground">
            Info: {selected.name} ·{' '}
            {formatVectorMeasurement(vectorPrefs, nodeBounds(selected).width)}×
            {formatVectorMeasurement(vectorPrefs, nodeBounds(selected).height)} at{' '}
            {formatVectorMeasurement(vectorPrefs, nodeBounds(selected).x)},{' '}
            {formatVectorMeasurement(vectorPrefs, nodeBounds(selected).y)}
            {selected.kind === 'text' &&
              ` · type ${formatVectorMeasurement(vectorPrefs, selected.fontSize, 'type')} (${formatVectorMeasurement(vectorPrefs, selected.fontSize, 'eastAsian')})`}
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
              <Checkbox
                checked={doc.viewPrefs[key]}
                onCheckedChange={(e) =>
                  onDoc({ ...doc, viewPrefs: { ...doc.viewPrefs, [key]: e } })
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
          <Input
            value={varName}
            onChange={(e) => setVarName(e.target.value)}
            className="min-w-0 flex-1 rounded border bg-transparent px-1 py-0.5 text-xs"
            aria-label="Variable name"
          />
          <ChoiceSelect
            value={varKind}
            onValueChange={(e) => setVarKind(e as typeof varKind)}
            className="rounded border bg-transparent px-1 py-0.5 text-xs"
            aria-label="Variable kind"
          >
            <option value="text">Text</option>
            <option value="visibility">Visibility</option>
            <option value="linked-file">Linked file</option>
            <option value="graph-data">Graph data</option>
          </ChoiceSelect>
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
        <Textarea
          value={graphText}
          onChange={(e) => setGraphText(e.target.value)}
          rows={5}
          className="w-full rounded border bg-transparent p-1 font-mono text-caption"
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
          <Input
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
        <Textarea
          value={script}
          onChange={(e) => setScript(e.target.value)}
          rows={6}
          className="w-full rounded border bg-transparent p-1 font-mono text-caption"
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
          <p key={line} className="font-mono text-caption text-muted-foreground">
            {line}
          </p>
        ))}
        <p className="text-caption text-muted-foreground">
          Sandboxed document API: addRect/addEllipse/addText/addLine, selectAll, move, recolor,
          opacity, duplicate, deleteSelection, log, repeat n … end.
        </p>
      </section>
    </div>
  );
}
