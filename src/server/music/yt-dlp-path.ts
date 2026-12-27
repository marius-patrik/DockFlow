import path from 'node:path';

export function ytDlpPath(): string {
  return (
    process.env.YT_DLP_BIN ??
    path.join(process.env.HOME ?? '/home/hatch', 'workspace/tools/music/yt-dlp')
  );
}
