create table if not exists public.course_prices (
  course_id text primary key,
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null default 'USD',
  active boolean not null default true
);
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text unique not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id text not null,
  amount_cents integer not null,
  currency text not null,
  provider text not null default 'stripe',
  provider_session_id text unique,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create table if not exists public.user_course_unlocks (
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id text not null,
  source text not null default 'stripe',
  invoice_number text,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, course_id)
);
alter table public.invoices enable row level security;
alter table public.user_course_unlocks enable row level security;
create policy "users_read_own_invoices" on public.invoices for select using (auth.uid() = user_id);
create policy "users_read_own_unlocks" on public.user_course_unlocks for select using (auth.uid() = user_id);
