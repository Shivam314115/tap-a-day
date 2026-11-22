-- Tap a Day: Milestone M2 - Storage Bucket and Policies (T2.4)
-- Private bucket: 'media'
-- Path convention: {owner_id}/{memory_id}/{item_id}.{ext}

-- 1. Create private 'media' bucket
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media',
  'media',
  false,
  52428800, -- 50 MB limit per file (well above 1 GB total quota)
  array['image/jpeg', 'image/png', 'image/webp', 'audio/m4a', 'audio/mp4', 'audio/aac', 'audio/x-m4a', 'audio/mpeg', 'video/mp4', 'video/quicktime']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 52428800;

-- 2. Storage Policies on storage.objects

-- Read policy: Anyone who has viewer access to the memory referenced in path {owner_id}/{memory_id}/...
create policy "media_read_policy"
  on storage.objects for select
  using (
    bucket_id = 'media' and
    public.can_access_memory(
      ((storage.foldername(name))[2])::uuid,
      'viewer'::public.member_role
    )
  );

-- Upload policy: Owner or accepted contributor of the memory
create policy "media_insert_policy"
  on storage.objects for insert
  with check (
    bucket_id = 'media' and
    auth.uid() is not null and
    public.can_access_memory(
      ((storage.foldername(name))[2])::uuid,
      'contributor'::public.member_role
    )
  );

-- Update policy: Author of the file or memory owner
create policy "media_update_policy"
  on storage.objects for update
  using (
    bucket_id = 'media' and
    auth.uid() is not null and
    (
      owner = auth.uid() or
      public.is_memory_owner(((storage.foldername(name))[2])::uuid)
    )
  );

-- Delete policy: Author of the file or memory owner
create policy "media_delete_policy"
  on storage.objects for delete
  using (
    bucket_id = 'media' and
    auth.uid() is not null and
    (
      owner = auth.uid() or
      public.is_memory_owner(((storage.foldername(name))[2])::uuid)
    )
  );
