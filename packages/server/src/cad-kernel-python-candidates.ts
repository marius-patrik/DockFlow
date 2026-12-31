export function cadKernelPythonCandidates(platform: string = process.platform): string[][] {
  // Windows venvs use Scripts/python.exe; POSIX uses bin/python.
  return platform === 'win32'
    ? [
        ['cad-venv', 'Scripts', 'python.exe'],
        ['cad-venv', 'bin', 'python'],
      ]
    : [
        ['cad-venv', 'bin', 'python'],
        ['cad-venv', 'Scripts', 'python.exe'],
      ];
}
