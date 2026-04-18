-- Flex / buffer tracker — run in Supabase SQL Editor (MVP, combined model)
-- Profiles (auth) + consultants + balances + claims. Money stored as integer cents.

-- Profiles mirror auth.users; role drives UI and RLS.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'consultant' check (role in ('consultant', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.consultants (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  display_name text,
  unique (profile_id)
);

create index if not exists consultants_profile_id_idx on public.consultants (profile_id);

create table if not exists public.balances (
  id uuid primary key default gen_random_uuid(),
  consultant_id uuid not null references public.consultants (id) on delete cascade,
  current_balance_cents integer not null default 0,
  updated_at timestamptz not null default now(),
  unique (consultant_id)
);

create index if not exists balances_consultant_id_idx on public.balances (consultant_id);

create table if not exists public.claims (
  id uuid primary key default gen_random_uuid(),
  consultant_id uuid not null references public.consultants (id) on delete cascade,
  amount_cents integer not null check (amount_cents > 0),
  category text not null,
  note text,
  file_path text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists claims_consultant_id_idx on public.claims (consultant_id);
create index if not exists claims_status_idx on public.claims (status);

-- No PL/pgSQL variables after profile insert (avoids fragile clients splitting on `;` and leaking `v_*` lines).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  v_role := lower(trim(coalesce(new.raw_user_meta_data->>'role', 'consultant')));
  if v_role not in ('consultant', 'admin') then
    v_role := 'consultant';
  end if;

  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    v_role
  );

  if v_role = 'consultant' then
    insert into public.consultants (profile_id, display_name)
    values (
      new.id,
      coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''), new.raw_user_meta_data->>'full_name', '')
    );

    insert into public.balances (consultant_id, current_balance_cents)
    select c.id, 0
    from public.consultants c
    where c.profile_id = new.id
    limit 1;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.approve_claim_and_deduct(p_claim_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  ) then
    raise exception 'Forbidden';
  end if;

  if not exists (select 1 from public.claims where id = p_claim_id) then
    raise exception 'Claim not found';
  end if;

  update public.balances b
  set current_balance_cents = b.current_balance_cents - c.amount_cents,
      updated_at = now()
  from public.claims c
  where c.id = p_claim_id
    and c.status = 'pending'
    and b.consultant_id = c.consultant_id;

  update public.claims
  set status = 'approved',
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_claim_id
    and status = 'pending';
end;
$$;

grant execute on function public.approve_claim_and_deduct(uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.consultants enable row level security;
alter table public.balances enable row level security;
alter table public.claims enable row level security;

create policy "profiles_select_own_or_admin"
  on public.profiles for select
  using (
    auth.uid() = id
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );

create policy "profiles_update_admin_only"
  on public.profiles for update
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );

create policy "consultants_select_own_or_admin"
  on public.consultants for select
  using (
    profile_id = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );

create policy "balances_select_own_or_admin"
  on public.balances for select
  using (
    exists (
      select 1 from public.consultants c
      where c.id = balances.consultant_id
        and c.profile_id = auth.uid()
    )
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );

create policy "claims_select_own_or_admin"
  on public.claims for select
  using (
    exists (
      select 1 from public.consultants c
      where c.id = claims.consultant_id
        and c.profile_id = auth.uid()
    )
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );

create policy "claims_insert_own"
  on public.claims for insert
  with check (
    exists (
      select 1 from public.consultants c
      where c.id = claims.consultant_id
        and c.profile_id = auth.uid()
    )
  );

create policy "claims_update_admin"
  on public.claims for update
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );

-- Storage: private bucket `invoices`, paths `{auth.uid()}/...`
insert into storage.buckets (id, name, public)
values ('invoices', 'invoices', false)
on conflict (id) do nothing;

drop policy if exists "invoices_select_own_or_admin" on storage.objects;
create policy "invoices_select_own_or_admin"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'invoices'
    and (
      split_part(name, '/', 1) = auth.uid()::text
      or exists (
        select 1 from public.profiles p
        where p.id = auth.uid() and p.role = 'admin'
      )
    )
  );

drop policy if exists "invoices_insert_own_folder" on storage.objects;
create policy "invoices_insert_own_folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'invoices'
    and split_part(name, '/', 1) = auth.uid()::text
  );

drop policy if exists "invoices_delete_own" on storage.objects;
create policy "invoices_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'invoices'
    and split_part(name, '/', 1) = auth.uid()::text
  );
