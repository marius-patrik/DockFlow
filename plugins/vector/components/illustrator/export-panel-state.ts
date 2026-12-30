import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { VectorDocument, VectorNode } from '../../functions/illustrator/model';
import { getVectorHost } from '../vector-host/get-vector-host';

/** Export panel state/handlers. Split from ExportPanel.tsx (ratchet
 * god-file split); behaviour is unchanged. */
export type ExportPanelProps = {
  doc: VectorDocument;
  selection: VectorNode[];
  onDoc: (doc: VectorDocument) => void;
  onStatus: (status: string) => void;
};

export const downloadBase64 = (filename: string, base64: string, type = 'application/zip') => {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

export function useExportPanel(props: ExportPanelProps) {
  const { selection, onStatus } = props;
  const client = getVectorHost().useClient();
  const { t } = useTranslation();
  const [format, setFormat] = useState<'png' | 'jpeg' | 'svg' | 'pdf' | 'webp' | 'avif' | 'gif'>(
    'png',
  );
  const [scale, setScale] = useState(2);
  const [template, setTemplate] = useState('{name}');
  const [webFormat, setWebFormat] = useState<'png' | 'jpeg' | 'gif' | 'svg' | 'webp'>('jpeg');
  const [quality, setQuality] = useState(80);
  const [compare, setCompare] = useState<'1-up' | '2-up' | '4-up'>('4-up');
  const [paletteColors, setPaletteColors] = useState(128);
  const [paletteMethod, setPaletteMethod] = useState<
    'perceptual' | 'selective' | 'adaptive' | 'web'
  >('perceptual');
  const [iconPreset, setIconPreset] = useState<'favicon' | 'app-icon' | 'pwa'>('favicon');
  const [vision, setVision] = useState<
    'protanopia' | 'deuteranopia' | 'tritanopia' | 'achromatopsia'
  >('deuteranopia');
  const [report, setReport] = useState<string[]>([]);
  // Colour-table editing (slice 36): edits + locks persist per account.
  const [colourEdits, setColourEdits] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(readScopedMirror('dockflow:illustrator:colour-table-edits') ?? '{}');
    } catch (error) {
      ignoreCaughtError(
        'illustrator colour edits',
        error,
        'corrupt persisted edits fall back to empty',
      );
      return {};
    }
  });
  const [lockedColours, setLockedColours] = useState<string[]>(() => {
    try {
      return JSON.parse(readScopedMirror('dockflow:illustrator:colour-table-locks') ?? '[]');
    } catch (error) {
      ignoreCaughtError(
        'illustrator colour locks',
        error,
        'corrupt persisted locks fall back to empty',
      );
      return [];
    }
  });
  const [colourRows, setColourRows] = useState<
    { colour: string; editedTo: string | null; locked: boolean; sources: number }[]
  >([]);
  const [showBatchFile, setShowBatchFile] = useState(
    () => readScopedMirror('dockflow:illustrator:batch-show-file') !== '0',
  );
  const [batch, setBatch] = useState<{
    jobId: string;
    percent: number;
    phase: string;
    completed: number;
    total: number;
    currentFile: string | null;
  } | null>(null);
  const batchTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(
    () => () => {
      if (batchTimer.current) clearInterval(batchTimer.current);
    },
    [],
  );
  const persistEdits = (next: Record<string, string>) => {
    setColourEdits(next);
    writeScopedMirror('dockflow:illustrator:colour-table-edits', JSON.stringify(next));
  };
  const persistLocks = (next: string[]) => {
    setLockedColours(next);
    writeScopedMirror('dockflow:illustrator:colour-table-locks', JSON.stringify(next));
  };
  const selected = selection[0];

  const run = async (label: string, fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (error) {
      onStatus(`${label} failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  const rows = [
    { format, scaleMode: 'scale' as const, scale, suffix: scale === 1 ? '' : `@${scale}x` },
  ];

  return {
    ...props,
    client,
    t,
    format,
    setFormat,
    scale,
    setScale,
    template,
    setTemplate,
    webFormat,
    setWebFormat,
    quality,
    setQuality,
    compare,
    setCompare,
    paletteColors,
    setPaletteColors,
    paletteMethod,
    setPaletteMethod,
    iconPreset,
    setIconPreset,
    vision,
    setVision,
    report,
    setReport,
    colourEdits,
    setColourEdits,
    lockedColours,
    setLockedColours,
    colourRows,
    setColourRows,
    showBatchFile,
    setShowBatchFile,
    batch,
    setBatch,
    batchTimer,
    persistEdits,
    persistLocks,
    selected,
    run,
    rows,
  };
}

export type ExportPanelCtx = ReturnType<typeof useExportPanel>;
