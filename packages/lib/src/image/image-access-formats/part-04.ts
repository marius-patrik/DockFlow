/** Part 4 of 4 — split from ../image-access-formats.ts; entry re-exports all parts. */
import type {
  DescribableDocument,
  DescribableLayer,
} from '@dockflow/lib/image/image-access-formats/part-01';
import { formatByExtension } from '@dockflow/lib/image/image-access-formats/part-02';
import type { FidelityFeature } from '@dockflow/lib/image/image-access-formats/part-03';

export function psdFidelityReport(
  doc: DescribableDocument & {
    layers: (DescribableLayer & {
      styles?: unknown | undefined;
      smartFilters?: unknown[] | undefined;
      groupId?: string | null | undefined;
    })[];
    paths?: unknown[] | undefined;
    comps?: unknown[] | undefined;
    colorSamplers?: unknown[] | undefined;
  },
) {
  const layers = doc.layers;
  const features: FidelityFeature[] = [
    { feature: 'layers', present: layers.length > 0, preserved: 'full' },
    { feature: 'layer masks', present: layers.some((l) => l.maskPngBase64), preserved: 'full' },
    { feature: 'clipping masks', present: layers.some((l) => l.clipped), preserved: 'full' },
    { feature: 'groups', present: layers.some((l) => l.groupId), preserved: 'partial' },
    {
      feature: 'adjustment layers',
      present: layers.some((l) => l.kind === 'adjustment'),
      preserved: 'partial',
    },
    {
      feature: 'fill layers',
      present: layers.some((l) => l.kind === 'fill'),
      preserved: 'partial',
    },
    {
      feature: 'type layers (editable)',
      present: layers.some((l) => l.kind === 'text'),
      preserved: 'partial',
    },
    {
      feature: 'shape layers',
      present: layers.some((l) => l.kind === 'shape'),
      preserved: 'partial',
    },
    {
      feature: 'smart objects',
      present: layers.some((l) => l.kind === 'smart'),
      preserved: 'partial',
    },
    { feature: 'layer styles', present: layers.some((l) => l.styles), preserved: 'partial' },
    {
      feature: 'smart filters',
      present: layers.some((l) => (l.smartFilters?.length ?? 0) > 0),
      preserved: 'flattened',
    },
    { feature: 'paths', present: (doc.paths?.length ?? 0) > 0, preserved: 'status' },
    { feature: 'layer comps', present: (doc.comps?.length ?? 0) > 0, preserved: 'partial' },
    {
      feature: 'colour samplers',
      present: (doc.colorSamplers?.length ?? 0) > 0,
      preserved: 'status',
    },
    {
      feature: 'alt text',
      present: Boolean(doc.altText) || layers.some((l) => l.altText),
      preserved: 'status',
    },
  ];
  const oversize = doc.width > 30000 || doc.height > 30000;
  const warnings: string[] = [];
  if (oversize)
    warnings.push(
      'Document exceeds the 30,000 px PSD limit — save as PSB (status-only) or reduce dimensions.',
    );
  for (const f of features) {
    if (f.present && f.preserved === 'flattened')
      warnings.push(
        `${f.feature} are baked into pixels on PSD export; parameters stay in the Dockflow document.`,
      );
    if (f.present && f.preserved === 'status')
      warnings.push(`${f.feature} are not written to PSD yet (status-only).`);
  }
  return {
    format: oversize ? 'psb' : 'psd',
    oversize,
    features,
    warnings,
    compositeIncluded: true,
    thumbnailIncluded: true,
  };
}

export function clipboardPlan(kind: 'copy' | 'copy-merged' | 'paste', hasSelection: boolean) {
  return {
    kind,
    mimeTypes:
      kind === 'paste' ? ['image/png', 'image/jpeg', 'text/html', 'text/plain'] : ['image/png'],
    preservesAlpha: true,
    preservesIcc: false,
    scope: kind === 'copy-merged' ? 'composite' : hasSelection ? 'selection' : 'active-layer',
    note: 'PNG clipboard payload carries alpha; ICC profile is not embedded in clipboard PNGs (stated, not faked).',
  };
}

export function dropPlan(fileNames: string[]) {
  return fileNames.map((name) => {
    const ext = name.split('.').pop() ?? '';
    const format = formatByExtension(ext);
    return {
      name,
      format: format?.id ?? null,
      action: !format
        ? 'reject'
        : format.read === 'unsupported' || format.read === 'status-only'
          ? 'status'
          : 'open-as-document',
      message: !format
        ? 'Unknown extension — not an image format Dockflow recognises.'
        : format.read === 'full' || format.read === 'partial'
          ? `Opens as a new document (${format.name}).`
          : `${format.name} is ${format.read}: ${format.notes}`,
    };
  });
}
