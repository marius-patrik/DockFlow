/** Extracted from ../HistorySection.tsx (ratchet split): CAD history parameters and feature actions hook. Behavior preserved verbatim. */

import type { CadDesign } from '@dockflow/plugin-cad/functions/cad-types';
import { configurationsFromCsv, parametersFromCsv } from '@dockflow/plugin-cad/functions/history';
import { lostReferences } from '@dockflow/plugin-cad/functions/history-depth';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * History sidebar section (Fusion parity §9): timeline marker,
 * feature groups, configurations (design table + CSV), parameters
 * (search/sort/favourites/units/comments + CSV), model parameters
 * with renames, and recompute warnings. All edits go through the
 * document; configuration/marker application runs server-side at
 * recompute, identically for agents via `cad.*` MCP tools.
 */

let counter = 0;
export const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${counter++}`;
export function downloadCsv(filename: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function useHistorySection({
  design,
  selectedFeatureId,
  warnings,
  onChange,
  onNotice,
}: {
  design: CadDesign;
  selectedFeatureId: string | null;
  warnings: string[];
  onChange: (design: CadDesign) => void;
  onNotice: (message: string) => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [componentId, setComponentId] = useState('');
  const [parameterComponent, setParameterComponent] = useState('');
  const [dragFeatureId, setDragFeatureId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [sheetValues, setSheetValues] = useState('');
  const selectedFeature = design.features.find((f) => f.id === selectedFeatureId);
  const lost = lostReferences(design);
  const run = (action: () => CadDesign) => {
    try {
      onChange(action());
    } catch (error) {
      onNotice(error instanceof Error ? error.message : 'History operation failed');
    }
  };
  const [sortBy, setSortBy] = useState<'name' | 'value' | 'unit'>('name');
  const parameterFileRef = useRef<HTMLInputElement>(null);
  const configurationFileRef = useRef<HTMLInputElement>(null);
  const parameters = design.parameters ?? [];
  const configurations = design.configurations ?? [];
  const groups = design.featureGroups ?? [];
  const activeConfiguration = configurations.find((c) => c.id === design.activeConfigurationId);
  const marker = design.timelineMarker ?? design.features.length;

  const importCsv = async (file: File, kind: 'parameters' | 'configurations') => {
    try {
      const text = await file.text();
      if (kind === 'parameters') {
        onChange({ ...design, parameters: parametersFromCsv(text) });
      } else {
        const imported = configurationsFromCsv(text);
        onChange({
          ...design,
          configurations: imported,
          activeConfigurationId: imported[0]?.id,
        });
      }
    } catch (error) {
      onNotice(error instanceof Error ? error.message : 'CSV import failed');
    }
  };
  return {
    t,
    query,
    setQuery,
    componentId,
    setComponentId,
    parameterComponent,
    setParameterComponent,
    dragFeatureId,
    setDragFeatureId,
    pendingDelete,
    setPendingDelete,
    sheetValues,
    setSheetValues,
    selectedFeature,
    lost,
    run,
    sortBy,
    setSortBy,
    parameterFileRef,
    configurationFileRef,
    parameters,
    configurations,
    groups,
    activeConfiguration,
    marker,
    importCsv,
    design,
    selectedFeatureId,
    warnings,
    onChange,
    onNotice,
  };
}
