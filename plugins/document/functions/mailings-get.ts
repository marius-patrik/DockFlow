export const get = (
  record: Record<string, string>,
  mapping: Record<string, string | null>,
  key: string,
) => (mapping[key] ? record[mapping[key] as string] : '')?.trim() ?? '';
