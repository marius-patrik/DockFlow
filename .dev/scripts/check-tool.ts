import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { ProvisionTool, ToolStatus } from './provision-tools';
import { onPath } from './provision-tools-on-path';

function binaryFile(tool: ProvisionTool, platform: string): string {
  return platform === 'win32' ? `${tool.binary}.exe` : tool.binary;
}

function runCapture(bin: string, args: string[]): { code: number | null; output: string } {
  const result = spawnSync(bin, args, { encoding: 'utf8', timeout: 30_000, input: '' });
  return {
    code: result.status,
    output: `${result.stdout ?? ''}${result.stderr ?? ''}${result.error ? String(result.error) : ''}`,
  };
}

export function checkTool(
  tool: ProvisionTool,
  toolsDir: string,
  env: Record<string, string | undefined> = process.env,
  platform: string = process.platform,
): ToolStatus {
  const file = binaryFile(tool, platform);
  const managed = path.join(toolsDir, tool.managedDir, file);
  const fromEnv = env[tool.envVar];
  const candidates: Array<[ToolStatus['source'], string]> = [
    ...(fromEnv ? [['env', fromEnv] as [ToolStatus['source'], string]] : []),
    ['managed', managed],
    ...(onPath(file, env)
      ? [['path', onPath(file, env) as string] as [ToolStatus['source'], string]]
      : []),
  ];
  for (const [source, bin] of candidates) {
    if (source !== 'env' && !existsSync(bin)) continue;
    const version = runCapture(bin, tool.versionArgs);
    if (!tool.versionPattern.test(version.output)) {
      return {
        id: tool.id,
        ok: false,
        source,
        bin,
        detail: `present but failed to run (exit ${version.code}): ${version.output.trim().split('\n')[0] ?? ''}`,
      };
    }
    if (tool.requiredDecoders) {
      const decoders = runCapture(bin, ['-hide_banner', '-decoders']).output;
      const missing = tool.requiredDecoders.filter(
        (decoder) => !new RegExp(`\\b${decoder}\\b`).test(decoders),
      );
      if (missing.length > 0) {
        return {
          id: tool.id,
          ok: false,
          source,
          bin,
          detail: `ffmpeg lacks required decoder(s): ${missing.join(', ')}`,
        };
      }
    }
    if (tool.requiredEncoders) {
      const encoders = runCapture(bin, ['-hide_banner', '-encoders']).output;
      const missing = tool.requiredEncoders.filter(
        (encoder) => !new RegExp(`\\b${encoder}\\b`).test(encoders),
      );
      if (missing.length > 0) {
        return {
          id: tool.id,
          ok: false,
          source,
          bin,
          detail: `ffmpeg lacks required encoder(s): ${missing.join(', ')}`,
        };
      }
    }
    return {
      id: tool.id,
      ok: true,
      source,
      bin,
      detail: version.output.trim().split('\n')[0] ?? 'ok',
    };
  }
  return {
    id: tool.id,
    ok: false,
    source: 'missing',
    bin: managed,
    detail: `not installed; ${tool.systemHint}, set ${tool.envVar}, or run provision-tools --install`,
  };
}
