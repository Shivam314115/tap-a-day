-- Tap a Day: Milestone M2 - Row Level Security Policies (T2.3)
-- Tables: profiles, memories, memory_items, memory_members, notification_prefs, subscriptions

-- 1. Policies for profiles
create policy "profiles_select_own"
  on public.profiles for select
  using (id = auth.uid());

create policy "profiles_insert_own"
  on public.profiles for insert
  with check (id = auth.uid());

create policy "profiles_update_own"
  on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid());

create policy "profiles_delete_own"
  on public.profiles for delete
  using (id = auth.uid());

-- 2. Policies for memories
create policy "memories_select"
  on public.memories for select
  using (public.can_access_memory(id, 'viewer'::public.member_role));

create policy "memories_insert"
  on public.memories for insert
  with check (owner_id = auth.uid());

create policy "memories_update"
  on public.memories for update
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "memories_delete"
  on public.memories for delete
  using (owner_id = auth.uid());

-- 3. Policies for memory_items
create policy "memory_items_select"
  on public.memory_items for select
  using (public.can_access_memory(memory_id, 'viewer'::public.member_role));

create policy "memory_items_insert"
  on public.memory_items for insert
  with check (
    author_id = auth.uid() and
    public.can_access_memory(memory_id, 'contributor'::public.member_role)
  );

create policy "memory_items_update"
  on public.memory_items for update
  using (
    author_id = auth.uid() and
    public.can_access_memory(memory_id, 'contributor'::public.member_role)
  )
  with check (
    author_id = auth.uid() and
    public.can_access_memory(memory_id, 'contributor'::public.member_role)
  );

create policy "memory_items_delete"
  on public.memory_items for delete
  using (author_id = auth.uid());

-- 4. Policies for memory_members
-- Owner of memory and the member themself can view membership
create policy "memory_members_select"
  on public.memory_members for select
  using (
    public.is_memory_owner(memory_id) or
    user_id = auth.uid()
  );

-- Only owner can invite members
create policy "memory_members_insert_owner"
  on public.memory_members for insert
  with check (public.is_memory_owner(memory_id));

-- Owner can update member roles or remove members
create policy "memory_members_update_owner"
  on public.memory_members for update
  using (public.is_memory_owner(memory_id))
  with check (public.is_memory_owner(memory_id));

-- Member can respond to invitation (accept, decline, leave)
create policy "memory_members_update_invitee"
  on public.memory_members for update
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid() and
    status in ('accepted', 'declined', 'left')
  );

-- Owner can delete member records
create policy "memory_members_delete_owner"
  on public.memory_members for delete
  using (public.is_memory_owner(memory_id));

-- 5. Policies for notification_prefs
create policy "notification_prefs_select_own"
  on public.notification_prefs for select
  using (user_id = auth.uid());

create policy "notification_prefs_insert_own"
  on public.notification_prefs for insert
  with check (user_id = auth.uid());

create policy "notification_prefs_update_own"
  on public.notification_prefs for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "notification_prefs_delete_own"
  on public.notification_prefs for delete
  using (user_id = auth.uid());

-- 6. Policies for subscriptions (Read-only for clients; writes server-side only)
create policy "subscriptions_select_own"
  on public.subscriptions for select
  using (user_id = auth.uid());
