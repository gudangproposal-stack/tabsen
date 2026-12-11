alter table public.company_invites
  add column if not exists invited_name text not null default '',
  add column if not exists invited_email text,
  add column if not exists invited_phone text,
  add column if not exists status text not null default 'pending',
  add column if not exists accepted_by uuid references auth.users(id) on delete set null,
  add column if not exists accepted_at timestamptz;

alter table public.company_invites
  drop constraint if exists company_invites_status_check;

alter table public.company_invites
  add constraint company_invites_status_check
  check (status in ('pending', 'accepted', 'revoked'));

update public.company_invites
set status = 'revoked', is_active = false
where status = 'pending' and invited_name = '';

drop function if exists public.claim_company_invite(text);

create function public.claim_company_invite(p_token text)
returns table (
  id uuid,
  company_id uuid,
  default_location_id uuid,
  invited_name text,
  invited_email text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  update public.company_invites as invite
  set used_count = invite.used_count + 1
  where invite.token = p_token
    and invite.status = 'pending'
    and invite.is_active = true
    and invite.expires_at > now()
    and (invite.max_uses is null or invite.used_count < invite.max_uses)
  returning
    invite.id,
    invite.company_id,
    invite.default_location_id,
    invite.invited_name,
    invite.invited_email;
end;
$$;

create or replace function public.accept_company_invite(
  p_invite_id uuid,
  p_user_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_count integer;
begin
  update public.company_invites
  set status = 'accepted',
      accepted_by = p_user_id,
      accepted_at = now()
  where id = p_invite_id
    and status = 'pending'
    and used_count > 0;

  get diagnostics updated_count = row_count;
  return updated_count = 1;
end;
$$;

revoke all on function public.claim_company_invite(text) from public, anon, authenticated;
revoke all on function public.accept_company_invite(uuid, uuid) from public, anon, authenticated;
grant execute on function public.claim_company_invite(text) to service_role;
grant execute on function public.accept_company_invite(uuid, uuid) to service_role;