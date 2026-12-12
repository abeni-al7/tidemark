-- Run once as the database owner. The API connects as tidemark_api, which can
-- read and write rows in this table but cannot create or alter tables.
create table if not exists tm_reports (
  id          text primary key,
  body        text not null,
  delete_hash bytea not null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null
);
create index if not exists tm_reports_expires on tm_reports (expires_at);
