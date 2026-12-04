-- =====================================================================
-- جدول حفظ بيانات وسجلات منظومة عمارة أولاد الملك في Supabase
-- انسخ هذا الكود والصقه في SQL Editor داخل لوحة تحكم Supabase ثم اضغط Run
-- =====================================================================

create table if not exists public.building_records (
  id text primary key,
  record_type text not null default 'general_ledger',
  title text,
  amount numeric default 0,
  entry_date date,
  notes text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- فهارس لتحسين سرعة البحث والترتيب
create index if not exists idx_building_records_type on public.building_records (record_type);
create index if not exists idx_building_records_date on public.building_records (entry_date desc);

-- تفعيل أمان الصفوف (Row Level Security) مع صلاحية القراءة والكتابة للتطبيق
alter table public.building_records enable row level security;

drop policy if exists "Allow anon full access on building_records" on public.building_records;
create policy "Allow anon full access on building_records"
  on public.building_records
  for all
  to anon, authenticated
  using (true)
  with check (true);
