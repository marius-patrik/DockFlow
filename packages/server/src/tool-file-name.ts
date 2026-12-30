/** Binary file name for the platform: pandoc -> pandoc.exe on Windows. */
export function toolFileName(name: string, platform: string = process.platform): string {
  return platform === 'win32' && !name.toLowerCase().endsWith('.exe') ? `${name}.exe` : name;
}
