import { useMemo, useRef, useState } from 'react';
import { dimensionArtwork } from '../../functions/illustrator/dimension-artwork';
import { measurePoints } from '../../functions/illustrator/measure-points';
import {
  type ActionStep,
  type GraphType,
  newId,
  nodeBounds,
  normalizeDocument,
  type VectorDocument,
  type VectorNode,
} from '../../functions/illustrator/model';
import { getVectorHost } from '../vector-host/get-vector-host';

/** Data panel state/handlers. Split from DataPanel.tsx (ratchet
 * god-file split); behaviour is unchanged. */
export type DataPanelProps = {
  doc: VectorDocument;
  selection: VectorNode[];
  onDoc: (doc: VectorDocument) => void;
  onStatus: (status: string) => void;
};

export function useDataPanel(props: DataPanelProps) {
  const { doc, selection, onDoc, onStatus } = props;
  const client = getVectorHost().useClient();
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
    const [first, second] = selection;
    if (!first || !second) return null;
    const a = nodeBounds(first);
    const b = nodeBounds(second);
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

  return {
    ...props,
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
    selectedImage,
    measure,
    run,
    download,
    downloadBase64,
    placeFiles,
    trace,
    addDimension,
    recordStep,
  };
}
