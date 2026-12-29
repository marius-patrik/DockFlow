-- contract: workspace_id stamp trigger + validated not-null CHECKs (row 21).
-- The previous app version keeps writing safely: the stamp trigger fills a
-- null workspace_id from the row owner's personal workspace at insert, so
-- no running writer can produce a row the CHECK refuses. Backfill runs
-- between trigger creation and CHECK validation, in this transaction.
create schema if not exists dockflow_private;
grant usage on schema dockflow_private to public;

create or replace function dockflow_private.stamp_workspace_id() returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  row_json jsonb := to_jsonb(new);
  row_owner_id text := row_json ->> tg_argv[0];
  personal_id uuid;
begin
  if row_json ->> 'workspace_id' is not null or row_owner_id is null or row_owner_id = '' then
    return new;
  end if;
  select w.id into personal_id from public.workspaces w
  where w.owner_id = row_owner_id and w.kind = 'personal' and w.deleted_at is null
  limit 1;
  if personal_id is null then
    insert into public.workspaces (id, owner_id, name, slug, kind)
    select gen_random_uuid(), row_owner_id, 'Personal',
      case when exists (
        select 1 from public.workspaces w
        where w.owner_id = row_owner_id and w.slug = 'personal'
      ) then 'personal-' || substr(md5(row_owner_id), 1, 8) else 'personal' end,
      'personal'
    on conflict do nothing;
    select w.id into personal_id from public.workspaces w
    where w.owner_id = row_owner_id and w.kind = 'personal' and w.deleted_at is null
    limit 1;
    if personal_id is not null then
      insert into public.workspace_members (workspace_id, user_id, role)
      values (personal_id, row_owner_id, 'owner')
      on conflict do nothing;
    end if;
  end if;
  if personal_id is null then
    return new;
  end if;
  return jsonb_populate_record(new, jsonb_build_object('workspace_id', personal_id));
end;
$$;

grant execute on function dockflow_private.stamp_workspace_id() to public;
drop trigger if exists diagrams_stamp_workspace_id on diagrams;
create trigger diagrams_stamp_workspace_id before insert or update of workspace_id, user_id on diagrams for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists illustrator_documents_stamp_workspace_id on illustrator_documents;
create trigger illustrator_documents_stamp_workspace_id before insert or update of workspace_id, user_id on illustrator_documents for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists presentations_stamp_workspace_id on presentations;
create trigger presentations_stamp_workspace_id before insert or update of workspace_id, user_id on presentations for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists sheet_workbooks_stamp_workspace_id on sheet_workbooks;
create trigger sheet_workbooks_stamp_workspace_id before insert or update of workspace_id, user_id on sheet_workbooks for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists blender_scenes_stamp_workspace_id on blender_scenes;
create trigger blender_scenes_stamp_workspace_id before insert or update of workspace_id, user_id on blender_scenes for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists cad_designs_stamp_workspace_id on cad_designs;
create trigger cad_designs_stamp_workspace_id before insert or update of workspace_id, user_id on cad_designs for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists document_states_stamp_workspace_id on document_states;
create trigger document_states_stamp_workspace_id before insert or update of workspace_id, user_id on document_states for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists music_playlists_stamp_workspace_id on music_playlists;
create trigger music_playlists_stamp_workspace_id before insert or update of workspace_id, user_id on music_playlists for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists video_playlists_stamp_workspace_id on video_playlists;
create trigger video_playlists_stamp_workspace_id before insert or update of workspace_id, user_id on video_playlists for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists music_tracks_stamp_workspace_id on music_tracks;
create trigger music_tracks_stamp_workspace_id before insert or update of workspace_id, user_id on music_tracks for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists music_podcasts_stamp_workspace_id on music_podcasts;
create trigger music_podcasts_stamp_workspace_id before insert or update of workspace_id, user_id on music_podcasts for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists music_podcast_episodes_stamp_workspace_id on music_podcast_episodes;
create trigger music_podcast_episodes_stamp_workspace_id before insert or update of workspace_id, user_id on music_podcast_episodes for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists music_stations_stamp_workspace_id on music_stations;
create trigger music_stations_stamp_workspace_id before insert or update of workspace_id, user_id on music_stations for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists music_history_stamp_workspace_id on music_history;
create trigger music_history_stamp_workspace_id before insert or update of workspace_id, user_id on music_history for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists music_queue_stamp_workspace_id on music_queue;
create trigger music_queue_stamp_workspace_id before insert or update of workspace_id, user_id on music_queue for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists music_acquisitions_stamp_workspace_id on music_acquisitions;
create trigger music_acquisitions_stamp_workspace_id before insert or update of workspace_id, user_id on music_acquisitions for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists video_library_items_stamp_workspace_id on video_library_items;
create trigger video_library_items_stamp_workspace_id before insert or update of workspace_id, user_id on video_library_items for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists video_bookmarks_stamp_workspace_id on video_bookmarks;
create trigger video_bookmarks_stamp_workspace_id before insert or update of workspace_id, user_id on video_bookmarks for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists conversations_stamp_workspace_id on conversations;
create trigger conversations_stamp_workspace_id before insert or update of workspace_id, user_id on conversations for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists db_connections_stamp_workspace_id on db_connections;
create trigger db_connections_stamp_workspace_id before insert or update of workspace_id, user_id on db_connections for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists ssh_hosts_stamp_workspace_id on ssh_hosts;
create trigger ssh_hosts_stamp_workspace_id before insert or update of workspace_id, user_id on ssh_hosts for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists layouts_stamp_workspace_id on layouts;
create trigger layouts_stamp_workspace_id before insert or update of workspace_id, user_id on layouts for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists nodes_stamp_workspace_id on nodes;
create trigger nodes_stamp_workspace_id before insert or update of workspace_id, owner_id on nodes for each row execute function dockflow_private.stamp_workspace_id('owner_id');
drop trigger if exists search_chunks_stamp_workspace_id on search_chunks;
create trigger search_chunks_stamp_workspace_id before insert or update of workspace_id, user_id on search_chunks for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists audit_events_stamp_workspace_id on audit_events;
create trigger audit_events_stamp_workspace_id before insert or update of workspace_id, user_id on audit_events for each row execute function dockflow_private.stamp_workspace_id('user_id');
drop trigger if exists outbox_events_stamp_workspace_id on outbox_events;
create trigger outbox_events_stamp_workspace_id before insert or update of workspace_id, user_id on outbox_events for each row execute function dockflow_private.stamp_workspace_id('user_id');
--> statement-breakpoint
insert into workspaces (id, owner_id, name, slug, kind)
select gen_random_uuid(), u.id, 'Personal',
  case when exists (
    select 1 from workspaces w where w.owner_id = u.id and w.slug = 'personal'
  ) then 'personal-' || substr(md5(u.id), 1, 8) else 'personal' end,
  'personal'
from "user" u
where not exists (
  select 1 from workspaces w
  where w.owner_id = u.id and w.kind = 'personal' and w.deleted_at is null
)
on conflict do nothing;
insert into workspace_members (workspace_id, user_id, role)
select w.id, w.owner_id, 'owner' from workspaces w
where w.kind = 'personal' and w.deleted_at is null
on conflict do nothing;
update diagrams set workspace_id = w.id from workspaces w where w.owner_id = diagrams.user_id and w.kind = 'personal' and w.deleted_at is null and diagrams.workspace_id is null;
update illustrator_documents set workspace_id = w.id from workspaces w where w.owner_id = illustrator_documents.user_id and w.kind = 'personal' and w.deleted_at is null and illustrator_documents.workspace_id is null;
update presentations set workspace_id = w.id from workspaces w where w.owner_id = presentations.user_id and w.kind = 'personal' and w.deleted_at is null and presentations.workspace_id is null;
update sheet_workbooks set workspace_id = w.id from workspaces w where w.owner_id = sheet_workbooks.user_id and w.kind = 'personal' and w.deleted_at is null and sheet_workbooks.workspace_id is null;
update blender_scenes set workspace_id = w.id from workspaces w where w.owner_id = blender_scenes.user_id and w.kind = 'personal' and w.deleted_at is null and blender_scenes.workspace_id is null;
update cad_designs set workspace_id = w.id from workspaces w where w.owner_id = cad_designs.user_id and w.kind = 'personal' and w.deleted_at is null and cad_designs.workspace_id is null;
update document_states set workspace_id = w.id from workspaces w where w.owner_id = document_states.user_id and w.kind = 'personal' and w.deleted_at is null and document_states.workspace_id is null;
update music_playlists set workspace_id = w.id from workspaces w where w.owner_id = music_playlists.user_id and w.kind = 'personal' and w.deleted_at is null and music_playlists.workspace_id is null;
update video_playlists set workspace_id = w.id from workspaces w where w.owner_id = video_playlists.user_id and w.kind = 'personal' and w.deleted_at is null and video_playlists.workspace_id is null;
update music_tracks set workspace_id = w.id from workspaces w where w.owner_id = music_tracks.user_id and w.kind = 'personal' and w.deleted_at is null and music_tracks.workspace_id is null;
update music_podcasts set workspace_id = w.id from workspaces w where w.owner_id = music_podcasts.user_id and w.kind = 'personal' and w.deleted_at is null and music_podcasts.workspace_id is null;
update music_podcast_episodes set workspace_id = w.id from workspaces w where w.owner_id = music_podcast_episodes.user_id and w.kind = 'personal' and w.deleted_at is null and music_podcast_episodes.workspace_id is null;
update music_stations set workspace_id = w.id from workspaces w where w.owner_id = music_stations.user_id and w.kind = 'personal' and w.deleted_at is null and music_stations.workspace_id is null;
update music_history set workspace_id = w.id from workspaces w where w.owner_id = music_history.user_id and w.kind = 'personal' and w.deleted_at is null and music_history.workspace_id is null;
update music_queue set workspace_id = w.id from workspaces w where w.owner_id = music_queue.user_id and w.kind = 'personal' and w.deleted_at is null and music_queue.workspace_id is null;
update music_acquisitions set workspace_id = w.id from workspaces w where w.owner_id = music_acquisitions.user_id and w.kind = 'personal' and w.deleted_at is null and music_acquisitions.workspace_id is null;
update video_library_items set workspace_id = w.id from workspaces w where w.owner_id = video_library_items.user_id and w.kind = 'personal' and w.deleted_at is null and video_library_items.workspace_id is null;
update video_bookmarks set workspace_id = w.id from workspaces w where w.owner_id = video_bookmarks.user_id and w.kind = 'personal' and w.deleted_at is null and video_bookmarks.workspace_id is null;
update conversations set workspace_id = w.id from workspaces w where w.owner_id = conversations.user_id and w.kind = 'personal' and w.deleted_at is null and conversations.workspace_id is null;
update db_connections set workspace_id = w.id from workspaces w where w.owner_id = db_connections.user_id and w.kind = 'personal' and w.deleted_at is null and db_connections.workspace_id is null;
update ssh_hosts set workspace_id = w.id from workspaces w where w.owner_id = ssh_hosts.user_id and w.kind = 'personal' and w.deleted_at is null and ssh_hosts.workspace_id is null;
update layouts set workspace_id = w.id from workspaces w where w.owner_id = layouts.user_id and w.kind = 'personal' and w.deleted_at is null and layouts.workspace_id is null;
update nodes set workspace_id = w.id from workspaces w where w.owner_id = nodes.owner_id and w.kind = 'personal' and w.deleted_at is null and nodes.workspace_id is null;
update search_chunks set workspace_id = w.id from workspaces w where w.owner_id = search_chunks.user_id and w.kind = 'personal' and w.deleted_at is null and search_chunks.workspace_id is null;
update audit_events set workspace_id = w.id from workspaces w where w.owner_id = audit_events.user_id and w.kind = 'personal' and w.deleted_at is null and audit_events.workspace_id is null;
update outbox_events set workspace_id = w.id from workspaces w where w.owner_id = outbox_events.user_id and w.kind = 'personal' and w.deleted_at is null and outbox_events.workspace_id is null;
update workspaces w set storage_bytes =
  coalesce((select sum(b.size_bytes) from file_versions fv
    join blobs b on b.sha256 = fv.blob_sha where fv.workspace_id = w.id), 0)
  + coalesce((select sum(b.size_bytes) from media_derivatives md
    join blobs b on b.sha256 = md.blob_sha where md.workspace_id = w.id), 0)
  + coalesce((select sum(b.size_bytes) from doc_versions dv
    join blobs b on b.sha256 = dv.blob_sha where dv.workspace_id = w.id), 0);
--> statement-breakpoint
ALTER TABLE "diagrams" ADD CONSTRAINT "diagrams_workspace_id_not_null" CHECK ("diagrams"."workspace_id" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "diagrams" VALIDATE CONSTRAINT "diagrams_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "illustrator_documents" ADD CONSTRAINT "illustrator_documents_workspace_id_not_null" CHECK ("illustrator_documents"."workspace_id" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "illustrator_documents" VALIDATE CONSTRAINT "illustrator_documents_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "presentations" ADD CONSTRAINT "presentations_workspace_id_not_null" CHECK ("presentations"."workspace_id" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "presentations" VALIDATE CONSTRAINT "presentations_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "sheet_workbooks" ADD CONSTRAINT "sheet_workbooks_workspace_id_not_null" CHECK ("sheet_workbooks"."workspace_id" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "sheet_workbooks" VALIDATE CONSTRAINT "sheet_workbooks_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "blender_scenes" ADD CONSTRAINT "blender_scenes_workspace_id_not_null" CHECK ("blender_scenes"."workspace_id" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "blender_scenes" VALIDATE CONSTRAINT "blender_scenes_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "cad_designs" ADD CONSTRAINT "cad_designs_workspace_id_not_null" CHECK ("cad_designs"."workspace_id" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "cad_designs" VALIDATE CONSTRAINT "cad_designs_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "document_states" ADD CONSTRAINT "document_states_workspace_id_not_null" CHECK ("document_states"."workspace_id" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "document_states" VALIDATE CONSTRAINT "document_states_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "music_playlists" ADD CONSTRAINT "music_playlists_workspace_id_not_null" CHECK ("music_playlists"."workspace_id" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "music_playlists" VALIDATE CONSTRAINT "music_playlists_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "video_playlists" ADD CONSTRAINT "video_playlists_workspace_id_not_null" CHECK ("video_playlists"."workspace_id" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "video_playlists" VALIDATE CONSTRAINT "video_playlists_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "music_tracks" ADD CONSTRAINT "music_tracks_workspace_id_not_null" CHECK ("music_tracks"."workspace_id" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "music_tracks" VALIDATE CONSTRAINT "music_tracks_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "music_podcasts" ADD CONSTRAINT "music_podcasts_workspace_id_not_null" CHECK ("music_podcasts"."workspace_id" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "music_podcasts" VALIDATE CONSTRAINT "music_podcasts_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "music_podcast_episodes" ADD CONSTRAINT "music_podcast_episodes_workspace_id_not_null" CHECK ("music_podcast_episodes"."workspace_id" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "music_podcast_episodes" VALIDATE CONSTRAINT "music_podcast_episodes_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "music_stations" ADD CONSTRAINT "music_stations_workspace_id_not_null" CHECK ("music_stations"."workspace_id" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "music_stations" VALIDATE CONSTRAINT "music_stations_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "music_history" ADD CONSTRAINT "music_history_workspace_id_not_null" CHECK ("music_history"."workspace_id" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "music_history" VALIDATE CONSTRAINT "music_history_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "music_queue" ADD CONSTRAINT "music_queue_workspace_id_not_null" CHECK ("music_queue"."workspace_id" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "music_queue" VALIDATE CONSTRAINT "music_queue_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "music_acquisitions" ADD CONSTRAINT "music_acquisitions_workspace_id_not_null" CHECK ("music_acquisitions"."workspace_id" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "music_acquisitions" VALIDATE CONSTRAINT "music_acquisitions_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "video_library_items" ADD CONSTRAINT "video_library_items_workspace_id_not_null" CHECK ("video_library_items"."workspace_id" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "video_library_items" VALIDATE CONSTRAINT "video_library_items_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "video_bookmarks" ADD CONSTRAINT "video_bookmarks_workspace_id_not_null" CHECK ("video_bookmarks"."workspace_id" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "video_bookmarks" VALIDATE CONSTRAINT "video_bookmarks_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_workspace_id_not_null" CHECK ("conversations"."workspace_id" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "conversations" VALIDATE CONSTRAINT "conversations_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "db_connections" ADD CONSTRAINT "db_connections_workspace_id_not_null" CHECK ("db_connections"."workspace_id" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "db_connections" VALIDATE CONSTRAINT "db_connections_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "ssh_hosts" ADD CONSTRAINT "ssh_hosts_workspace_id_not_null" CHECK ("ssh_hosts"."workspace_id" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "ssh_hosts" VALIDATE CONSTRAINT "ssh_hosts_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "layouts" ADD CONSTRAINT "layouts_workspace_id_not_null" CHECK ("layouts"."workspace_id" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "layouts" VALIDATE CONSTRAINT "layouts_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "nodes" ADD CONSTRAINT "nodes_workspace_id_not_null" CHECK ("nodes"."workspace_id" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "nodes" VALIDATE CONSTRAINT "nodes_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "search_chunks" ADD CONSTRAINT "search_chunks_workspace_id_not_null" CHECK ("search_chunks"."workspace_id" is not null) NOT VALID;--> statement-breakpoint
ALTER TABLE "search_chunks" VALIDATE CONSTRAINT "search_chunks_workspace_id_not_null";
