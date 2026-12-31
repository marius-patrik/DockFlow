export const mapLabels = (
  labels: Array<string | { name?: string | undefined; color?: string | null }> | undefined,
) =>
  (labels ?? []).map((label) =>
    typeof label === 'string'
      ? { name: label, color: '888888' }
      : { name: label.name ?? '', color: label.color ?? '888888' },
  );
