import type { CodespaceMachine } from '@dockflow/lib/github-codespaces-copilot';

export function machineLabel(machine: CodespaceMachine): string {
  const base = machine.displayName || machine.name;
  const specs = [
    machine.cpus ? `${machine.cpus} CPU` : '',
    machine.memoryGb ? `${machine.memoryGb} GB RAM` : '',
    machine.storageGb ? `${machine.storageGb} GB storage` : '',
  ].filter(Boolean);
  return specs.length ? `${base} (${specs.join(' · ')})` : base;
}
