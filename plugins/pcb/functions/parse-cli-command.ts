import { CLI_COMMANDS, type CliCommandSpec, type ParsedCli } from './scripting';
import { splitCommandLine } from './split-command-line';

export function parseCliCommand(line: string): ParsedCli {
  const tokens = splitCommandLine(line.replace(/^kicad-cli\s+/, ''));
  if (!tokens.length || tokens[0] === 'help' || tokens[0] === '--help')
    return { command: null, args: tokens.slice(1), options: {} };
  if (tokens[0] === '--version')
    return {
      command: CLI_COMMANDS[0] as CliCommandSpec,
      args: [],
      options: {},
    };
  // Longest catalogue path that prefixes the tokens wins.
  const spec = [...CLI_COMMANDS]
    .sort((a, b) => b.path.split(' ').length - a.path.split(' ').length)
    .find((candidate) => candidate.path.split(' ').every((word, index) => tokens[index] === word));
  if (!spec)
    return {
      command: null,
      args: tokens,
      options: {},
      error: `unknown command: ${tokens.join(' ')} (try "help")`,
    };
  const rest = tokens.slice(spec.path.split(' ').length);
  const args: string[] = [];
  const options: Record<string, string | true> = {};
  for (let i = 0; i < rest.length; i++) {
    const token = rest[i] as string;
    if (token.startsWith('--')) {
      const [key, inline] = token.slice(2).split('=', 2);
      if (inline !== undefined) options[key as string] = inline;
      else if (rest[i + 1] && !rest[i + 1]?.startsWith('--'))
        options[key as string] = rest[++i] as string;
      else options[key as string] = true;
    } else args.push(token);
  }
  return { command: spec, args, options };
}
