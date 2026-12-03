CREATE SCHEMA IF NOT EXISTS dhruv;
REVOKE ALL ON SCHEMA dhruv FROM PUBLIC;

CREATE TABLE IF NOT EXISTS dhruv.expeditions (
  id uuid PRIMARY KEY,
  slug text UNIQUE NOT NULL,
  name text NOT NULL
);

CREATE SEQUENCE IF NOT EXISTS dhruv.change_cursor;

DO $schema$
DECLARE
  entity text;
BEGIN
  FOREACH entity IN ARRAY ARRAY[
    'stations', 'legs', 'crates', 'custody_events', 'inventory_items',
    'consumption_log', 'people', 'field_parties', 'incidents',
    'incident_events', 'sync_conflicts'
  ] LOOP
    EXECUTE format('CREATE TABLE IF NOT EXISTS dhruv.%I (
      id uuid PRIMARY KEY,
      expedition_id uuid NOT NULL REFERENCES dhruv.expeditions(id),
      status text GENERATED ALWAYS AS (data->>''status'') STORED,
      updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      version integer NOT NULL DEFAULT 1 CHECK (version > 0),
      deleted boolean NOT NULL DEFAULT false,
      cursor bigint NOT NULL DEFAULT nextval(''dhruv.change_cursor''),
      data jsonb NOT NULL CHECK (jsonb_typeof(data) = ''object'')
    )', entity);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON dhruv.%I (expedition_id, cursor)', entity || '_cursor_idx', entity);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON dhruv.%I (expedition_id, status)', entity || '_status_idx', entity);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON dhruv.%I (updated_at)', entity || '_updated_idx', entity);
  END LOOP;
END
$schema$;
