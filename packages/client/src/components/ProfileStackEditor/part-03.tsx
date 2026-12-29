import { useState } from 'react';
import { Plus } from '@/components/AnimatedIcon';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { type ProfileFolder, THEME_LAYER_KINDS, type ThemeLayerKind } from '@/lib/theme-stack';

export function AddLayerRow({
  profiles,
  onAdd,
}: {
  profiles: ProfileFolder[];
  onAdd: (profileId: string, kind: ThemeLayerKind) => void;
}) {
  const [profileId, setProfileId] = useState(profiles[0]?.manifest.id ?? '');
  const [kind, setKind] = useState<ThemeLayerKind>('color');
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={profileId} onValueChange={(v) => v && setProfileId(v)}>
        <SelectTrigger className="w-44">
          <SelectValue placeholder="Profile…" />
        </SelectTrigger>
        <SelectContent>
          {profiles.map((profile) => (
            <SelectItem key={profile.manifest.id} value={profile.manifest.id}>
              {profile.manifest.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={kind} onValueChange={(v) => v && setKind(v as ThemeLayerKind)}>
        <SelectTrigger className="w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {THEME_LAYER_KINDS.map((entry) => (
            <SelectItem key={entry} value={entry}>
              {entry}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        size="sm"
        variant="outline"
        disabled={!profileId}
        onClick={() => onAdd(profileId, kind)}
      >
        <Plus className="size-3.5" /> Add layer on top
      </Button>
    </div>
  );
}
