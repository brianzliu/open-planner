begin;

create schema if not exists open_planner_private;
revoke all on schema open_planner_private from public, anon, authenticated;

create table if not exists open_planner_private.capacity (
  singleton boolean primary key default true check (singleton),
  max_accounts integer check (max_accounts >= 0),
  max_workspace_bytes bigint not null check (max_workspace_bytes > 0),
  max_total_bytes bigint check (max_total_bytes > 0),
  max_database_bytes bigint check (max_database_bytes > 0),
  accounts integer not null default 0 check (accounts >= 0),
  workspace_bytes bigint not null default 0 check (workspace_bytes >= 0)
);

create table if not exists open_planner_private.workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision uuid not null,
  planner_data jsonb not null,
  bytes bigint not null check (bytes >= 0)
);

create table if not exists open_planner_private.attachments (
  user_id uuid not null references open_planner_private.workspaces(user_id) on delete cascade,
  id uuid not null,
  contents bytea not null check (octet_length(contents) between 28 and 10000028),
  primary key (user_id, id)
);

alter table open_planner_private.capacity enable row level security;
alter table open_planner_private.workspaces enable row level security;
alter table open_planner_private.attachments enable row level security;

-- Count registered accounts, including pending email confirmations.
lock table auth.users in share row exclusive mode;
insert into open_planner_private.capacity (
  max_accounts, max_workspace_bytes, max_total_bytes, max_database_bytes, accounts
)
select 50000, 20000000, 300000000, 400000000, count(*)::integer from auth.users
on conflict (singleton) do nothing;

create or replace function open_planner_private.signup_full(limits open_planner_private.capacity)
returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce(limits.accounts >= limits.max_accounts, false)
    or coalesce(limits.workspace_bytes >= limits.max_total_bytes, false)
    or coalesce(pg_catalog.pg_database_size(pg_catalog.current_database()) >= limits.max_database_bytes, false)
$$;

-- The Auth hook returns a readable error before insertion. The trigger enforces
-- the same limit under a row lock, including simultaneous signup requests.
create or replace function public.open_planner_before_signup(event jsonb)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select case when open_planner_private.signup_full(capacity)
    then '{"error":{"http_code":403,"message":"This Open Planner project is full. Use your own Supabase project or continue in this browser."}}'::jsonb
    else '{}'::jsonb end
  from open_planner_private.capacity where singleton
$$;

create or replace function open_planner_private.count_accounts()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  limits open_planner_private.capacity;
begin
  if tg_op = 'DELETE' then
    update open_planner_private.capacity set accounts = accounts - 1 where singleton;
  else
    select * into strict limits from open_planner_private.capacity where singleton for update;
    if open_planner_private.signup_full(limits) then
      raise exception 'This Open Planner project is full.';
    end if;
    update open_planner_private.capacity set accounts = accounts + 1 where singleton;
  end if;
  return null;
end;
$$;

drop trigger if exists open_planner_count_accounts on auth.users;
create trigger open_planner_count_accounts after insert or delete on auth.users
for each row execute function open_planner_private.count_accounts();

create or replace function open_planner_private.release_workspace_bytes()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update open_planner_private.capacity set workspace_bytes = workspace_bytes - old.bytes where singleton;
  return null;
end;
$$;

drop trigger if exists open_planner_release_workspace_bytes on open_planner_private.workspaces;
create trigger open_planner_release_workspace_bytes after delete on open_planner_private.workspaces
for each row execute function open_planner_private.release_workspace_bytes();

create or replace function public.open_planner_workspace_revision()
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select revision from open_planner_private.workspaces where user_id = (select auth.uid())
$$;

create or replace function public.open_planner_read_workspace()
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'revision', workspace.revision,
    'planner_data', workspace.planner_data,
    'file_ids', coalesce((
      select jsonb_agg(file.id) from open_planner_private.attachments as file where file.user_id = workspace.user_id
    ), '[]'::jsonb)
  )
  from open_planner_private.workspaces as workspace where workspace.user_id = (select auth.uid())
$$;

create or replace function public.open_planner_file_manifest(expected_revision uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'salt', workspace.planner_data ->> 'salt',
    'file_ids', coalesce((
      select jsonb_agg(file.id) from open_planner_private.attachments as file where file.user_id = workspace.user_id
    ), '[]'::jsonb)
  )
  from open_planner_private.workspaces as workspace
  where workspace.user_id = (select auth.uid()) and workspace.revision = expected_revision
$$;

create or replace function public.open_planner_read_attachment(file_id uuid)
returns text
language sql stable security definer
set search_path = ''
as $$
  select pg_catalog.encode(contents, 'base64')
  from open_planner_private.attachments where user_id = (select auth.uid()) and id = file_id
$$;

create or replace function public.open_planner_save_workspace(
  expected_revision uuid, next_revision uuid, snapshot jsonb, file_ids uuid[], new_files jsonb
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  current_workspace open_planner_private.workspaces;
  limits open_planner_private.capacity;
  new_bytes bigint;
  delta bigint;
begin
  -- Lock the account before capacity so user deletion can cascade without races.
  perform 1 from auth.users where id = owner_id for key share;
  if not found then
    raise exception using errcode = 'PT401', message = 'Sign in to sync your planner.';
  end if;
  if next_revision is null or next_revision is not distinct from expected_revision
    or jsonb_typeof(snapshot) is distinct from 'object'
    or snapshot -> 'version' is distinct from '1'::jsonb
    or jsonb_typeof(snapshot -> 'salt') is distinct from 'string'
    or length(snapshot ->> 'salt') <> 24
    or jsonb_typeof(snapshot -> 'contents') is distinct from 'string'
    or length(snapshot ->> 'contents') < 40
    or snapshot - array['version', 'salt', 'contents'] <> '{}'::jsonb
    or jsonb_typeof(new_files) is distinct from 'object'
    or file_ids is null or array_position(file_ids, null) is not null then
    raise exception using errcode = 'PT400', message = 'Invalid Open Planner workspace.';
  end if;

  select * into strict limits from open_planner_private.capacity where singleton for update;
  select * into current_workspace from open_planner_private.workspaces where user_id = owner_id;
  if current_workspace.revision = next_revision then
    return next_revision;
  end if;
  if current_workspace.revision is distinct from expected_revision then
    raise exception using errcode = 'PT409', message = 'Your cloud planner changed on another device.';
  end if;
  new_bytes := octet_length(snapshot::text);
  if new_bytes > limits.max_workspace_bytes and new_bytes > coalesce(current_workspace.bytes, 0) then
    raise exception using errcode = 'PT413', message = 'Your cloud planner reached its storage limit.';
  end if;
  if exists (
    select 1 from jsonb_each(new_files) as file
    where not (file.key::uuid = any(file_ids)) or jsonb_typeof(file.value) is distinct from 'string'
  ) then
    raise exception using errcode = 'PT400', message = 'Invalid Open Planner attachments.';
  end if;

  insert into open_planner_private.workspaces (user_id, revision, planner_data, bytes)
  values (owner_id, next_revision, snapshot, 0)
  on conflict (user_id) do nothing;

  delete from open_planner_private.attachments where user_id = owner_id and not (id = any(file_ids));
  insert into open_planner_private.attachments (user_id, id, contents)
  select owner_id, file.key::uuid, pg_catalog.decode(file.value, 'base64')
  from jsonb_each_text(new_files) as file
  on conflict (user_id, id) do nothing;

  select new_bytes + coalesce(sum(octet_length(contents)), 0) into new_bytes
  from open_planner_private.attachments where user_id = owner_id;
  delta := new_bytes - coalesce(current_workspace.bytes, 0);
  if new_bytes > limits.max_workspace_bytes and delta > 0 then
    raise exception using errcode = 'PT413', message = 'Your cloud planner reached its storage limit.';
  end if;
  if delta > 0 and (limits.workspace_bytes + delta > limits.max_total_bytes
    or pg_catalog.pg_database_size(pg_catalog.current_database()) >= limits.max_database_bytes) then
    raise exception using errcode = 'PT507', message = 'This Open Planner project is out of cloud storage.';
  end if;

  update open_planner_private.workspaces
    set revision = next_revision, planner_data = snapshot, bytes = new_bytes where user_id = owner_id;
  update open_planner_private.capacity set workspace_bytes = workspace_bytes + delta where singleton;
  return next_revision;
end;
$$;

revoke execute on function public.open_planner_before_signup(jsonb) from public, anon, authenticated;
grant execute on function public.open_planner_before_signup(jsonb) to supabase_auth_admin;

revoke execute on function public.open_planner_workspace_revision(),
  public.open_planner_read_workspace(), public.open_planner_file_manifest(uuid), public.open_planner_read_attachment(uuid),
  public.open_planner_save_workspace(uuid, uuid, jsonb, uuid[], jsonb) from public, anon, authenticated;
grant execute on function public.open_planner_workspace_revision(),
  public.open_planner_read_workspace(), public.open_planner_file_manifest(uuid), public.open_planner_read_attachment(uuid),
  public.open_planner_save_workspace(uuid, uuid, jsonb, uuid[], jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
