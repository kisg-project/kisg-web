create table public.performance_settings (
  id boolean primary key default true check (id),
  goal_weight integer not null default 60 check (goal_weight between 0 and 100),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);
insert into public.performance_settings (id) values (true);

create table public.competency_templates (
  id uuid primary key default gen_random_uuid(),
  position_id uuid unique references public.positions (id) on delete cascade,
  items jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);
create unique index competency_templates_default on public.competency_templates ((position_id is null))
  where position_id is null;

insert into public.competency_templates (position_id, items) values (null, jsonb_build_array(
  jsonb_build_object('name', 'Disiplin', 'description', 'Hadir tepat waktu, mengikuti jadwal dan aturan kerja.'),
  jsonb_build_object('name', 'Tanggung jawab', 'description', 'Menyelesaikan tugas sesuai tenggat dan mutu yang disepakati.'),
  jsonb_build_object('name', 'Kerja sama', 'description', 'Membantu rekan dan menjaga hubungan kerja yang baik.'),
  jsonb_build_object('name', 'Komunikasi', 'description', 'Menyampaikan informasi dengan jelas, cepat, dan sopan.'),
  jsonb_build_object('name', 'Inisiatif', 'description', 'Mencari solusi dan mengusulkan perbaikan tanpa menunggu diminta.'),
  jsonb_build_object('name', 'Kualitas kerja', 'description', 'Hasil kerja rapi, akurat, dan jarang perlu diulang.')
));

create table public.performance_cycles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 5 and 80),
  period_start date not null,
  period_end date not null,
  self_due date not null,
  manager_due date not null,
  goal_weight integer not null check (goal_weight between 0 and 100),
  status public.performance_cycle_status not null default 'berjalan',
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  constraint performance_cycles_period check (period_end > period_start),
  constraint performance_cycles_due check (self_due <= manager_due),
  constraint performance_cycles_closed check ((status = 'ditutup') = (closed_at is not null))
);
create unique index performance_cycles_one_open on public.performance_cycles ((status))
  where status = 'berjalan';

create table public.performance_reviews (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references public.performance_cycles (id) on delete cascade,
  user_id uuid not null references public.profiles (id),
  appraiser_id uuid references public.profiles (id),
  position_title text,
  status public.performance_review_status not null default 'sasaran',
  goals_set_at timestamptz,
  self_submitted_at timestamptz,
  manager_submitted_at timestamptz,
  finalized_at timestamptz,
  finalized_by uuid references public.profiles (id),
  acknowledged_at timestamptz,
  self_comment text check (self_comment is null or char_length(self_comment) <= 1000),
  manager_comment text check (manager_comment is null or char_length(manager_comment) <= 1000),
  hr_note text check (hr_note is null or char_length(hr_note) <= 1000),
  employee_comment text check (employee_comment is null or char_length(employee_comment) <= 1000),
  goal_score numeric(3, 2) check (goal_score is null or goal_score between 1 and 5),
  competency_score numeric(3, 2) check (competency_score is null or competency_score between 1 and 5),
  final_score numeric(3, 2) check (final_score is null or final_score between 1 and 5),
  grade text check (grade is null or grade in ('A', 'B', 'C', 'D', 'E')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cycle_id, user_id),
  constraint performance_reviews_appraiser_not_self check (appraiser_id is distinct from user_id),
  constraint performance_reviews_final check ((status = 'selesai') = (finalized_at is not null)),
  constraint performance_reviews_scored check (
    status in ('sasaran', 'penilaian_diri', 'penilaian_atasan') or (final_score is not null and grade is not null)
  )
);
create index performance_reviews_user_idx on public.performance_reviews (user_id, created_at desc);
create index performance_reviews_appraiser_idx on public.performance_reviews (appraiser_id, status);

create table public.performance_items (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.performance_reviews (id) on delete cascade,
  kind public.performance_item_kind not null,
  title text not null check (char_length(title) between 3 and 120),
  description text check (description is null or char_length(description) <= 300),
  weight integer check (weight is null or weight between 1 and 100),
  sort smallint not null default 0,
  self_score smallint check (self_score is null or self_score between 1 and 5),
  manager_score smallint check (manager_score is null or manager_score between 1 and 5),
  self_note text check (self_note is null or char_length(self_note) <= 500),
  manager_note text check (manager_note is null or char_length(manager_note) <= 500),
  constraint performance_items_weight check ((kind = 'sasaran') = (weight is not null))
);
create index performance_items_review_idx on public.performance_items (review_id, kind, sort);

create trigger set_updated_at before update on public.performance_cycles
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.performance_reviews
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.performance_reviews
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.performance_cycles
  for each row execute function private.audit_row();

alter table public.performance_settings enable row level security;
alter table public.competency_templates enable row level security;
alter table public.performance_cycles enable row level security;
alter table public.performance_reviews enable row level security;
alter table public.performance_items enable row level security;
revoke all on public.performance_settings, public.competency_templates, public.performance_cycles,
  public.performance_reviews, public.performance_items from anon, authenticated;
grant select on public.performance_settings, public.competency_templates, public.performance_cycles,
  public.performance_reviews, public.performance_items to authenticated;
grant all on public.performance_settings, public.competency_templates, public.performance_cycles,
  public.performance_reviews, public.performance_items to service_role;

create policy "bobot penilaian: dibaca karyawan" on public.performance_settings
  for select to authenticated using (private.is_staff());
create policy "template kompetensi: dibaca hr" on public.competency_templates
  for select to authenticated using (private.is_hr());
create policy "periode penilaian: dibaca karyawan" on public.performance_cycles
  for select to authenticated using (private.is_staff());
create policy "penilaian: hr, karyawan, dan penilai" on public.performance_reviews
  for select to authenticated
  using (
    private.is_hr()
    or user_id = (select auth.uid())
    or appraiser_id = (select auth.uid())
  );
create policy "butir penilaian: hr" on public.performance_items
  for select to authenticated using (private.is_hr());

create or replace function private.performance_grade(p_score numeric)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_score is null then null
    when p_score >= 4.5 then 'A'
    when p_score >= 3.5 then 'B'
    when p_score >= 2.5 then 'C'
    when p_score >= 1.5 then 'D'
    else 'E'
  end
$$;

create or replace function private.acts_as_appraiser(p_review public.performance_reviews)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_review.user_id <> (select auth.uid())
    and (
      p_review.appraiser_id = (select auth.uid())
      or (p_review.appraiser_id is null and private.is_hr())
    )
$$;

create or replace function private.valid_competencies(p_items jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_items) = 'array'
    and jsonb_array_length(p_items) between 1 and 15
    and not exists (
      select 1 from jsonb_array_elements(p_items) e
      where jsonb_typeof(e) <> 'object'
        or char_length(coalesce(e ->> 'name', '')) not between 3 and 120
        or char_length(coalesce(e ->> 'description', '')) > 300
    )
$$;

alter table public.competency_templates add constraint competency_templates_items check (private.valid_competencies(items));

create or replace function public.save_performance_settings(p_goal_weight integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_role('owner') then
    raise exception 'Hanya owner yang bisa mengubah bobot penilaian.' using errcode = '42501';
  end if;
  if p_goal_weight is null or p_goal_weight not between 0 and 100 then
    raise exception 'Bobot sasaran antara 0 dan 100 persen.' using errcode = '22023';
  end if;
  update public.performance_settings
  set goal_weight = p_goal_weight, updated_at = now(), updated_by = (select auth.uid())
  where id;
end;
$$;

create or replace function public.save_competency_template(p_items jsonb, p_position uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not private.has_role('owner', 'admin', 'hr_manager') then
    raise exception 'Hanya owner dan manajer HR yang bisa mengubah template kompetensi.' using errcode = '42501';
  end if;
  if not private.valid_competencies(p_items) then
    raise exception 'Isi 1 sampai 15 kompetensi, nama 3 sampai 120 karakter.' using errcode = '22023';
  end if;
  if p_position is not null and not exists (select 1 from public.positions where id = p_position) then
    raise exception 'Jabatan tidak ditemukan.' using errcode = '22023';
  end if;
  if p_position is null then
    update public.competency_templates set items = p_items, updated_at = now(), updated_by = (select auth.uid())
    where position_id is null
    returning id into v_id;
  else
    insert into public.competency_templates (position_id, items, updated_by)
    values (p_position, p_items, (select auth.uid()))
    on conflict (position_id) do update
      set items = excluded.items, updated_at = now(), updated_by = excluded.updated_by
    returning id into v_id;
  end if;
  return v_id;
end;
$$;

create or replace function public.delete_competency_template(p_position uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_role('owner', 'admin', 'hr_manager') then
    raise exception 'Hanya owner dan manajer HR yang bisa mengubah template kompetensi.' using errcode = '42501';
  end if;
  if p_position is null then
    raise exception 'Template bawaan tidak bisa dihapus.' using errcode = '22023';
  end if;
  delete from public.competency_templates where position_id = p_position;
end;
$$;

create or replace function public.open_performance_cycle(
  p_name text,
  p_period_start date,
  p_period_end date,
  p_self_due date,
  p_manager_due date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cycle uuid;
  v_weight integer;
begin
  if not private.is_hr() then
    raise exception 'Hanya HR yang bisa membuka periode penilaian.' using errcode = '42501';
  end if;
  if char_length(coalesce(trim(p_name), '')) not between 5 and 80 then
    raise exception 'Nama periode 5 sampai 80 karakter.' using errcode = '22023';
  end if;
  if p_period_end is null or p_period_start is null or p_period_end <= p_period_start then
    raise exception 'Akhir periode harus setelah awal periode.' using errcode = '22023';
  end if;
  if p_self_due is null or p_manager_due is null or p_self_due > p_manager_due then
    raise exception 'Tenggat penilaian atasan tidak boleh sebelum tenggat penilaian diri.' using errcode = '22023';
  end if;
  if p_self_due < private.today_wib() then
    raise exception 'Tenggat penilaian diri paling cepat hari ini.' using errcode = '22023';
  end if;
  if exists (select 1 from public.performance_cycles where status = 'berjalan') then
    raise exception 'Masih ada periode penilaian yang berjalan. Tutup dulu periode itu.' using errcode = '23505';
  end if;
  select goal_weight into v_weight from public.performance_settings where id;

  insert into public.performance_cycles (name, period_start, period_end, self_due, manager_due, goal_weight, created_by)
  values (trim(p_name), p_period_start, p_period_end, p_self_due, p_manager_due, v_weight, (select auth.uid()))
  returning id into v_cycle;

  insert into public.performance_reviews (cycle_id, user_id, appraiser_id, position_title)
  select v_cycle, e.user_id,
    case when m.id is not null and m.is_active and m.deleted_at is null then m.id end,
    pos.title
  from public.employee_profiles e
  join public.profiles p on p.id = e.user_id and p.is_active and p.deleted_at is null
  left join public.profiles m on m.id = e.manager_id
  left join public.positions pos on pos.id = private.primary_position(e.user_id)
  where not exists (
    select 1 from public.user_roles r where r.user_id = e.user_id and r.role in ('owner', 'cms', 'agen')
  );

  insert into public.performance_items (review_id, kind, title, description, sort)
  select r.id, 'kompetensi', c.value ->> 'name', nullif(c.value ->> 'description', ''), c.ordinality::smallint
  from public.performance_reviews r
  cross join lateral (
    select t.items from public.competency_templates t
    where t.position_id = private.primary_position(r.user_id)
       or t.position_id is null
    order by t.position_id is null
    limit 1
  ) t
  cross join lateral jsonb_array_elements(t.items) with ordinality c
  where r.cycle_id = v_cycle;

  return v_cycle;
end;
$$;

create or replace function public.close_performance_cycle(p_cycle uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_open integer;
begin
  if not private.is_hr() then
    raise exception 'Hanya HR yang bisa menutup periode penilaian.' using errcode = '42501';
  end if;
  perform 1 from public.performance_cycles where id = p_cycle and status = 'berjalan' for update;
  if not found then
    raise exception 'Periode tidak ditemukan atau sudah ditutup.' using errcode = '22023';
  end if;
  select count(*) into v_open from public.performance_reviews where cycle_id = p_cycle and status <> 'selesai';
  if v_open > 0 then
    raise exception 'Masih ada % penilaian yang belum selesai.', v_open using errcode = '22023';
  end if;
  update public.performance_cycles set status = 'ditutup', closed_at = now() where id = p_cycle;
end;
$$;

create or replace function private.lock_review(p_review uuid, p_status public.performance_review_status)
returns public.performance_reviews
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.performance_reviews;
begin
  select r.* into v_row
  from public.performance_reviews r
  join public.performance_cycles c on c.id = r.cycle_id and c.status = 'berjalan'
  where r.id = p_review
  for update of r;
  if not found then
    raise exception 'Penilaian tidak ditemukan atau periodenya sudah ditutup.' using errcode = '22023';
  end if;
  if v_row.status <> p_status then
    raise exception 'Penilaian sudah pindah ke tahap lain. Muat ulang halaman.' using errcode = '22023';
  end if;
  return v_row;
end;
$$;

create or replace function public.save_review_goals(p_review uuid, p_goals jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.performance_reviews;
  v_total integer;
begin
  v_row := private.lock_review(p_review, 'sasaran');
  if not private.acts_as_appraiser(v_row) then
    raise exception 'Hanya atasan langsung atau HR yang menyusun sasaran.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_goals) <> 'array' or jsonb_array_length(p_goals) not between 1 and 10 then
    raise exception 'Isi 1 sampai 10 sasaran.' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_goals) g
    where char_length(coalesce(trim(g ->> 'title'), '')) not between 3 and 120
      or char_length(coalesce(g ->> 'target', '')) > 300
      or coalesce(g ->> 'weight', '') !~ '^[0-9]{1,3}$'
      or (g ->> 'weight')::integer not between 1 and 100
  ) then
    raise exception 'Setiap sasaran wajib punya nama 3 sampai 120 karakter dan bobot 1 sampai 100.' using errcode = '22023';
  end if;
  select sum((g ->> 'weight')::integer) into v_total from jsonb_array_elements(p_goals) g;
  if v_total <> 100 then
    raise exception 'Total bobot sasaran harus 100 persen (sekarang %).', v_total using errcode = '22023';
  end if;
  delete from public.performance_items where review_id = p_review and kind = 'sasaran';
  insert into public.performance_items (review_id, kind, title, description, weight, sort)
  select p_review, 'sasaran', trim(g.value ->> 'title'), nullif(trim(g.value ->> 'target'), ''),
    (g.value ->> 'weight')::integer, g.ordinality::smallint
  from jsonb_array_elements(p_goals) with ordinality g;
end;
$$;

create or replace function public.submit_review_goals(p_review uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.performance_reviews;
  v_total integer;
begin
  v_row := private.lock_review(p_review, 'sasaran');
  if not private.acts_as_appraiser(v_row) then
    raise exception 'Hanya atasan langsung atau HR yang menyusun sasaran.' using errcode = '42501';
  end if;
  select coalesce(sum(weight), 0) into v_total
  from public.performance_items where review_id = p_review and kind = 'sasaran';
  if v_total <> 100 then
    raise exception 'Simpan sasaran dengan total bobot 100 persen dulu.' using errcode = '22023';
  end if;
  update public.performance_reviews set status = 'penilaian_diri', goals_set_at = now() where id = p_review;
end;
$$;

create or replace function private.apply_scores(p_review uuid, p_scores jsonb, p_column text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_missing integer;
begin
  if jsonb_typeof(p_scores) <> 'array' then
    raise exception 'Format nilai tidak dikenal.' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_scores) s
    where coalesce(s ->> 'score', '') !~ '^[1-5]$'
      or char_length(coalesce(s ->> 'note', '')) > 500
      or not exists (
        select 1 from public.performance_items i
        where i.review_id = p_review and i.id::text = s ->> 'id'
      )
  ) then
    raise exception 'Nilai setiap butir 1 sampai 5, catatan maksimal 500 karakter.' using errcode = '22023';
  end if;
  select count(*) into v_missing
  from public.performance_items i
  where i.review_id = p_review
    and not exists (select 1 from jsonb_array_elements(p_scores) s where s ->> 'id' = i.id::text);
  if v_missing > 0 then
    raise exception 'Beri nilai untuk semua butir (% belum dinilai).', v_missing using errcode = '22023';
  end if;
  if p_column = 'self' then
    update public.performance_items i
    set self_score = (s.value ->> 'score')::smallint, self_note = nullif(trim(s.value ->> 'note'), '')
    from jsonb_array_elements(p_scores) s
    where i.review_id = p_review and i.id::text = s.value ->> 'id';
  else
    update public.performance_items i
    set manager_score = (s.value ->> 'score')::smallint, manager_note = nullif(trim(s.value ->> 'note'), '')
    from jsonb_array_elements(p_scores) s
    where i.review_id = p_review and i.id::text = s.value ->> 'id';
  end if;
end;
$$;

create or replace function public.submit_self_review(p_review uuid, p_scores jsonb, p_comment text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.performance_reviews;
begin
  v_row := private.lock_review(p_review, 'penilaian_diri');
  if v_row.user_id <> (select auth.uid()) then
    raise exception 'Penilaian diri hanya diisi karyawan itu sendiri.' using errcode = '42501';
  end if;
  if char_length(coalesce(p_comment, '')) > 1000 then
    raise exception 'Komentar maksimal 1.000 karakter.' using errcode = '22023';
  end if;
  perform private.apply_scores(p_review, p_scores, 'self');
  update public.performance_reviews
  set status = 'penilaian_atasan', self_submitted_at = now(), self_comment = nullif(trim(p_comment), '')
  where id = p_review;
end;
$$;

create or replace function public.submit_manager_review(p_review uuid, p_scores jsonb, p_comment text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.performance_reviews;
  v_weight integer;
  v_goal numeric;
  v_competency numeric;
  v_final numeric;
begin
  v_row := private.lock_review(p_review, 'penilaian_atasan');
  if not private.acts_as_appraiser(v_row) then
    raise exception 'Hanya atasan langsung atau HR yang memberi nilai.' using errcode = '42501';
  end if;
  if char_length(coalesce(trim(p_comment), '')) not between 5 and 1000 then
    raise exception 'Tulis catatan atasan 5 sampai 1.000 karakter.' using errcode = '22023';
  end if;
  perform private.apply_scores(p_review, p_scores, 'manager');
  select c.goal_weight into v_weight from public.performance_cycles c where c.id = v_row.cycle_id;
  select sum(weight * manager_score)::numeric / 100 into v_goal
  from public.performance_items where review_id = p_review and kind = 'sasaran';
  select avg(manager_score) into v_competency
  from public.performance_items where review_id = p_review and kind = 'kompetensi';
  v_final := case
    when v_goal is null then v_competency
    when v_competency is null then v_goal
    else (v_goal * v_weight + v_competency * (100 - v_weight)) / 100
  end;
  update public.performance_reviews
  set status = 'peninjauan_hr', manager_submitted_at = now(), manager_comment = trim(p_comment),
    goal_score = round(v_goal, 2), competency_score = round(v_competency, 2),
    final_score = round(v_final, 2), grade = private.performance_grade(round(v_final, 2))
  where id = p_review;
end;
$$;

create or replace function public.return_performance_review(p_review uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.performance_reviews;
begin
  v_row := private.lock_review(p_review, 'peninjauan_hr');
  if not private.is_hr() or v_row.user_id = (select auth.uid()) then
    raise exception 'Hanya HR yang bisa mengembalikan penilaian.' using errcode = '42501';
  end if;
  if char_length(coalesce(trim(p_note), '')) not between 5 and 1000 then
    raise exception 'Tulis alasan pengembalian minimal 5 karakter.' using errcode = '22023';
  end if;
  update public.performance_reviews
  set status = 'penilaian_atasan', hr_note = trim(p_note), manager_submitted_at = null,
    goal_score = null, competency_score = null, final_score = null, grade = null
  where id = p_review;
end;
$$;

create or replace function public.finalize_performance_review(p_review uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.performance_reviews;
begin
  v_row := private.lock_review(p_review, 'peninjauan_hr');
  if not private.is_hr() or v_row.user_id = (select auth.uid()) then
    raise exception 'Hanya HR yang bisa mengunci hasil penilaian.' using errcode = '42501';
  end if;
  if char_length(coalesce(p_note, '')) > 1000 then
    raise exception 'Catatan maksimal 1.000 karakter.' using errcode = '22023';
  end if;
  update public.performance_reviews
  set status = 'selesai', finalized_at = now(), finalized_by = (select auth.uid()),
    hr_note = nullif(trim(p_note), '')
  where id = p_review;
end;
$$;

create or replace function public.acknowledge_performance_review(p_review uuid, p_comment text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.performance_reviews;
begin
  select * into v_row from public.performance_reviews where id = p_review for update;
  if not found or v_row.user_id <> (select auth.uid()) then
    raise exception 'Penilaian tidak ditemukan.' using errcode = '42501';
  end if;
  if v_row.status <> 'selesai' then
    raise exception 'Hasil penilaian belum dikunci HR.' using errcode = '22023';
  end if;
  if v_row.acknowledged_at is not null then
    raise exception 'Hasil penilaian sudah Anda setujui.' using errcode = '22023';
  end if;
  if char_length(coalesce(p_comment, '')) > 1000 then
    raise exception 'Komentar maksimal 1.000 karakter.' using errcode = '22023';
  end if;
  update public.performance_reviews
  set acknowledged_at = now(), employee_comment = nullif(trim(p_comment), '')
  where id = p_review;
end;
$$;

create or replace function public.performance_review_list()
returns table (
  id uuid,
  cycle_id uuid,
  cycle_name text,
  cycle_status public.performance_cycle_status,
  period_start date,
  period_end date,
  self_due date,
  manager_due date,
  goal_weight integer,
  user_id uuid,
  full_name text,
  nip text,
  position_title text,
  appraiser_id uuid,
  appraiser_name text,
  status public.performance_review_status,
  goals_set_at timestamptz,
  self_submitted_at timestamptz,
  manager_submitted_at timestamptz,
  finalized_at timestamptz,
  acknowledged_at timestamptz,
  self_comment text,
  manager_comment text,
  hr_note text,
  employee_comment text,
  goal_score numeric,
  competency_score numeric,
  final_score numeric,
  grade text,
  is_mine boolean,
  can_appraise boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, c.id, c.name, c.status, c.period_start, c.period_end, c.self_due, c.manager_due, c.goal_weight,
    r.user_id, coalesce(nullif(p.full_name, ''), p.email), e.nip, r.position_title,
    r.appraiser_id, coalesce(nullif(a.full_name, ''), a.email), r.status,
    r.goals_set_at, r.self_submitted_at, r.manager_submitted_at, r.finalized_at, r.acknowledged_at,
    case when r.user_id <> (select auth.uid()) or r.status not in ('sasaran', 'penilaian_diri') then r.self_comment end,
    case when r.user_id <> (select auth.uid()) or r.status = 'selesai' then r.manager_comment end,
    case when private.is_hr() or r.status = 'selesai' or r.appraiser_id = (select auth.uid()) then r.hr_note end,
    r.employee_comment,
    case when r.user_id <> (select auth.uid()) or r.status = 'selesai' then r.goal_score end,
    case when r.user_id <> (select auth.uid()) or r.status = 'selesai' then r.competency_score end,
    case when r.user_id <> (select auth.uid()) or r.status = 'selesai' then r.final_score end,
    case when r.user_id <> (select auth.uid()) or r.status = 'selesai' then r.grade end,
    r.user_id = (select auth.uid()),
    private.acts_as_appraiser(r)
  from public.performance_reviews r
  join public.performance_cycles c on c.id = r.cycle_id
  join public.profiles p on p.id = r.user_id
  left join public.employee_profiles e on e.user_id = r.user_id
  left join public.profiles a on a.id = r.appraiser_id
  where private.is_hr() or r.user_id = (select auth.uid()) or r.appraiser_id = (select auth.uid())
  order by c.period_start desc, 11, r.id
$$;

create or replace function public.performance_review_items(p_reviews uuid[])
returns table (
  id uuid,
  review_id uuid,
  kind public.performance_item_kind,
  title text,
  description text,
  weight integer,
  sort smallint,
  self_score smallint,
  self_note text,
  manager_score smallint,
  manager_note text
)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, i.review_id, i.kind, i.title, i.description, i.weight, i.sort,
    case when r.user_id = (select auth.uid()) or r.status not in ('sasaran', 'penilaian_diri') then i.self_score end,
    case when r.user_id = (select auth.uid()) or r.status not in ('sasaran', 'penilaian_diri') then i.self_note end,
    case when r.user_id <> (select auth.uid()) or r.status = 'selesai' then i.manager_score end,
    case when r.user_id <> (select auth.uid()) or r.status = 'selesai' then i.manager_note end
  from public.performance_items i
  join public.performance_reviews r on r.id = i.review_id
  where i.review_id = any (p_reviews)
    and (private.is_hr() or r.user_id = (select auth.uid()) or r.appraiser_id = (select auth.uid()))
    and (r.user_id <> (select auth.uid()) or r.status <> 'sasaran' or i.kind = 'kompetensi')
  order by i.review_id, i.kind, i.sort
$$;

create or replace function public.performance_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
  v_rows integer;
  v_today date := private.today_wib();
begin
  insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
  select r.user_id, 'penilaian_diri', 'Penilaian diri ' || c.name || ' berakhir ' || to_char(c.self_due, 'DD-MM-YYYY'),
    'Isi penilaian diri sebelum tenggat.', '/portal/penilaian',
    'penilaian:' || r.id || ':diri:' || v_today
  from public.performance_reviews r
  join public.performance_cycles c on c.id = r.cycle_id and c.status = 'berjalan'
  where r.status = 'penilaian_diri' and v_today between c.self_due - 2 and c.self_due + 7
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics v_rows = row_count;
  v_count := v_count + v_rows;

  insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
  select coalesce(r.appraiser_id, h.user_id), 'penilaian_atasan',
    'Penilaian ' || coalesce(nullif(p.full_name, ''), p.email) || ' menunggu Anda',
    case r.status when 'sasaran' then 'Susun sasaran kerja.' else 'Beri nilai sebelum tenggat.' end,
    '/portal/penilaian', 'penilaian:' || r.id || ':atasan:' || v_today
  from public.performance_reviews r
  join public.performance_cycles c on c.id = r.cycle_id and c.status = 'berjalan'
  join public.profiles p on p.id = r.user_id
  left join lateral (
    select ur.user_id from public.user_roles ur
    join public.profiles hp on hp.id = ur.user_id and hp.is_active and hp.deleted_at is null
    where r.appraiser_id is null and ur.role = 'hr_manager' and ur.user_id <> r.user_id
  ) h on true
  where coalesce(r.appraiser_id, h.user_id) is not null
    and (
      (r.status = 'sasaran' and v_today >= c.period_start)
      or (r.status = 'penilaian_atasan' and v_today between c.manager_due - 2 and c.manager_due + 7)
    )
    and (r.status = 'penilaian_atasan' or extract(dow from v_today) = 1)
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics v_rows = row_count;
  return v_count + v_rows;
end;
$$;

revoke all on function private.performance_grade(numeric) from public, anon;
grant execute on function private.performance_grade(numeric) to authenticated;
revoke all on function private.acts_as_appraiser(public.performance_reviews) from public, anon;
grant execute on function private.acts_as_appraiser(public.performance_reviews) to authenticated;
revoke all on function private.valid_competencies(jsonb) from public, anon;
grant execute on function private.valid_competencies(jsonb) to authenticated;
revoke all on function private.lock_review(uuid, public.performance_review_status) from public, anon, authenticated;
revoke all on function private.apply_scores(uuid, jsonb, text) from public, anon, authenticated;
revoke all on function public.save_performance_settings(integer) from public, anon;
grant execute on function public.save_performance_settings(integer) to authenticated;
revoke all on function public.save_competency_template(jsonb, uuid) from public, anon;
grant execute on function public.save_competency_template(jsonb, uuid) to authenticated;
revoke all on function public.delete_competency_template(uuid) from public, anon;
grant execute on function public.delete_competency_template(uuid) to authenticated;
revoke all on function public.open_performance_cycle(text, date, date, date, date) from public, anon;
grant execute on function public.open_performance_cycle(text, date, date, date, date) to authenticated;
revoke all on function public.close_performance_cycle(uuid) from public, anon;
grant execute on function public.close_performance_cycle(uuid) to authenticated;
revoke all on function public.save_review_goals(uuid, jsonb) from public, anon;
grant execute on function public.save_review_goals(uuid, jsonb) to authenticated;
revoke all on function public.submit_review_goals(uuid) from public, anon;
grant execute on function public.submit_review_goals(uuid) to authenticated;
revoke all on function public.submit_self_review(uuid, jsonb, text) from public, anon;
grant execute on function public.submit_self_review(uuid, jsonb, text) to authenticated;
revoke all on function public.submit_manager_review(uuid, jsonb, text) from public, anon;
grant execute on function public.submit_manager_review(uuid, jsonb, text) to authenticated;
revoke all on function public.return_performance_review(uuid, text) from public, anon;
grant execute on function public.return_performance_review(uuid, text) to authenticated;
revoke all on function public.finalize_performance_review(uuid, text) from public, anon;
grant execute on function public.finalize_performance_review(uuid, text) to authenticated;
revoke all on function public.acknowledge_performance_review(uuid, text) from public, anon;
grant execute on function public.acknowledge_performance_review(uuid, text) to authenticated;
revoke all on function public.performance_review_list() from public, anon;
grant execute on function public.performance_review_list() to authenticated;
revoke all on function public.performance_review_items(uuid[]) from public, anon;
grant execute on function public.performance_review_items(uuid[]) to authenticated;
revoke all on function public.performance_reminders() from public, anon, authenticated;
grant execute on function public.performance_reminders() to service_role;

select cron.schedule('performance-reminders', '0 2 * * *', $$select public.performance_reminders()$$);

alter publication supabase_realtime add table public.performance_cycles;
alter publication supabase_realtime add table public.performance_reviews;
