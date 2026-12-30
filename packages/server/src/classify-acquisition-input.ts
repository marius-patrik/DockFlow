export function classifyAcquisitionInput(input: string): 'magnet' | 'youtube' | 'http' {
  const value = input.trim();
  if (value.startsWith('magnet:?')) return 'magnet';
  if (/^(https?:\/\/)?(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//i.test(value))
    return 'youtube';
  return 'http';
}
