-- Tap a Day: Milestone M2 - Helper Functions (T2.2)
-- Functions: is_memory_owner, can_access_memory
-- Both functions use SECURITY DEFINER and fixed search_path = public for security.

-- 1. Function: is_memory_owner (with explicit user_id)
create or replace function public.is_memory_owner(
  p_memory_id uuid,
  p_user_id uuid
)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.memories
    where id = p_memory_id
      and owner_id = p_user_id
  );
$$;

-- Overload: is_memory_owner (defaults to auth.uid())
create or replace function public.is_memory_owner(
  p_memory_id uuid
)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select public.is_memory_owner(p_memory_id, auth.uid());
$$;

-- 2. Function: can_access_memory (with explicit user_id and min_role - no defaults to prevent ambiguity)
create or replace function public.can_access_memory(
  p_memory_id uuid,
  p_user_id uuid,
  p_min_role public.member_role
)
returns boolean
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_is_owner boolean;
  v_has_access boolean;
begin
  if p_memory_id is null or p_user_id is null then
    return false;
  end if;

  -- 1. Check if user is the memory owner
  select exists (
    select 1
    from public.memories
    where id = p_memory_id
      and owner_id = p_user_id
  ) into v_is_owner;

  if v_is_owner then
    return true;
  end if;

  -- 2. Check if user is an accepted member with required role level
  if p_min_role = 'viewer' then
    select exists (
      select 1
      from public.memory_members
      where memory_id = p_memory_id
        and user_id = p_user_id
        and status = 'accepted'
        and role in ('owner', 'contributor', 'viewer')
    ) into v_has_access;
  elsif p_min_role = 'contributor' then
    select exists (
      select 1
      from public.memory_members
      where memory_id = p_memory_id
        and user_id = p_user_id
        and status = 'accepted'
        and role in ('owner', 'contributor')
    ) into v_has_access;
  elsif p_min_role = 'owner' then
    select exists (
      select 1
      from public.memory_members
      where memory_id = p_memory_id
        and user_id = p_user_id
        and status = 'accepted'
        and role = 'owner'
    ) into v_has_access;
  else
    return false;
  end if;

  return coalesce(v_has_access, false);
end;
$$;

-- Overload: can_access_memory (for current auth.uid())
create or replace function public.can_access_memory(
  p_memory_id uuid,
  p_min_role public.member_role default 'viewer'::public.member_role
)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select public.can_access_memory(p_memory_id, auth.uid(), p_min_role);
$$;
