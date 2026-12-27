-- 1. إنشاء الجداول الأساسية
create table if not exists public.codexia_published_items (
  id text primary key,
  track_id text not null,
  sub_track text default '',
  content_type text not null default 'video',
  title text not null,
  description text default '',
  pricing_mode text default 'free',
  price_amount numeric default 0,
  price_currency text default 'USD',
  video_url text default '',
  video_attachment jsonb,
  pdf_attachment jsonb,
  extra_attachment jsonb,
  created_at timestamptz default now()
);

alter table public.codexia_published_items
  add column if not exists sub_track text default '';

create table if not exists public.support_tickets (
  id bigint generated always as identity primary key,
  name text not null,
  email text not null,
  message text not null,
  created_label text,
  created_at timestamptz default now()
);

create table if not exists public.codexia_user_progress (
  owner_key text primary key,
  enrolled_ids jsonb default '[]'::jsonb,
  completed_lesson_ids jsonb default '[]'::jsonb,
  lesson_watch_progress jsonb default '{}'::jsonb,
  hud_stats jsonb default '{}'::jsonb,
  updated_at timestamptz default now()
);

alter table public.codexia_user_progress
  add column if not exists owner_key text;

create unique index if not exists codexia_user_progress_owner_key_idx
  on public.codexia_user_progress (owner_key);

create table if not exists public.codexia_invoices (
  invoice_number text primary key,
  owner_key text not null,
  course_id text not null,
  course_title text not null,
  amount text not null,
  status text not null default 'Pending WhatsApp Payment',
  student_name text default '',
  student_email text default '',
  created_label text,
  updated_at timestamptz default now()
);

alter table public.codexia_invoices
  add column if not exists owner_key text;

alter table public.codexia_invoices
  add column if not exists student_name text default '';

alter table public.codexia_invoices
  add column if not exists student_email text default '';

create table if not exists public.codexia_course_pricing (
  course_id text primary key,
  is_paid boolean not null default false,
  amount numeric not null default 0,
  currency text not null default 'USD',
  updated_at timestamptz default now()
);

create table if not exists public.codexia_hidden_courses (
  id text primary key,
  hidden_ids jsonb not null default '[]'::jsonb,
  updated_at timestamptz default now()
);

-- 2. تفعيل Row Level Security على جميع الجداول
alter table public.codexia_published_items enable row level security;
alter table public.support_tickets enable row level security;
alter table public.codexia_user_progress enable row level security;
alter table public.codexia_invoices enable row level security;
alter table public.codexia_course_pricing enable row level security;
alter table public.codexia_hidden_courses enable row level security;

-- 3. دالة التحقق من أن المستخدم الحالي هو المالك
create or replace function public.is_codexia_owner()
returns boolean
language sql
stable
as $$
  select coalesce(
    auth.role() = 'service_role'
    or (auth.jwt() -> 'app_metadata' ->> 'codexia_role') = 'owner',
    false
  );
$$;

-- 4. قراءة عامة للكورسات والأسعار والكورسات المخفية فقط
drop policy if exists "Public read published items" on public.codexia_published_items;
create policy "Public read published items" on public.codexia_published_items
  for select using (true);

drop policy if exists "Public read course pricing" on public.codexia_course_pricing;
create policy "Public read course pricing" on public.codexia_course_pricing
  for select using (true);

drop policy if exists "Public read hidden courses" on public.codexia_hidden_courses;
create policy "Public read hidden courses" on public.codexia_hidden_courses
  for select using (true);

-- 5. إدارة الكتالوج والأسعار والكورسات المخفية والفواتير عبر المالك أو service_role
drop policy if exists "Service role manages published items" on public.codexia_published_items;
drop policy if exists "Owner manages published items" on public.codexia_published_items;
create policy "Owner manages published items" on public.codexia_published_items
  for all using (public.is_codexia_owner()) with check (public.is_codexia_owner());

drop policy if exists "Service role manages pricing" on public.codexia_course_pricing;
drop policy if exists "Owner manages pricing" on public.codexia_course_pricing;
create policy "Owner manages pricing" on public.codexia_course_pricing
  for all using (public.is_codexia_owner()) with check (public.is_codexia_owner());

drop policy if exists "Owner manages hidden courses" on public.codexia_hidden_courses;
create policy "Owner manages hidden courses" on public.codexia_hidden_courses
  for all using (public.is_codexia_owner()) with check (public.is_codexia_owner());

drop policy if exists "Service role manages invoices" on public.codexia_invoices;
drop policy if exists "Owner manages all invoices" on public.codexia_invoices;
create policy "Owner manages all invoices" on public.codexia_invoices
  for all using (public.is_codexia_owner()) with check (public.is_codexia_owner());

-- السماح للمستخدم الموثق بقراءة وإنشاء فواتيره الخاصة فقط
drop policy if exists "Authenticated read own invoices" on public.codexia_invoices;
create policy "Authenticated read own invoices" on public.codexia_invoices
  for select using (
    auth.role() = 'authenticated'
    and owner_key is not null
    and lower(trim(owner_key)) = lower(trim(auth.jwt() ->> 'email'))
  );

drop policy if exists "Authenticated insert own invoices" on public.codexia_invoices;
create policy "Authenticated insert own invoices" on public.codexia_invoices
  for insert with check (
    auth.role() = 'authenticated'
    and owner_key is not null
    and lower(trim(owner_key)) = lower(trim(auth.jwt() ->> 'email'))
  );

-- 6. تذاكر الدعم: السماح بالإضافة العامة وقراءة/إدارة للمالك أو service_role
drop policy if exists "Public insert support tickets" on public.support_tickets;
create policy "Public insert support tickets" on public.support_tickets
  for insert with check (
    char_length(trim(name)) > 0
    and char_length(trim(email)) > 2
    and char_length(trim(message)) > 0
  );

drop policy if exists "Service role reads support tickets" on public.support_tickets;
drop policy if exists "Owner manages support tickets" on public.support_tickets;
create policy "Owner manages support tickets" on public.support_tickets
  for all using (public.is_codexia_owner()) with check (public.is_codexia_owner());

-- 7. تقدم المستخدم: مقيد بالمستخدم المسجل دخولاً أو المالك أو service_role
drop policy if exists "Scoped read progress" on public.codexia_user_progress;
create policy "Scoped read progress" on public.codexia_user_progress
  for select using (
    owner_key is not null
    and length(trim(owner_key)) > 0
    and (
      lower(trim(auth.jwt() ->> 'email')) = lower(trim(owner_key))
      or public.is_codexia_owner()
    )
  );

drop policy if exists "Scoped upsert progress" on public.codexia_user_progress;
create policy "Scoped upsert progress" on public.codexia_user_progress
  for all using (
    owner_key is not null
    and length(trim(owner_key)) > 0
    and (
      lower(trim(auth.jwt() ->> 'email')) = lower(trim(owner_key))
      or public.is_codexia_owner()
    )
  )
  with check (
    owner_key is not null
    and length(trim(owner_key)) > 0
    and (
      lower(trim(auth.jwt() ->> 'email')) = lower(trim(owner_key))
      or public.is_codexia_owner()
    )
  );

-- 8. دالة التحقق من المالك بكلمة السر
create or replace function public.verify_codexia_owner(p_passcode text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  return p_passcode is not null
    and length(trim(p_passcode)) >= 12
    and p_passcode = current_setting('app.codexia_owner_pass', true);
end;
$$;