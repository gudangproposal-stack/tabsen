insert into storage.buckets (id, name, public)
values ('attendance-selfies', 'attendance-selfies', false)
on conflict (id) do update set public = false;

drop policy if exists attendance_selfies_insert_company_member on storage.objects;
create policy attendance_selfies_insert_company_member
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'attendance-selfies'
    and (storage.foldername(name))[2] = auth.uid()::text
    and exists (
      select 1
      from public.company_members as member
      where member.company_id::text = (storage.foldername(name))[1]
        and member.user_id = auth.uid()
        and member.is_active = true
    )
  );

drop policy if exists attendance_selfies_select_company_member on storage.objects;
create policy attendance_selfies_select_company_member
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'attendance-selfies'
    and exists (
      select 1
      from public.company_members as member
      where member.company_id::text = (storage.foldername(name))[1]
        and member.is_active = true
        and (
          (member.user_id = auth.uid() and (storage.foldername(name))[2] = auth.uid()::text)
          or member.role in ('owner', 'admin')
        )
    )
  );

drop policy if exists attendance_selfies_delete_own_company_member on storage.objects;
create policy attendance_selfies_delete_own_company_member
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'attendance-selfies'
    and (storage.foldername(name))[2] = auth.uid()::text
    and exists (
      select 1
      from public.company_members as member
      where member.company_id::text = (storage.foldername(name))[1]
        and member.user_id = auth.uid()
        and member.is_active = true
    )
  );