import type { ClientSourceMode, DevicePermission, DeviceSource } from './music-residency-depth';

export function normalizeDeviceSources(raw: unknown, cap = 32): DeviceSource[] {
  if (!Array.isArray(raw)) return [];
  const out: DeviceSource[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || out.length >= cap) continue;
    const record = entry as Record<string, unknown>;
    const id = typeof record.id === 'string' ? record.id.slice(0, 128) : '';
    const name = typeof record.name === 'string' ? record.name.slice(0, 200) : '';
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    const modes: ClientSourceMode[] = ['file-system-access', 'directory-input', 'tauri', 'none'];
    const permissions: DevicePermission[] = ['granted', 'prompt', 'denied', 'unknown'];
    out.push({
      id,
      deviceId: typeof record.deviceId === 'string' ? record.deviceId.slice(0, 128) : '',
      deviceName: typeof record.deviceName === 'string' ? record.deviceName.slice(0, 128) : '',
      name,
      mode: modes.includes(record.mode as ClientSourceMode)
        ? (record.mode as ClientSourceMode)
        : 'none',
      permission: permissions.includes(record.permission as DevicePermission)
        ? (record.permission as DevicePermission)
        : 'unknown',
      trackCount:
        typeof record.trackCount === 'number' && record.trackCount > 0
          ? Math.round(record.trackCount)
          : 0,
      missingCount:
        typeof record.missingCount === 'number' && record.missingCount > 0
          ? Math.round(record.missingCount)
          : 0,
      lastSeenAt: typeof record.lastSeenAt === 'string' ? record.lastSeenAt : null,
    });
  }
  return out;
}
