-- SafeDropship · Customer Ratings & Reviews
--
-- Run this once in the Supabase Dashboard → SQL Editor → New query → Run.
-- It creates the reviews table, row-level security and the moderation rules:
--   · anyone can read APPROVED reviews
--   · a signed-in customer can submit and edit only their own review, always as "pending"
--   · the site owner (app_metadata.role = 'admin') can read everything and approve / hide / delete
--
-- After the policies are in place, grant your own account the moderator role (replace the email):
--
--   update auth.users
--      set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
--    where email = 'owner@your-domain.com';
--
-- Then sign out and back in so the new JWT carries the role.

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  author_name text not null default 'SafeDropship customer',
  rating smallint not null check (rating between 1 and 5),
  comment text not null check (char_length(comment) between 10 and 2000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'hidden')),
  created_at timestamptz not null default now(),
  moderated_at timestamptz,
  moderated_by uuid references auth.users (id),
  constraint reviews_one_per_customer unique (user_id)
);

create index if not exists reviews_status_created_idx on public.reviews (status, created_at desc);

alter table public.reviews enable row level security;

grant select on public.reviews to anon, authenticated;
grant insert, update, delete on public.reviews to authenticated;

-- Public: only approved reviews are readable by anyone.
drop policy if exists "Approved reviews are public" on public.reviews;
create policy "Approved reviews are public"
  on public.reviews for select
  using (status = 'approved');

-- Customers can always see their own review, whatever its moderation status.
drop policy if exists "Customers read own review" on public.reviews;
create policy "Customers read own review"
  on public.reviews for select to authenticated
  using (auth.uid() = user_id);

-- Customers submit their own review and it always starts as pending.
drop policy if exists "Customers submit own review" on public.reviews;
create policy "Customers submit own review"
  on public.reviews for insert to authenticated
  with check (auth.uid() = user_id and status = 'pending');

-- Editing a review sends it back to moderation.
drop policy if exists "Customers update own review" on public.reviews;
create policy "Customers update own review"
  on public.reviews for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and status = 'pending');

-- Owner moderation (app_metadata.role = 'admin').
drop policy if exists "Admins read all reviews" on public.reviews;
create policy "Admins read all reviews"
  on public.reviews for select to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admins moderate reviews" on public.reviews;
create policy "Admins moderate reviews"
  on public.reviews for update to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admins delete reviews" on public.reviews;
create policy "Admins delete reviews"
  on public.reviews for delete to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
