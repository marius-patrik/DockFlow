import { resolveTool } from '../resolve-tool';

export function ytDlpPath(): string {
  return resolveTool(['music', 'yt-dlp'], process.env.YT_DLP_BIN);
}
