import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { ChevronDown, ChevronUp, LayoutPanelLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { formatVideoStatus } from '@/lib/format-video-status';
import { moveId } from '@/lib/move-id';
import { parseIdList } from '@/lib/parse-id-list';
import { parsePlaylistColumns } from '@/lib/parse-playlist-columns';
import { serialiseIdList } from '@/lib/serialise-id-list';
import { serialisePlaylistColumns } from '@/lib/serialise-playlist-columns';
import { toggleId } from '@/lib/toggle-id';
import { updateSettingsValues } from '@/lib/update-settings-values';
import { useSetting } from '@/lib/use-setting';
import {
  VIDEO_DOCKED_SECTIONS,
  VIDEO_PLAYLIST_COLUMNS,
  VIDEO_TOOLBAR_CONTROLS,
  VIDEO_VIEW_MODES,
} from '@/lib/video-interface';

/**
 * Video slice 23 sidebar section (parity §26): view mode, toolbar
 * control order/visibility, playlist columns + widths, docked
 * sections and accessibility toggles over the canonical `video.*`
 * settings keys (profile video.json layers ship defaults as data).
 */

function IdListEditor<T extends string>({
  label,
  catalogue,
  spec,
  settingKey,
  reorderable,
}: {
  label: string;
  catalogue: readonly T[];
  spec: string;
  settingKey: string;
  reorderable: boolean;
}) {
  const { t } = useTranslation();
  const state = parseIdList(spec, catalogue);
  const save = (next: { visible: T[]; hidden: T[] }) =>
    updateSettingsValues({ [settingKey]: serialiseIdList(next.visible, next.hidden) });
  return (
    <div>
      <p className="text-xs font-medium">{label}</p>
      <ul className="mt-1 space-y-0.5">
        {[...state.visible, ...state.hidden].map((id) => {
          const visible = state.visible.includes(id);
          return (
            <li key={id} className="flex items-center gap-1 text-xs">
              <Checkbox
                aria-label={`${visible ? t('video.interface.hide') : t('video.interface.show')} ${id}`}
                checked={visible}
                onCheckedChange={() => save(toggleId(state, id))}
              />
              <span className={visible ? '' : 'text-muted-foreground line-through'}>{id}</span>
              {reorderable && visible ? (
                <>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`${t('video.interface.moveUp')} ${id}`}
                    onClick={() =>
                      save({ visible: moveId(state.visible, id, -1), hidden: state.hidden })
                    }
                  >
                    <ChevronUp className="size-3" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`${t('video.interface.moveDown')} ${id}`}
                    onClick={() =>
                      save({ visible: moveId(state.visible, id, 1), hidden: state.hidden })
                    }
                  >
                    <ChevronDown className="size-3" />
                  </Button>
                </>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function VideoInterfaceSection({
  statusLine,
}: {
  statusLine: Parameters<typeof formatVideoStatus>[0];
}) {
  const { t, i18n } = useTranslation();
  const viewMode = useSetting<string>('video.viewMode');
  const toolbarControls = useSetting<string>('video.toolbarControls');
  const playlistColumns = useSetting<string>('video.playlistColumns');
  const dockedSections = useSetting<string>('video.dockedSections');
  const statusReadout = useSetting<boolean>('video.statusReadout');
  const reducedMotion = useSetting<string>('video.reducedMotion');
  const highContrast = useSetting<boolean>('video.highContrast');
  const colourBlindSafe = useSetting<boolean>('video.colourBlindSafe');
  const columns = parsePlaylistColumns(playlistColumns ?? '');
  const toggle = (key: string, value: boolean, label: string) => (
    <label className="flex items-center gap-2 text-xs">
      <Checkbox
        checked={value}
        onCheckedChange={(event) => updateSettingsValues({ [key]: event })}
      />
      {label}
    </label>
  );
  return (
    <section aria-label={t('video.interface.title')} className="space-y-3">
      <div className="flex items-center gap-2 text-sm font-medium">
        <LayoutPanelLeft className="size-4" /> {t('video.interface.title')}
      </div>
      <label className="flex items-center justify-between gap-2 text-xs">
        {t('video.interface.viewMode')}
        <ChoiceSelect
          aria-label={t('video.interface.viewMode')}
          className="h-7 rounded-md border bg-background px-1 text-xs"
          value={viewMode ?? 'normal'}
          onValueChange={(event) => updateSettingsValues({ 'video.viewMode': event })}
        >
          {VIDEO_VIEW_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {t(
                mode === 'normal'
                  ? 'video.interface.normal'
                  : mode === 'minimal'
                    ? 'video.interface.minimal'
                    : 'video.interface.fullscreenController',
              )}
            </option>
          ))}
        </ChoiceSelect>
      </label>
      <IdListEditor
        label={t('video.interface.toolbarControls')}
        catalogue={VIDEO_TOOLBAR_CONTROLS}
        spec={toolbarControls ?? ''}
        settingKey="video.toolbarControls"
        reorderable
      />
      <div>
        <p className="text-xs font-medium">{t('video.interface.playlistColumns')}</p>
        <ul className="mt-1 space-y-0.5">
          {columns.columns.map((column) => (
            <li key={column.id} className="flex items-center gap-2 text-xs">
              <span className="w-24">{column.id}</span>
              <input
                type="range"
                min={48}
                max={480}
                step={8}
                aria-label={`${column.id} width`}
                value={column.widthPx}
                onChange={(event) =>
                  updateSettingsValues({
                    'video.playlistColumns': serialisePlaylistColumns(
                      columns.columns.map((entry) =>
                        entry.id === column.id
                          ? { ...entry, widthPx: Number(event.target.value) }
                          : entry,
                      ),
                      columns.hidden,
                    ),
                  })
                }
              />
              <span>{column.widthPx}px</span>
            </li>
          ))}
        </ul>
      </div>
      <IdListEditor
        label={t('video.interface.playlistColumns')}
        catalogue={VIDEO_PLAYLIST_COLUMNS}
        spec={playlistColumns ?? ''}
        settingKey="video.playlistColumns"
        reorderable={false}
      />
      <IdListEditor
        label={t('video.interface.dockedSections')}
        catalogue={VIDEO_DOCKED_SECTIONS}
        spec={dockedSections ?? ''}
        settingKey="video.dockedSections"
        reorderable
      />
      {toggle('video.statusReadout', statusReadout !== false, t('video.interface.statusReadout'))}
      <label className="flex items-center justify-between gap-2 text-xs">
        {t('video.interface.reducedMotion')}
        <ChoiceSelect
          aria-label={t('video.interface.reducedMotion')}
          className="h-7 rounded-md border bg-background px-1 text-xs"
          value={reducedMotion ?? 'auto'}
          onValueChange={(event) => updateSettingsValues({ 'video.reducedMotion': event })}
        >
          <option value="auto">Auto</option>
          <option value="on">On</option>
          <option value="off">Off</option>
        </ChoiceSelect>
      </label>
      {toggle('video.highContrast', highContrast === true, t('video.interface.highContrast'))}
      {toggle(
        'video.colourBlindSafe',
        colourBlindSafe === true,
        t('video.interface.colourBlindSafe'),
      )}
      {statusReadout !== false ? (
        <p role="status" className="text-xs text-muted-foreground">
          {formatVideoStatus(statusLine, i18n.language) || '—'}
        </p>
      ) : null}
      <Button
        size="sm"
        variant="outline"
        onClick={() =>
          updateSettingsValues({
            'video.viewMode': 'normal',
            'video.toolbarControls': '',
            'video.playlistColumns': '',
            'video.dockedSections': '',
            'video.statusReadout': true,
            'video.reducedMotion': 'auto',
            'video.highContrast': false,
            'video.colourBlindSafe': false,
          })
        }
      >
        {t('video.interface.reset')}
      </Button>
    </section>
  );
}
