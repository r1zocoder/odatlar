-- ============================================================
--  Odatlar — Supabase (PostgreSQL) sxemasi
--  Supabase Dashboard → SQL Editor → New query → shu faylni
--  to‘liq nusxalab qo‘ying va "Run" tugmasini bosing.
--  Skriptni qayta ishga tushirish ham xavfsiz (idempotent).
-- ============================================================

-- 1) Har bir foydalanuvchi uchun bitta yozuv (JSON hujjat)
create table if not exists public.user_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default timezone('utc', now())
);

-- 2) updated_at har o‘zgarishda server vaqti bilan yangilanadi
create or replace function public.touch_user_data_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists trg_user_data_updated_at on public.user_data;
create trigger trg_user_data_updated_at
before insert or update on public.user_data
for each row execute function public.touch_user_data_updated_at();

-- 3) Row Level Security: har kim faqat o‘z yozuvini ko‘radi va o‘zgartiradi
alter table public.user_data enable row level security;

drop policy if exists "user_data_select_own" on public.user_data;
create policy "user_data_select_own"
on public.user_data for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "user_data_insert_own" on public.user_data;
create policy "user_data_insert_own"
on public.user_data for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "user_data_update_own" on public.user_data;
create policy "user_data_update_own"
on public.user_data for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "user_data_delete_own" on public.user_data;
create policy "user_data_delete_own"
on public.user_data for delete
to authenticated
using (auth.uid() = user_id);

-- 4) Huquqlar: anonim foydalanuvchilarga jadval yopiq
revoke all on public.user_data from anon;
grant select, insert, update, delete on public.user_data to authenticated;

-- Tekshirish (ixtiyoriy): jadval va siyosatlar mavjudligini ko‘rish
-- select * from pg_policies where tablename = 'user_data';
