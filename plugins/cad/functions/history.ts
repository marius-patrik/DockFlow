import type {
  CadConfiguration,
  CadDesign,
  CadFeature,
  CadParameter,
  CadParameterUnit,
} from './cad-types';

/**
 * Parametric history engine (parity §9): timeline marker, feature
 * groups, configurations (design table), delete-with-reference-
 * healing, model-parameter listing, and parameter/configuration CSV.
 * Pure functions over the design document — the server applies them
 * before recompute, the panel echoes them locally, agents reach the
 * same operations through `cad.*` MCP tools.
 */

export interface CadHistoryReport {
  document: CadDesign;
  warnings: string[];
  rolledBackFeatureIds: string[];
}

/**
 * Apply the active configuration: parameter values override (the
 * variant value wins over any expression), listed features are forced
 * suppressed, component instances swap definitions. References to
 * parameters/features/instances that no longer exist are warnings,
 * never silent drops.
 */
export function applyActiveConfiguration(document: CadDesign): {
  document: CadDesign;
  warnings: string[];
} {
  const configuration = (document.configurations ?? []).find(
    (entry) => entry.id === document.activeConfigurationId,
  );
  if (!configuration) {
    return {
      document,
      warnings: document.activeConfigurationId
        ? [`active configuration ${document.activeConfigurationId} no longer exists`]
        : [],
    };
  }
  const warnings: string[] = [];
  const parameterNames = new Set((document.parameters ?? []).map((p) => p.name));
  for (const name of Object.keys(configuration.parameterValues ?? {})) {
    if (!parameterNames.has(name)) {
      warnings.push(`configuration ${configuration.name}: unknown parameter ${name}`);
    }
  }
  const featureIds = new Set(document.features.map((f) => f.id));
  for (const id of configuration.suppressedFeatureIds ?? []) {
    if (!featureIds.has(id)) {
      warnings.push(`configuration ${configuration.name}: unknown feature ${id}`);
    }
  }
  const definitionIds = new Set((document.componentDefinitions ?? []).map((d) => d.id));
  for (const [instanceId, definitionId] of Object.entries(configuration.componentChoices ?? {})) {
    if (!(document.components ?? []).some((c) => c.id === instanceId)) {
      warnings.push(`configuration ${configuration.name}: unknown component ${instanceId}`);
    } else if (!definitionIds.has(definitionId)) {
      warnings.push(`configuration ${configuration.name}: unknown definition ${definitionId}`);
    }
  }
  const suppressed = new Set(configuration.suppressedFeatureIds ?? []);
  return {
    warnings,
    document: {
      ...document,
      parameters: (document.parameters ?? []).map((parameter) =>
        configuration.parameterValues && parameter.name in configuration.parameterValues
          ? {
              ...parameter,
              value: configuration.parameterValues[parameter.name] ?? parameter.value,
              expression: undefined,
              unit: 'mm' as const,
            }
          : parameter,
      ),
      features: document.features.map((feature) =>
        feature.kind !== 'sketch' && suppressed.has(feature.id)
          ? { ...feature, suppressed: true }
          : feature,
      ),
      components: (document.components ?? []).map((instance) =>
        configuration.componentChoices?.[instance.id]
          ? { ...instance, definitionId: configuration.componentChoices[instance.id]! }
          : instance,
      ),
      bodyMaterialId: configuration.materialId ?? document.bodyMaterialId,
      bodyAppearanceId: configuration.appearanceId ?? document.bodyAppearanceId,
    },
  };
}

/**
 * Roll the timeline marker: only the first `timelineMarker` features
 * recompute; the rest report as rolled back. The stored document
 * keeps every feature — this truncates only the recompute copy.
 */
export function applyTimelineMarker(document: CadDesign): {
  document: CadDesign;
  rolledBackFeatureIds: string[];
} {
  if (document.timelineMarker === undefined) return { document, rolledBackFeatureIds: [] };
  const marker = Math.max(0, Math.min(document.timelineMarker, document.features.length));
  return {
    document: { ...document, features: document.features.slice(0, marker) },
    rolledBackFeatureIds: document.features.slice(marker).map((f) => f.id),
  };
}

/** Configuration + marker, the history half of the recompute pipeline. */
export function applyCadHistory(document: CadDesign): CadHistoryReport {
  const configured = applyActiveConfiguration(document);
  const marked = applyTimelineMarker(configured.document);
  return {
    document: marked.document,
    warnings: configured.warnings,
    rolledBackFeatureIds: marked.rolledBackFeatureIds,
  };
}

/** Snapshot the current parameter values + suppression as a variant. */
export function snapshotConfiguration(
  document: CadDesign,
  id: string,
  name: string,
): CadConfiguration {
  return {
    id,
    name,
    parameterValues: Object.fromEntries(
      (document.parameters ?? [])
        .filter((parameter) => !parameter.expression)
        .map((parameter) => [parameter.name, parameter.value]),
    ),
    suppressedFeatureIds: document.features
      .filter((feature) => feature.kind !== 'sketch' && feature.suppressed)
      .map((feature) => feature.id),
    componentChoices: Object.fromEntries(
      (document.components ?? []).map((instance) => [instance.id, instance.definitionId]),
    ),
    materialId: document.bodyMaterialId,
    appearanceId: document.bodyAppearanceId,
  };
}

export const SKETCH_REFERENCE_FIELDS = ['sketchId'] as const;

/**
 * Delete a feature and heal references to it: sketches lose a deleted
 * construction plane (back to XY), features built on a deleted sketch
 * are suppressed rather than dangling, groups/configurations/derive
 * lists drop the id, and the timeline marker shifts. Every heal is
 * reported so the UI can prompt with exactly what changed.
 */
export function deleteFeatureWithHealing(
  document: CadDesign,
  featureId: string,
): { document: CadDesign; healed: string[] } {
  const deleted = document.features.find((feature) => feature.id === featureId);
  if (!deleted) throw new Error(`unknown CAD feature ${featureId}`);
  const healed: string[] = [];
  const deletedIndex = document.features.findIndex((feature) => feature.id === featureId);
  const features = document.features
    .filter((feature) => feature.id !== featureId)
    .map((feature): CadFeature => {
      if (feature.kind === 'sketch' && feature.planeId === featureId) {
        healed.push(`${feature.name}: construction plane deleted, sketch back on XY`);
        return { ...feature, planeId: undefined };
      }
      if (feature.kind !== 'sketch') {
        for (const field of SKETCH_REFERENCE_FIELDS) {
          if ((feature as unknown as Record<string, unknown>)[field] === featureId) {
            healed.push(`${feature.name}: sketch deleted, feature suppressed`);
            return { ...feature, suppressed: true };
          }
        }
        if (
          (feature.kind === 'loft' || feature.kind === 'surfaceLoft') &&
          feature.sections.some((section) => section.sketchId === featureId)
        ) {
          healed.push(`${feature.name}: loft section sketch deleted, feature suppressed`);
          return { ...feature, suppressed: true };
        }
      }
      return feature;
    });
  return {
    healed,
    document: {
      ...document,
      features,
      timelineMarker:
        document.timelineMarker === undefined
          ? undefined
          : Math.max(0, document.timelineMarker - (deletedIndex < document.timelineMarker ? 1 : 0)),
      featureGroups: (document.featureGroups ?? []).map((group) => ({
        ...group,
        featureIds: group.featureIds.filter((id) => id !== featureId),
      })),
      configurations: (document.configurations ?? []).map((configuration) => ({
        ...configuration,
        suppressedFeatureIds: (configuration.suppressedFeatureIds ?? []).filter(
          (id) => id !== featureId,
        ),
      })),
      componentDefinitions: (document.componentDefinitions ?? []).map((definition) => ({
        ...definition,
        deriveFeatureIds: definition.deriveFeatureIds?.filter((id) => id !== featureId),
      })),
    },
  };
}

export interface CadModelParameter {
  featureId: string;
  featureName: string;
  field: string;
  /** Display name: the user's rename, else `Feature.field`. */
  name: string;
  value: number;
  expression?: string | undefined;
}

/** Every numeric feature input as a model parameter (parity §9). */
export function modelParameters(document: CadDesign): CadModelParameter[] {
  const entries: CadModelParameter[] = [];
  for (const feature of document.features) {
    if (feature.kind === 'sketch') continue;
    for (const [field, value] of Object.entries(feature)) {
      if (typeof value !== 'number') continue;
      const key = `${feature.id}.${field}`;
      entries.push({
        featureId: feature.id,
        featureName: feature.name,
        field,
        name: document.modelParameterNames?.[key] ?? `${feature.name}.${field}`,
        value,
        expression: feature.expressions?.[field],
      });
    }
  }
  return entries;
}

/** Favourites first, then the chosen order; query filters name/comment. */
export function sortParameters(
  parameters: CadParameter[],
  query = '',
  sortBy: 'name' | 'value' | 'unit' = 'name',
): CadParameter[] {
  const needle = query.trim().toLowerCase();
  return parameters
    .filter(
      (parameter) =>
        !needle ||
        parameter.name.toLowerCase().includes(needle) ||
        (parameter.comment ?? '').toLowerCase().includes(needle),
    )
    .sort((a, b) => {
      if (!!a.favourite !== !!b.favourite) return a.favourite ? -1 : 1;
      if (sortBy === 'value') return a.value - b.value;
      if (sortBy === 'unit') return (a.unit ?? 'mm').localeCompare(b.unit ?? 'mm');
      return a.name.localeCompare(b.name);
    });
}

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** Parse CSV rows with quoted cells, escaped quotes, CRLF. */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      if (row.some((entry) => entry.trim() !== '')) rows.push(row);
      row = [];
    } else {
      cell += char;
    }
  }
  row.push(cell);
  if (row.some((entry) => entry.trim() !== '')) rows.push(row);
  return rows;
}

export const PARAMETER_UNITS: CadParameterUnit[] = ['mm', 'cm', 'm', 'in', 'deg', 'unitless'];

/** Parameters CSV: name,value,unit,expression,comment,favourite. */
export function parametersToCsv(parameters: CadParameter[]): string {
  const lines = ['name,value,unit,expression,comment,favourite'];
  for (const parameter of parameters) {
    lines.push(
      [
        parameter.name,
        String(parameter.value),
        parameter.unit ?? 'mm',
        parameter.expression ?? '',
        parameter.comment ?? '',
        parameter.favourite ? 'yes' : '',
      ]
        .map(csvCell)
        .join(','),
    );
  }
  return `${lines.join('\n')}\n`;
}

export function parametersFromCsv(text: string): CadParameter[] {
  const rows = parseCsvRows(text);
  if (rows.length === 0) throw new Error('parameter CSV is empty');
  const header = rows[0]!.map((cell) => cell.trim().toLowerCase());
  const column = (name: string) => header.indexOf(name);
  if (column('name') < 0 || column('value') < 0) {
    throw new Error('parameter CSV needs name and value columns');
  }
  const parameters: CadParameter[] = [];
  for (const row of rows.slice(1)) {
    const get = (name: string) => (column(name) >= 0 ? (row[column(name)] ?? '').trim() : '');
    const name = get('name');
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
      throw new Error(`parameter CSV: invalid parameter name "${name}"`);
    }
    const value = Number(get('value'));
    if (!Number.isFinite(value)) {
      throw new Error(`parameter CSV: ${name} value "${get('value')}" is not a number`);
    }
    const unit = get('unit') as CadParameterUnit;
    parameters.push({
      name,
      value,
      unit: PARAMETER_UNITS.includes(unit) ? unit : 'mm',
      expression: get('expression') || undefined,
      comment: get('comment') || undefined,
      favourite: ['yes', 'true', '1'].includes(get('favourite').toLowerCase()) || undefined,
    });
  }
  return parameters;
}

/**
 * Design-table CSV: one row per configuration, columns
 * name,partNumber, then one column per parameter, plus
 * `suppressed` (semicolon-separated feature ids).
 */
export function configurationsToCsv(document: CadDesign): string {
  const parameterNames = (document.parameters ?? []).map((p) => p.name);
  const lines = [['name', 'partNumber', ...parameterNames, 'suppressed'].map(csvCell).join(',')];
  for (const configuration of document.configurations ?? []) {
    lines.push(
      [
        configuration.name,
        configuration.partNumber ?? '',
        ...parameterNames.map((name) =>
          configuration.parameterValues?.[name] === undefined
            ? ''
            : String(configuration.parameterValues[name]),
        ),
        (configuration.suppressedFeatureIds ?? []).join(';'),
      ]
        .map(csvCell)
        .join(','),
    );
  }
  return `${lines.join('\n')}\n`;
}

export function configurationsFromCsv(text: string): CadConfiguration[] {
  const rows = parseCsvRows(text);
  if (rows.length === 0) throw new Error('configuration CSV is empty');
  const header = rows[0]!.map((cell) => cell.trim());
  if (header[0]?.toLowerCase() !== 'name') {
    throw new Error('configuration CSV needs a name column first');
  }
  return rows.slice(1).map((row, index) => {
    const name = (row[0] ?? '').trim();
    if (!name) throw new Error(`configuration CSV row ${index + 2}: empty name`);
    const parameterValues: Record<string, number> = {};
    let partNumber: string | undefined;
    let suppressedFeatureIds: string[] = [];
    header.forEach((columnName, columnIndex) => {
      const cell = (row[columnIndex] ?? '').trim();
      if (columnIndex === 0 || cell === '') return;
      if (columnName === 'partNumber') {
        partNumber = cell;
      } else if (columnName === 'suppressed') {
        suppressedFeatureIds = cell
          .split(';')
          .map((id) => id.trim())
          .filter(Boolean);
      } else {
        const value = Number(cell);
        if (!Number.isFinite(value)) {
          throw new Error(`configuration CSV: ${name}.${columnName} "${cell}" is not a number`);
        }
        parameterValues[columnName] = value;
      }
    });
    return {
      id: `config-${index + 1}`,
      name,
      partNumber,
      parameterValues,
      suppressedFeatureIds,
    };
  });
}
