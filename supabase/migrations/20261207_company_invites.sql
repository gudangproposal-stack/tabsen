create table if not exists public.company_invites (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  token text not null unique,
  default_location_id uuid references public.locations(id) on delete set null,
  max_uses integer,
  used_count integer not null default 0,
  expires_at timestamptz not null,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz default now(),
  constraint company_invites_max_uses_positive check (max_uses is null or max_uses > 0),
  constraint company_invites_used_count_nonnegative check (used_count >= 0)
);

create index if not exists company_invites_company_active_idx
  on public.company_invites (company_id, is_active, expires_at);

alter table public.company_invites enable row level security;

revoke all on public.company_invites from anon, authenticated;
grant select, insert on public.company_invites to authenticated;
grant update (is_active) on public.company_invites to authenticated;

drop policy if exists company_invites_select_company_admin on public.company_invites;
create policy company_invites_select_company_admin
  on public.company_invites
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.company_members as member
      where member.company_id = company_invites.company_id
        and member.user_id = auth.uid()
        and member.is_active = true
        and member.role in ('owner', 'admin')
    )
  );

drop policy if exists company_invites_insert_company_admin on public.company_invites;
create policy company_invites_insert_company_admin
  on public.company_invites
  for insert
  to authenticated
  with check (
    created_by = auth.uid()
    and (default_location_id is null or exists (
      select 1
      from public.locations as location
      where location.id = company_invites.default_location_id
        and location.company_id = company_invites.company_id
    ))
    and exists (
      select 1
      from public.company_members as member
      where member.company_id = company_invites.company_id
        and member.user_id = auth.uid()
        and member.is_active = true
        and member.role in ('owner', 'admin')
    )
  );

drop policy if exists company_invites_update_company_admin on public.company_invites;
create policy company_invites_update_company_admin
  on public.company_invites
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.company_members as member
      where member.company_id = company_invites.company_id
        and member.user_id = auth.uid()
        and member.is_active = true
        and member.role in ('owner', 'admin')
    )
  )
  with check (
    exists (
      select 1
      from public.company_members as member
      where member.company_id = company_invites.company_id
        and member.user_id = auth.uid()
        and member.is_active = true
        and member.role in ('owner', 'admin')
    )
  );

create or replace function public.claim_company_invite(p_token text)
returns table (id uuid, company_id uuid, default_location_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  update public.company_invites as invite
  set used_count = invite.used_count + 1
  where invite.token = p_token
    and invite.is_active = true
    and invite.expires_at > now()
    and (invite.max_uses is null or invite.used_count < invite.max_uses)
  returning invite.id, invite.company_id, invite.default_location_id;
end;
$$;

create or replace function public.release_company_invite(p_invite_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.company_invites
  set used_count = greatest(used_count - 1, 0)
  where id = p_invite_id;
$$;

revoke all on function public.claim_company_invite(text) from public, anon, authenticated;
revoke all on function public.release_company_invite(uuid) from public, anon, authenticated;
grant execute on function public.claim_company_invite(text) to service_role;
grant execute on function public.release_company_invite(uuid) to service_role;