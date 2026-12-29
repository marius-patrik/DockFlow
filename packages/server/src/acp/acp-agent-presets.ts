import type { AcpAgentPreset } from './acp-types';
import { mockAgentPath } from './mock-agent-path';

/**
 * Agent presets. Commands are resolved on PATH; override a command with
 * ACP_CLAUDE_CODE_COMMAND / ACP_CODEX_COMMAND / ACP_GEMINI_COMMAND in .env
 * (e.g. an absolute path or an `npx` wrapper script).
 *
 * - claude-code: `claude-code-acp` from @zed-industries/claude-code-acp
 *   (npm i -g @zed-industries/claude-code-acp), uses ANTHROPIC_API_KEY or
 *   the local Claude Code login.
 * - codex: `codex-acp` from @zed-industries/codex-acp
 *   (npm i -g @zed-industries/codex-acp), uses OPENAI_API_KEY or Codex login.
 * - gemini: Gemini CLI's built-in ACP mode (npm i -g @google/gemini-cli),
 *   uses GEMINI_API_KEY or Google login.
 * - mock: bundled test agent (packages/server/src/acp/mock-agent.ts), no keys needed.
 */
export function acpAgentPresets(): AcpAgentPreset[] {
  return [
    {
      id: 'claude-code',
      label: 'Claude Code',
      command: process.env.ACP_CLAUDE_CODE_COMMAND || 'claude-code-acp',
      args: [],
      description:
        'Anthropic Claude Code via @zed-industries/claude-code-acp (npm i -g @zed-industries/claude-code-acp)',
    },
    {
      id: 'codex',
      label: 'Codex',
      command: process.env.ACP_CODEX_COMMAND || 'codex-acp',
      args: [],
      description: 'Muse via @zed-industries/codex-acp (npm i -g @zed-industries/codex-acp)',
    },
    {
      id: 'gemini',
      label: 'Gemini CLI',
      command: process.env.ACP_GEMINI_COMMAND || 'gemini',
      args: ['--experimental-acp'],
      description: 'Google Gemini CLI in ACP mode (npm i -g @google/gemini-cli)',
    },
    {
      id: 'mock',
      label: 'Mock agent (test)',
      command: 'bun',
      args: ['run', mockAgentPath()],
      description: 'Bundled mock ACP agent for testing the wiring; no API keys needed',
    },
  ];
}
