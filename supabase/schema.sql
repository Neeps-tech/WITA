-- WITA backend schema for Supabase.
-- Run this once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Safe to re-run: every statement is idempotent.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.news (
  id          text primary key,
  slug        text not null unique,
  date        text not null,              -- display date, e.g. "January 11, 2025"
  category    text not null default 'General',
  title       text not null,
  summary     text not null,
  excerpt     text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.events (
  id          text primary key,
  day         text not null,
  month       text not null,
  title       text not null,
  schedule    text not null,
  venue       text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.contact_messages (
  id            text primary key,
  full_name     text not null,
  email         text not null,
  organization  text not null default '',
  message       text not null,
  source        text not null default 'contact-form',
  created_at    timestamptz not null default now()
);

create table if not exists public.newsletter_subscribers (
  id          text primary key,
  email       text not null,
  source      text not null default 'newsletter-form',
  created_at  timestamptz not null default now()
);

-- Case-insensitive uniqueness so "A@x.com" and "a@x.com" count as one subscriber.
create unique index if not exists newsletter_subscribers_email_key
  on public.newsletter_subscribers (lower(email));

create table if not exists public.gallery_items (
  id             text primary key,
  filename       text not null,           -- object path inside the "gallery" storage bucket
  original_name  text not null,
  url            text not null,           -- public URL served by Supabase Storage
  mime_type      text not null,
  size           bigint not null default 0,
  caption        text not null default '',
  created_at     timestamptz not null default now()
);

-- First-party, cookieless page-view analytics. visitor_hash is a daily-rotating
-- one-way hash (no IP addresses or user agents are stored).
create table if not exists public.page_views (
  id             bigint generated always as identity primary key,
  path           text not null,
  referrer_host  text not null default '',
  country        text not null default '',
  device         text not null default '',
  browser        text not null default '',
  visitor_hash   text not null,
  created_at     timestamptz not null default now()
);

create index if not exists page_views_created_at_idx on public.page_views (created_at desc);

create index if not exists news_created_at_idx             on public.news (created_at desc);
create index if not exists events_created_at_idx           on public.events (created_at desc);
create index if not exists contact_messages_created_at_idx on public.contact_messages (created_at desc);
create index if not exists newsletter_created_at_idx       on public.newsletter_subscribers (created_at desc);
create index if not exists gallery_items_created_at_idx    on public.gallery_items (created_at desc);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- RLS is ON with no policies, so the public anon key can read/write nothing.
-- All access goes through the Next.js API using the service-role key, which
-- bypasses RLS. Admin checks stay in the app (Google OAuth + email allowlist).
-- ---------------------------------------------------------------------------

alter table public.news                   enable row level security;
alter table public.events                 enable row level security;
alter table public.contact_messages       enable row level security;
alter table public.newsletter_subscribers enable row level security;
alter table public.gallery_items          enable row level security;
alter table public.page_views             enable row level security;

-- Newer Supabase projects don't grant API roles access to tables created in SQL.
-- Only the server's service role (the secret key) gets access; anon/authenticated get none
-- (Supabase's defaults give them TRUNCATE etc., which bypasses RLS, so revoke everything).
revoke all
  on public.news, public.events, public.contact_messages,
     public.newsletter_subscribers, public.gallery_items, public.page_views
  from anon, authenticated;

grant select, insert, update, delete
  on public.news, public.events, public.contact_messages,
     public.newsletter_subscribers, public.gallery_items, public.page_views
  to service_role;

-- ---------------------------------------------------------------------------
-- Storage bucket for gallery images (publicly readable, writes via service role)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'gallery',
  'gallery',
  true,
  10485760, -- 10 MB, matches the upload route limit
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
