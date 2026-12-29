DO $$
BEGIN
  EXECUTE 'CREATE EXTENSION IF NOT EXISTS pg_stat_statements';
EXCEPTION
  WHEN insufficient_privilege OR feature_not_supported THEN
    RAISE NOTICE 'pg_stat_statements extension not created (needs superuser and shared_preload_libraries); db.observability reports it as not enabled';
END
$$;
