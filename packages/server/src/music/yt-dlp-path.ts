import { resolveTool } from '../tool-path';

export function ytDlpPath(): string {
  return resolveTool(['music', 'yt-dlp'], process.env.YT_DLP_BIN);
}
