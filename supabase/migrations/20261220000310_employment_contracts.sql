create table public.employment_contract_templates (
  employment_status public.employment_status primary key,
  title text not null check (char_length(title) between 5 and 120),
  clauses jsonb not null default '[]'::jsonb check (jsonb_typeof(clauses) = 'array'),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);

create table public.employment_contracts (
  id uuid primary key default gen_random_uuid(),
  number text not null unique check (number ~ '^PK-[0-9]{4}-[0-9]{4,}$'),
  user_id uuid not null references public.profiles (id),
  employment_status public.employment_status not null,
  position_name text not null check (char_length(position_name) between 2 and 80),
  work_location_name text check (work_location_name is null or char_length(work_location_name) between 2 and 120),
  starts_on date not null,
  ends_on date,
  base_salary bigint not null check (base_salary between 0 and 10000000000),
  fixed_allowance bigint not null default 0 check (fixed_allowance between 0 and 10000000000),
  title text not null check (char_length(title) between 5 and 120),
  clauses jsonb not null check (jsonb_typeof(clauses) = 'array' and jsonb_array_length(clauses) > 0),
  extra_terms text check (extra_terms is null or char_length(extra_terms) between 1 and 2000),
  note text check (note is null or char_length(note) between 1 and 500),
  status public.employment_contract_status not null default 'draf',
  submitted_by uuid references public.profiles (id),
  submitted_at timestamptz,
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,
  employee_note text,
  employee_stamp_id uuid references public.approval_stamps (id),
  employee_signed_at timestamptz,
  meterai_serial text check (meterai_serial is null or char_length(meterai_serial) between 5 and 60),
  document_id uuid references public.employee_documents (id),
  sealed_by uuid references public.profiles (id),
  sealed_at timestamptz,
  started_at timestamptz,
  cancel_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  constraint employment_contracts_dates check (ends_on is null or ends_on >= starts_on),
  constraint employment_contracts_end_needed check (
    employment_status not in ('kontrak', 'percobaan', 'magang') or ends_on is not null
  ),
  constraint employment_contracts_permanent_open check (employment_status <> 'tetap' or ends_on is null),
  constraint employment_contracts_pkwt_max check (
    employment_status <> 'kontrak' or ends_on < starts_on + interval '5 years'
  ),
  constraint employment_contracts_probation_max check (
    employment_status <> 'percobaan' or ends_on < starts_on + interval '3 months'
  ),
  constraint employment_contracts_internship_max check (
    employment_status <> 'magang' or ends_on < starts_on + interval '1 year'
  ),
  constraint employment_contracts_sealed check (
    status not in ('terjadwal', 'berlaku', 'diganti')
    or (meterai_serial is not null and document_id is not null and employee_stamp_id is not null)
  )
);
create index employment_contracts_user_idx on public.employment_contracts (user_id, starts_on desc);
create unique index employment_contracts_one_open on public.employment_contracts (user_id)
  where status in ('draf', 'menunggu', 'ditolak', 'disetujui', 'ditandatangani', 'terjadwal');
create unique index employment_contracts_one_active on public.employment_contracts (user_id)
  where status = 'berlaku';
create index employment_contracts_due_idx on public.employment_contracts (starts_on) where status = 'terjadwal';

create trigger set_updated_at before update on public.employment_contract_templates
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.employment_contracts
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.employment_contract_templates
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.employment_contracts
  for each row execute function private.audit_row();

alter table public.employment_contract_templates enable row level security;
alter table public.employment_contracts enable row level security;
revoke all on public.employment_contract_templates, public.employment_contracts from anon, authenticated;
grant select on public.employment_contract_templates, public.employment_contracts to authenticated;
grant all on public.employment_contract_templates, public.employment_contracts to service_role;

create or replace function private.reads_contracts()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_hr() or private.has_role('finance', 'finance_manager')
$$;

create policy "template kontrak: dibaca hr" on public.employment_contract_templates
  for select to authenticated using (private.is_hr());
create policy "kontrak kerja: hr, keuangan, karyawan, dan penyetuju" on public.employment_contracts
  for select to authenticated
  using (
    private.reads_contracts()
    or (
      user_id = (select auth.uid())
      and status in ('disetujui', 'ditandatangani', 'terjadwal', 'berlaku', 'diganti')
    )
    or exists (
      select 1 from public.approval_tasks t
      where t.doc_type = 'kontrak_kerja' and t.doc_id = employment_contracts.id
        and (select auth.uid()) = any (t.assignee_ids)
    )
  );

insert into public.approval_settings (doc_type) values ('kontrak_kerja') on conflict do nothing;

insert into public.employment_contract_templates (employment_status, title, clauses) values
(
  'kontrak',
  'Perjanjian Kerja Waktu Tertentu',
  jsonb_build_array(
    jsonb_build_object('title', 'Jabatan dan tugas', 'body', 'Pihak Kedua bekerja sebagai {jabatan} dengan lokasi kerja {lokasi}. Uraian tugas diberikan atasan langsung dan dapat disesuaikan dengan kebutuhan perusahaan.'),
    jsonb_build_object('title', 'Jangka waktu', 'body', 'Perjanjian ini berlaku dari {mulai} sampai {berakhir}. Perjanjian kerja waktu tertentu tidak mensyaratkan masa percobaan.'),
    jsonb_build_object('title', 'Waktu kerja', 'body', 'Waktu kerja mengikuti jadwal kerja perusahaan yang tercatat di aplikasi absensi. Kerja lembur hanya atas perintah atasan dan dibayar sesuai peraturan yang berlaku.'),
    jsonb_build_object('title', 'Upah', 'body', 'Pihak Kedua menerima gaji pokok {gaji} per bulan dan tunjangan tetap {tunjangan} per bulan, dibayar setiap bulan melalui transfer ke rekening Pihak Kedua. Pajak penghasilan dan iuran jaminan sosial dipotong sesuai peraturan yang berlaku.'),
    jsonb_build_object('title', 'Cuti dan istirahat', 'body', 'Pihak Kedua berhak atas cuti tahunan 12 hari kerja setelah bekerja 12 bulan berturut-turut, serta waktu istirahat dan cuti lain sesuai peraturan perundang-undangan.'),
    jsonb_build_object('title', 'Kerahasiaan', 'body', 'Pihak Kedua wajib menjaga kerahasiaan data perusahaan dan data konsumen selama dan setelah masa kerja, termasuk data pribadi sesuai UU 27 Tahun 2022 tentang Pelindungan Data Pribadi.'),
    jsonb_build_object('title', 'Tata tertib', 'body', 'Pihak Kedua wajib mematuhi peraturan perusahaan. Pelanggaran ditindaklanjuti dengan teguran atau surat peringatan sesuai tingkatnya.'),
    jsonb_build_object('title', 'Berakhirnya perjanjian', 'body', 'Perjanjian berakhir pada tanggal berakhir, atau lebih awal karena pengunduran diri, pelanggaran berat, atau alasan lain yang diatur peraturan perundang-undangan. Pihak yang mengakhiri lebih awal memberi tahu secara tertulis paling lambat 30 hari sebelumnya.'),
    jsonb_build_object('title', 'Uang kompensasi', 'body', 'Saat perjanjian berakhir, Pihak Kedua yang telah bekerja paling sedikit 1 bulan terus menerus menerima uang kompensasi sesuai PP 35 Tahun 2021.'),
    jsonb_build_object('title', 'Perselisihan', 'body', 'Perselisihan diselesaikan secara musyawarah. Apabila tidak tercapai kesepakatan, penyelesaian mengikuti UU 2 Tahun 2004 tentang Penyelesaian Perselisihan Hubungan Industrial.'),
    jsonb_build_object('title', 'Penutup', 'body', 'Perjanjian ini dibuat rangkap dua bermeterai cukup dengan kekuatan hukum yang sama, dan ditandatangani kedua pihak dalam keadaan sadar tanpa paksaan.')
  )
),
(
  'tetap',
  'Perjanjian Kerja Waktu Tidak Tertentu',
  jsonb_build_array(
    jsonb_build_object('title', 'Jabatan dan tugas', 'body', 'Pihak Kedua bekerja sebagai {jabatan} dengan lokasi kerja {lokasi}. Uraian tugas diberikan atasan langsung dan dapat disesuaikan dengan kebutuhan perusahaan.'),
    jsonb_build_object('title', 'Jangka waktu', 'body', 'Perjanjian ini berlaku sejak {mulai} untuk waktu tidak tertentu.'),
    jsonb_build_object('title', 'Waktu kerja', 'body', 'Waktu kerja mengikuti jadwal kerja perusahaan yang tercatat di aplikasi absensi. Kerja lembur hanya atas perintah atasan dan dibayar sesuai peraturan yang berlaku.'),
    jsonb_build_object('title', 'Upah', 'body', 'Pihak Kedua menerima gaji pokok {gaji} per bulan dan tunjangan tetap {tunjangan} per bulan, dibayar setiap bulan melalui transfer ke rekening Pihak Kedua. Pajak penghasilan dan iuran jaminan sosial dipotong sesuai peraturan yang berlaku.'),
    jsonb_build_object('title', 'Cuti dan istirahat', 'body', 'Pihak Kedua berhak atas cuti tahunan 12 hari kerja setelah bekerja 12 bulan berturut-turut, serta waktu istirahat dan cuti lain sesuai peraturan perundang-undangan.'),
    jsonb_build_object('title', 'Kerahasiaan', 'body', 'Pihak Kedua wajib menjaga kerahasiaan data perusahaan dan data konsumen selama dan setelah masa kerja, termasuk data pribadi sesuai UU 27 Tahun 2022 tentang Pelindungan Data Pribadi.'),
    jsonb_build_object('title', 'Tata tertib', 'body', 'Pihak Kedua wajib mematuhi peraturan perusahaan. Pelanggaran ditindaklanjuti dengan teguran atau surat peringatan sesuai tingkatnya.'),
    jsonb_build_object('title', 'Berakhirnya hubungan kerja', 'body', 'Hubungan kerja berakhir karena pengunduran diri, pensiun, meninggal dunia, atau pemutusan hubungan kerja sesuai peraturan perundang-undangan. Hak pesangon, uang penghargaan masa kerja, dan uang penggantian hak diberikan sesuai PP 35 Tahun 2021.'),
    jsonb_build_object('title', 'Perselisihan', 'body', 'Perselisihan diselesaikan secara musyawarah. Apabila tidak tercapai kesepakatan, penyelesaian mengikuti UU 2 Tahun 2004 tentang Penyelesaian Perselisihan Hubungan Industrial.'),
    jsonb_build_object('title', 'Penutup', 'body', 'Perjanjian ini dibuat rangkap dua bermeterai cukup dengan kekuatan hukum yang sama, dan ditandatangani kedua pihak dalam keadaan sadar tanpa paksaan.')
  )
),
(
  'percobaan',
  'Perjanjian Kerja Waktu Tidak Tertentu dengan Masa Percobaan',
  jsonb_build_array(
    jsonb_build_object('title', 'Jabatan dan tugas', 'body', 'Pihak Kedua bekerja sebagai {jabatan} dengan lokasi kerja {lokasi}. Uraian tugas diberikan atasan langsung dan dapat disesuaikan dengan kebutuhan perusahaan.'),
    jsonb_build_object('title', 'Jangka waktu dan masa percobaan', 'body', 'Perjanjian ini berlaku sejak {mulai} untuk waktu tidak tertentu, diawali masa percobaan sampai {berakhir}. Masa percobaan paling lama 3 bulan.'),
    jsonb_build_object('title', 'Penilaian masa percobaan', 'body', 'Selama masa percobaan, atasan langsung menilai kinerja Pihak Kedua. Hasil penilaian disampaikan sebelum masa percobaan berakhir.'),
    jsonb_build_object('title', 'Waktu kerja', 'body', 'Waktu kerja mengikuti jadwal kerja perusahaan yang tercatat di aplikasi absensi. Kerja lembur hanya atas perintah atasan dan dibayar sesuai peraturan yang berlaku.'),
    jsonb_build_object('title', 'Upah', 'body', 'Pihak Kedua menerima gaji pokok {gaji} per bulan dan tunjangan tetap {tunjangan} per bulan, termasuk selama masa percobaan, dibayar setiap bulan melalui transfer ke rekening Pihak Kedua. Upah tidak lebih rendah dari upah minimum yang berlaku.'),
    jsonb_build_object('title', 'Kerahasiaan', 'body', 'Pihak Kedua wajib menjaga kerahasiaan data perusahaan dan data konsumen selama dan setelah masa kerja, termasuk data pribadi sesuai UU 27 Tahun 2022 tentang Pelindungan Data Pribadi.'),
    jsonb_build_object('title', 'Tata tertib', 'body', 'Pihak Kedua wajib mematuhi peraturan perusahaan. Pelanggaran ditindaklanjuti dengan teguran atau surat peringatan sesuai tingkatnya.'),
    jsonb_build_object('title', 'Berakhirnya hubungan kerja', 'body', 'Hubungan kerja berakhir karena pengunduran diri, pensiun, meninggal dunia, atau pemutusan hubungan kerja sesuai peraturan perundang-undangan. Hak pesangon, uang penghargaan masa kerja, dan uang penggantian hak diberikan sesuai PP 35 Tahun 2021.'),
    jsonb_build_object('title', 'Perselisihan', 'body', 'Perselisihan diselesaikan secara musyawarah. Apabila tidak tercapai kesepakatan, penyelesaian mengikuti UU 2 Tahun 2004 tentang Penyelesaian Perselisihan Hubungan Industrial.'),
    jsonb_build_object('title', 'Penutup', 'body', 'Perjanjian ini dibuat rangkap dua bermeterai cukup dengan kekuatan hukum yang sama, dan ditandatangani kedua pihak dalam keadaan sadar tanpa paksaan.')
  )
),
(
  'harian',
  'Perjanjian Kerja Harian',
  jsonb_build_array(
    jsonb_build_object('title', 'Pekerjaan', 'body', 'Pihak Kedua bekerja sebagai {jabatan} dengan lokasi kerja {lokasi}, sesuai pekerjaan yang diberikan atasan langsung.'),
    jsonb_build_object('title', 'Jangka waktu', 'body', 'Perjanjian ini berlaku sejak {mulai} sampai {berakhir}. Pihak Kedua bekerja kurang dari 21 hari dalam satu bulan. Apabila Pihak Kedua bekerja 21 hari atau lebih selama 3 bulan berturut-turut, hubungan kerja menjadi perjanjian kerja waktu tidak tertentu.'),
    jsonb_build_object('title', 'Upah', 'body', 'Pihak Kedua menerima upah {gaji} per hari kerja, dihitung dari kehadiran yang tercatat di aplikasi absensi dan dibayar sesuai jadwal pembayaran perusahaan.'),
    jsonb_build_object('title', 'Keselamatan kerja', 'body', 'Pihak Kedua wajib memakai alat pelindung diri dan mematuhi aturan keselamatan di lokasi kerja.'),
    jsonb_build_object('title', 'Tata tertib', 'body', 'Pihak Kedua wajib mematuhi peraturan perusahaan. Pelanggaran ditindaklanjuti dengan teguran atau pengakhiran perjanjian.'),
    jsonb_build_object('title', 'Berakhirnya perjanjian', 'body', 'Perjanjian berakhir pada tanggal berakhir, saat pekerjaan selesai, atau lebih awal atas kesepakatan kedua pihak.'),
    jsonb_build_object('title', 'Penutup', 'body', 'Perjanjian ini dibuat rangkap dua bermeterai cukup dengan kekuatan hukum yang sama, dan ditandatangani kedua pihak dalam keadaan sadar tanpa paksaan.')
  )
),
(
  'magang',
  'Perjanjian Pemagangan',
  jsonb_build_array(
    jsonb_build_object('title', 'Program pemagangan', 'body', 'Pihak Kedua mengikuti pemagangan sebagai {jabatan} dengan lokasi {lokasi}, dibimbing oleh pembimbing yang ditunjuk perusahaan.'),
    jsonb_build_object('title', 'Jangka waktu', 'body', 'Pemagangan berlangsung dari {mulai} sampai {berakhir}, paling lama 1 tahun.'),
    jsonb_build_object('title', 'Uang saku', 'body', 'Pihak Kedua menerima uang saku {gaji} per bulan, termasuk biaya transportasi dan makan, dibayar setiap bulan.'),
    jsonb_build_object('title', 'Hak peserta', 'body', 'Pihak Kedua berhak atas bimbingan, jaminan sosial sesuai peraturan, dan sertifikat pemagangan setelah menyelesaikan program.'),
    jsonb_build_object('title', 'Kewajiban peserta', 'body', 'Pihak Kedua wajib mengikuti jadwal pemagangan, mematuhi peraturan perusahaan, dan menjaga kerahasiaan data perusahaan dan data konsumen.'),
    jsonb_build_object('title', 'Status hubungan', 'body', 'Pemagangan bukan hubungan kerja. Perusahaan dapat menawarkan perjanjian kerja setelah pemagangan selesai.'),
    jsonb_build_object('title', 'Penutup', 'body', 'Perjanjian ini dibuat rangkap dua bermeterai cukup dengan kekuatan hukum yang sama, dan ditandatangani kedua pihak dalam keadaan sadar tanpa paksaan.')
  )
);

create or replace function private.contract_number()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year text := to_char(now() at time zone 'Asia/Jakarta', 'YYYY');
  v_next integer;
begin
  perform pg_advisory_xact_lock(hashtext('PK:' || v_year));
  select coalesce(max(split_part(number, '-', 3)::integer), 0) + 1 into v_next
  from public.employment_contracts where number like 'PK-' || v_year || '-%';
  return 'PK-' || v_year || '-' || lpad(v_next::text, 4, '0');
end;
$$;

create or replace function private.valid_clauses(p_clauses jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_clauses) = 'array'
    and jsonb_array_length(p_clauses) between 1 and 30
    and not exists (
      select 1 from jsonb_array_elements(p_clauses) c
      where jsonb_typeof(c) <> 'object'
        or char_length(btrim(coalesce(c ->> 'title', ''))) not between 2 and 80
        or char_length(btrim(coalesce(c ->> 'body', ''))) not between 10 and 2000
    )
$$;

create or replace function private.employment_contract_content(p_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', c.id, 'number', c.number, 'user_id', c.user_id, 'employment_status', c.employment_status,
    'position_name', c.position_name, 'work_location_name', c.work_location_name,
    'starts_on', c.starts_on, 'ends_on', c.ends_on, 'base_salary', c.base_salary,
    'fixed_allowance', c.fixed_allowance, 'title', c.title, 'clauses', c.clauses,
    'extra_terms', c.extra_terms
  )::text
  from public.employment_contracts c
  where c.id = p_id
$$;

create or replace function public.save_contract_template(
  p_status public.employment_status,
  p_title text,
  p_clauses jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text := btrim(coalesce(p_title, ''));
begin
  if auth.uid() is null or not private.has_role('owner', 'admin', 'hr_manager') then
    raise exception 'Akun ini tidak bisa mengubah template kontrak.' using errcode = '42501';
  end if;
  if char_length(v_title) not between 5 and 120 then
    raise exception 'Judul template 5 sampai 120 huruf.' using errcode = '22023';
  end if;
  if not private.valid_clauses(p_clauses) then
    raise exception 'Isi 1 sampai 30 pasal, masing-masing dengan judul dan isi.' using errcode = '22023';
  end if;
  insert into public.employment_contract_templates (employment_status, title, clauses, updated_by)
  values (
    p_status, v_title,
    (select jsonb_agg(jsonb_build_object('title', btrim(c ->> 'title'), 'body', btrim(c ->> 'body')))
     from jsonb_array_elements(p_clauses) c),
    auth.uid()
  )
  on conflict (employment_status) do update
  set title = excluded.title, clauses = excluded.clauses, updated_by = excluded.updated_by;
end;
$$;

create or replace function public.save_employment_contract(
  p_user uuid,
  p_status public.employment_status,
  p_position text,
  p_starts_on date,
  p_base_salary bigint,
  p_id uuid default null,
  p_location text default null,
  p_ends_on date default null,
  p_allowance bigint default 0,
  p_extra_terms text default null,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_row public.employment_contracts;
  v_template public.employment_contract_templates;
  v_id uuid := p_id;
  v_position text := btrim(coalesce(p_position, ''));
  v_location text := nullif(btrim(coalesce(p_location, '')), '');
  v_extra text := nullif(btrim(coalesce(p_extra_terms, '')), '');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_ends date := case when p_status = 'tetap' then null else p_ends_on end;
begin
  if v_user is null or not private.is_hr() then
    raise exception 'Akun ini tidak bisa membuat kontrak kerja.' using errcode = '42501';
  end if;
  if p_user = v_user then
    raise exception 'Kontrak Anda sendiri dibuat oleh HR lain atau owner.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.employee_profiles e
    join public.profiles p on p.id = e.user_id and p.is_active and p.deleted_at is null
    where e.user_id = p_user
  ) or exists (
    select 1 from public.user_roles r where r.user_id = p_user and r.role in ('owner', 'cms', 'agen')
  ) then
    raise exception 'Karyawan tidak ditemukan.' using errcode = '22023';
  end if;
  if char_length(v_position) not between 2 and 80 then
    raise exception 'Isi jabatan 2 sampai 80 huruf.' using errcode = '22023';
  end if;
  if v_location is not null and char_length(v_location) not between 2 and 120 then
    raise exception 'Lokasi kerja 2 sampai 120 huruf.' using errcode = '22023';
  end if;
  if p_starts_on is null then
    raise exception 'Isi tanggal mulai.' using errcode = '22023';
  end if;
  if p_status in ('kontrak', 'percobaan', 'magang') and v_ends is null then
    raise exception 'Isi tanggal berakhir untuk status ini.' using errcode = '22023';
  end if;
  if v_ends is not null and v_ends < p_starts_on then
    raise exception 'Tanggal berakhir tidak boleh sebelum tanggal mulai.' using errcode = '22023';
  end if;
  if p_status = 'kontrak' and v_ends >= p_starts_on + interval '5 years' then
    raise exception 'Kontrak waktu tertentu paling lama 5 tahun.' using errcode = '22023';
  end if;
  if p_status = 'percobaan' and v_ends >= p_starts_on + interval '3 months' then
    raise exception 'Masa percobaan paling lama 3 bulan.' using errcode = '22023';
  end if;
  if p_status = 'magang' and v_ends >= p_starts_on + interval '1 year' then
    raise exception 'Pemagangan paling lama 1 tahun.' using errcode = '22023';
  end if;
  if coalesce(p_base_salary, -1) not between 0 and 10000000000
     or coalesce(p_allowance, -1) not between 0 and 10000000000 then
    raise exception 'Gaji atau tunjangan tidak valid.' using errcode = '22023';
  end if;
  if char_length(coalesce(v_extra, '')) > 2000 then
    raise exception 'Ketentuan tambahan maksimal 2.000 karakter.' using errcode = '22023';
  end if;
  if char_length(coalesce(v_note, '')) > 500 then
    raise exception 'Catatan maksimal 500 karakter.' using errcode = '22023';
  end if;
  select * into v_template from public.employment_contract_templates where employment_status = p_status;
  if v_template.employment_status is null or not private.valid_clauses(v_template.clauses) then
    raise exception 'Template kontrak untuk status ini belum diisi.' using errcode = '22023';
  end if;

  if v_id is null then
    if exists (
      select 1 from public.employment_contracts
      where user_id = p_user and status in ('draf', 'menunggu', 'ditolak', 'disetujui', 'ditandatangani', 'terjadwal')
    ) then
      raise exception 'Karyawan ini masih punya kontrak yang sedang diproses.' using errcode = '22023';
    end if;
    insert into public.employment_contracts (
      number, user_id, employment_status, position_name, work_location_name, starts_on, ends_on,
      base_salary, fixed_allowance, title, clauses, extra_terms, note, created_by
    ) values (
      private.contract_number(), p_user, p_status, v_position, v_location, p_starts_on, v_ends,
      p_base_salary, coalesce(p_allowance, 0), v_template.title, v_template.clauses, v_extra, v_note, v_user
    ) returning id into v_id;
    return v_id;
  end if;

  select * into v_row from public.employment_contracts where id = v_id for update;
  if v_row.id is null or v_row.user_id <> p_user then
    raise exception 'Kontrak tidak ditemukan.' using errcode = '22023';
  end if;
  if v_row.status not in ('draf', 'ditolak') then
    raise exception 'Kontrak yang sudah diajukan tidak bisa diubah.' using errcode = '22023';
  end if;
  update public.employment_contracts
  set employment_status = p_status, position_name = v_position, work_location_name = v_location,
      starts_on = p_starts_on, ends_on = v_ends, base_salary = p_base_salary,
      fixed_allowance = coalesce(p_allowance, 0), title = v_template.title, clauses = v_template.clauses,
      extra_terms = v_extra, note = v_note, status = 'draf', decided_by = null, decided_at = null,
      decision_note = null, employee_note = null
  where id = v_id;
  return v_id;
end;
$$;

create or replace function public.submit_employment_contract(p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_row public.employment_contracts;
  v_hours integer;
begin
  if v_user is null or not private.is_hr() then
    raise exception 'Akun ini tidak bisa mengajukan kontrak kerja.' using errcode = '42501';
  end if;
  select * into v_row from public.employment_contracts where id = p_id for update;
  if v_row.id is null then
    raise exception 'Kontrak tidak ditemukan.' using errcode = '22023';
  end if;
  if v_row.status not in ('draf', 'ditolak') then
    raise exception 'Kontrak ini sudah diajukan.' using errcode = '22023';
  end if;
  update public.employment_contracts
  set status = 'menunggu', submitted_by = v_user, submitted_at = now(), decided_by = null,
      decided_at = null, decision_note = null, employee_note = null
  where id = p_id;
  if private.has_role('owner') then
    select coalesce(escalate_hours, 24) into v_hours from public.approval_settings where doc_type = 'kontrak_kerja';
    insert into public.approval_tasks (doc_type, doc_id, requester_id, label, assignee_ids, due_at)
    values ('kontrak_kerja', p_id, v_user, 'Direktur Utama', array[v_user],
            now() + make_interval(hours => coalesce(v_hours, 24)));
  else
    perform private.approval_advance('kontrak_kerja', p_id, v_user, null);
  end if;
  return 'menunggu';
end;
$$;

create or replace function public.cancel_employment_contract(p_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.employment_contracts;
  v_note text := btrim(coalesce(p_note, ''));
begin
  if auth.uid() is null or not private.is_hr() then
    raise exception 'Akun ini tidak bisa membatalkan kontrak kerja.' using errcode = '42501';
  end if;
  if char_length(v_note) not between 5 and 500 then
    raise exception 'Tulis alasan pembatalan minimal 5 karakter.' using errcode = '22023';
  end if;
  select * into v_row from public.employment_contracts where id = p_id for update;
  if v_row.id is null then
    raise exception 'Kontrak tidak ditemukan.' using errcode = '22023';
  end if;
  if v_row.status not in ('draf', 'menunggu', 'ditolak', 'disetujui', 'ditandatangani', 'terjadwal') then
    raise exception 'Kontrak yang sudah berlaku tidak bisa dibatalkan.' using errcode = '22023';
  end if;
  update public.employment_contracts set status = 'dibatalkan', cancel_note = v_note where id = p_id;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Pengajuan dibatalkan'
  where doc_type = 'kontrak_kerja' and doc_id = p_id and status = 'menunggu';
end;
$$;

create or replace function private.apply_employment_contract(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.employment_contracts;
begin
  select * into v_row from public.employment_contracts where id = p_id for update;
  if v_row.id is null or v_row.status <> 'terjadwal' then
    return;
  end if;
  update public.employment_contracts set status = 'diganti'
  where user_id = v_row.user_id and status = 'berlaku' and id <> p_id;
  update public.employment_contracts set status = 'berlaku', started_at = now() where id = p_id;
  update public.employee_profiles
  set employment_status = v_row.employment_status, ends_on = v_row.ends_on,
      joined_on = least(joined_on, v_row.starts_on)
  where user_id = v_row.user_id;
end;
$$;

create or replace function public.apply_due_employment_contracts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_count integer := 0;
begin
  for v_id in
    select id from public.employment_contracts
    where status = 'terjadwal' and starts_on <= private.today_wib()
    order by starts_on
  loop
    perform private.apply_employment_contract(v_id);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

create or replace function public.decide_employment_contract(
  p_actor uuid,
  p_id uuid,
  p_decision public.approval_decision,
  p_note text default null,
  p_user_agent text default null,
  p_lat numeric default null,
  p_lng numeric default null,
  p_method public.signature_method default 'password',
  p_credential_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.employment_contracts;
  v_task public.approval_tasks;
  v_is_owner boolean;
  v_role public.app_role;
  v_name text;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_now timestamptz := now();
  v_hash text;
  v_code text;
  v_stamp uuid;
  v_next uuid;
begin
  perform set_config('request.jwt.claim.sub', p_actor::text, true);
  if p_method = 'biometrik' and not exists (
    select 1 from public.webauthn_credentials
    where user_id = p_actor and credential_id = p_credential_id and revoked_at is null
  ) then
    raise exception 'Sidik jari tidak terdaftar untuk akun ini.' using errcode = '42501';
  end if;

  select * into v_row from public.employment_contracts where id = p_id for update;
  if v_row.id is null then
    raise exception 'Pengajuan tidak ditemukan.' using errcode = '22023';
  end if;
  if v_row.status <> 'menunggu' then
    raise exception 'Pengajuan ini sudah diputuskan.' using errcode = '22023';
  end if;
  if v_row.user_id = p_actor then
    raise exception 'Kontrak Anda sendiri tidak bisa Anda setujui.' using errcode = '42501';
  end if;

  select exists (
    select 1 from public.user_roles r where r.user_id = p_actor and r.role = 'owner'
  ) and private.person_active(p_actor) into v_is_owner;
  if v_row.submitted_by = p_actor and not v_is_owner then
    raise exception 'Pengajuan sendiri tidak bisa diputuskan sendiri.' using errcode = '42501';
  end if;

  v_task := private.approval_current_task('kontrak_kerja', p_id);
  if v_task.id is null then
    perform private.approval_advance('kontrak_kerja', p_id, v_row.submitted_by, null);
    v_task := private.approval_current_task('kontrak_kerja', p_id);
  end if;
  if not v_is_owner and (v_task.id is null or not (p_actor = any (v_task.assignee_ids))) then
    raise exception 'Pengajuan ini sedang menunggu penyetuju lain.' using errcode = '42501';
  end if;
  if p_decision = 'ditolak' and (v_note is null or length(v_note) < 5) then
    raise exception 'Tulis alasan penolakan minimal 5 karakter.' using errcode = '22023';
  end if;
  if length(coalesce(v_note, '')) > 500 then
    raise exception 'Catatan maksimal 500 karakter.' using errcode = '22023';
  end if;

  select max(p.full_name) into v_name from public.profiles p where p.id = p_actor;
  v_role := case
    when v_is_owner then 'owner'::public.app_role
    else coalesce(
      (select pos.default_role from public.positions pos where pos.id = v_task.position_id),
      (select r.role from public.user_roles r where r.user_id = p_actor order by r.is_primary desc limit 1)
    )
  end;

  v_hash := private.sha256_hex(private.document_content('kontrak_kerja', p_id));
  v_code := private.sha256_hex(
    v_hash || '|' || p_actor::text || '|'
      || to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
  insert into public.approval_stamps (
    doc_type, doc_id, subject_user_id, decision, signer_id, signer_name, signer_role, signed_at,
    user_agent, lat, lng, note, content_hash, verify_code, method, credential_id
  ) values (
    'kontrak_kerja', p_id, v_row.user_id, p_decision, p_actor,
    coalesce(nullif(btrim(v_name), ''), 'Tanpa nama'), v_role, v_now, left(p_user_agent, 500),
    round(p_lat, 6), round(p_lng, 6), v_note, v_hash, v_code, p_method,
    case when p_method = 'biometrik' then p_credential_id end
  ) returning id into v_stamp;
  if p_method = 'biometrik' then
    update public.webauthn_credentials set last_used_at = v_now where credential_id = p_credential_id;
  end if;

  if v_task.id is not null then
    update public.approval_tasks
    set status = p_decision::text::public.approval_task_status,
        acted_by = p_actor,
        acted_at = v_now,
        note = case
          when not (p_actor = any (v_task.assignee_ids)) then coalesce(v_note, 'Diputuskan Direktur Utama')
          else v_note
        end,
        stamp_id = v_stamp
    where id = v_task.id;
  end if;

  if p_decision = 'disetujui' and not v_is_owner then
    v_next := private.approval_advance('kontrak_kerja', p_id, v_row.submitted_by, null);
    if v_next is not null then
      return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', false);
    end if;
  end if;

  update public.employment_contracts
  set status = case when p_decision = 'disetujui' then 'disetujui' else 'ditolak' end::public.employment_contract_status,
      decided_by = p_actor, decided_at = v_now, decision_note = v_note
  where id = p_id;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Dokumen sudah diputuskan'
  where doc_type = 'kontrak_kerja' and doc_id = p_id and status = 'menunggu';

  return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', true);
end;
$$;

create or replace function public.sign_employment_contract(
  p_actor uuid,
  p_id uuid,
  p_user_agent text default null,
  p_lat numeric default null,
  p_lng numeric default null,
  p_method public.signature_method default 'password',
  p_credential_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.employment_contracts;
  v_name text;
  v_role public.app_role;
  v_now timestamptz := now();
  v_hash text;
  v_code text;
  v_stamp uuid;
begin
  perform set_config('request.jwt.claim.sub', p_actor::text, true);
  if p_method = 'biometrik' and not exists (
    select 1 from public.webauthn_credentials
    where user_id = p_actor and credential_id = p_credential_id and revoked_at is null
  ) then
    raise exception 'Sidik jari tidak terdaftar untuk akun ini.' using errcode = '42501';
  end if;
  select * into v_row from public.employment_contracts where id = p_id for update;
  if v_row.id is null or v_row.user_id <> p_actor then
    raise exception 'Kontrak tidak ditemukan.' using errcode = '22023';
  end if;
  if v_row.status <> 'disetujui' then
    raise exception 'Kontrak ini tidak sedang menunggu tanda tangan Anda.' using errcode = '22023';
  end if;
  select max(p.full_name) into v_name from public.profiles p where p.id = p_actor;
  select r.role into v_role from public.user_roles r where r.user_id = p_actor order by r.is_primary desc limit 1;
  if v_role is null then
    raise exception 'Akun ini belum punya role.' using errcode = '42501';
  end if;
  v_hash := private.sha256_hex(private.document_content('kontrak_kerja', p_id));
  v_code := private.sha256_hex(
    v_hash || '|' || p_actor::text || '|'
      || to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
  insert into public.approval_stamps (
    doc_type, doc_id, subject_user_id, decision, signer_id, signer_name, signer_role, signed_at,
    user_agent, lat, lng, content_hash, verify_code, method, credential_id
  ) values (
    'kontrak_kerja', p_id, v_row.user_id, 'disetujui', p_actor,
    coalesce(nullif(btrim(v_name), ''), 'Tanpa nama'), v_role, v_now, left(p_user_agent, 500),
    round(p_lat, 6), round(p_lng, 6), v_hash, v_code, p_method,
    case when p_method = 'biometrik' then p_credential_id end
  ) returning id into v_stamp;
  if p_method = 'biometrik' then
    update public.webauthn_credentials set last_used_at = v_now where credential_id = p_credential_id;
  end if;
  update public.employment_contracts
  set status = 'ditandatangani', employee_stamp_id = v_stamp, employee_signed_at = v_now
  where id = p_id;
  return jsonb_build_object('verify_code', v_code, 'signed_at', v_now);
end;
$$;

create or replace function public.decline_employment_contract(p_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.employment_contracts;
  v_note text := btrim(coalesce(p_note, ''));
begin
  select * into v_row from public.employment_contracts where id = p_id for update;
  if v_row.id is null or v_row.user_id is distinct from auth.uid() then
    raise exception 'Kontrak tidak ditemukan.' using errcode = '22023';
  end if;
  if v_row.status <> 'disetujui' then
    raise exception 'Kontrak ini tidak sedang menunggu tanda tangan Anda.' using errcode = '22023';
  end if;
  if char_length(v_note) not between 5 and 500 then
    raise exception 'Tulis bagian yang perlu diperbaiki, minimal 5 karakter.' using errcode = '22023';
  end if;
  update public.employment_contracts set status = 'ditolak', employee_note = v_note where id = p_id;
end;
$$;

create or replace function public.seal_employment_contract(
  p_id uuid,
  p_path text,
  p_mime text,
  p_size integer,
  p_meterai_serial text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_row public.employment_contracts;
  v_serial text := upper(btrim(coalesce(p_meterai_serial, '')));
  v_document uuid;
begin
  if v_user is null or not private.is_hr() then
    raise exception 'Akun ini tidak bisa menyimpan kontrak bermeterai.' using errcode = '42501';
  end if;
  select * into v_row from public.employment_contracts where id = p_id for update;
  if v_row.id is null then
    raise exception 'Kontrak tidak ditemukan.' using errcode = '22023';
  end if;
  if v_row.status <> 'ditandatangani' then
    raise exception 'Kontrak harus ditandatangani karyawan dulu.' using errcode = '22023';
  end if;
  if char_length(v_serial) not between 5 and 60 then
    raise exception 'Isi nomor seri meterai.' using errcode = '22023';
  end if;
  if p_mime is distinct from 'application/pdf' or coalesce(p_size, 0) not between 1 and 5242880 then
    raise exception 'Kontrak bermeterai harus PDF maksimal 5 MB.' using errcode = '22023';
  end if;
  if p_path is null or p_path not like v_row.user_id::text || '/%'
     or not exists (select 1 from storage.objects o where o.bucket_id = 'employee-documents' and o.name = p_path) then
    raise exception 'Unggah PDF kontrak bermeterai dulu.' using errcode = '22023';
  end if;
  insert into public.employee_documents (
    user_id, kind, document_number, issued_on, expires_on, path, mime_type, size_bytes, created_by
  ) values (
    v_row.user_id, 'kontrak_kerja', v_row.number, v_row.starts_on, v_row.ends_on, p_path, p_mime, p_size, v_user
  ) returning id into v_document;
  update public.employment_contracts
  set status = 'terjadwal', meterai_serial = v_serial, document_id = v_document, sealed_by = v_user,
      sealed_at = now()
  where id = p_id;
  if v_row.starts_on <= private.today_wib() then
    perform private.apply_employment_contract(p_id);
    return 'berlaku';
  end if;
  return 'terjadwal';
end;
$$;

create or replace function public.employment_contract_details(p_ids uuid[])
returns table (
  id uuid,
  number text,
  user_id uuid,
  full_name text,
  nip text,
  birth_place text,
  birth_date date,
  address text,
  employment_status public.employment_status,
  position_name text,
  work_location_name text,
  starts_on date,
  ends_on date,
  base_salary bigint,
  fixed_allowance bigint,
  title text,
  clauses jsonb,
  extra_terms text,
  status public.employment_contract_status,
  submitted_by_name text,
  company_stamp jsonb,
  employee_stamp jsonb,
  meterai_serial text,
  document_id uuid
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.number, c.user_id, coalesce(nullif(p.full_name, ''), p.email), e.nip,
    ep.birth_place, ep.birth_date, coalesce(ep.domicile_address, ep.address),
    c.employment_status, c.position_name, c.work_location_name, c.starts_on, c.ends_on,
    c.base_salary, c.fixed_allowance, c.title, c.clauses, c.extra_terms, c.status, sp.full_name,
    (
      select jsonb_build_object('signer_name', s.signer_name, 'signer_role', s.signer_role,
        'signed_at', s.signed_at, 'verify_code', s.verify_code)
      from public.approval_stamps s
      where s.doc_type = 'kontrak_kerja' and s.doc_id = c.id and s.decision = 'disetujui'
        and s.signer_id <> c.user_id
      order by s.signed_at desc
      limit 1
    ),
    (
      select jsonb_build_object('signer_name', s.signer_name, 'signer_role', s.signer_role,
        'signed_at', s.signed_at, 'verify_code', s.verify_code)
      from public.approval_stamps s
      where s.id = c.employee_stamp_id
    ),
    c.meterai_serial, c.document_id
  from public.employment_contracts c
  join public.profiles p on p.id = c.user_id
  left join public.employee_profiles e on e.user_id = c.user_id
  left join public.employee_personal ep on ep.user_id = c.user_id
  left join public.profiles sp on sp.id = c.submitted_by
  where c.id = any (p_ids)
    and (
      private.reads_contracts()
      or (
        c.user_id = (select auth.uid())
        and c.status in ('disetujui', 'ditandatangani', 'terjadwal', 'berlaku', 'diganti')
      )
      or exists (
        select 1 from public.approval_tasks t
        where t.doc_type = 'kontrak_kerja' and t.doc_id = c.id and (select auth.uid()) = any (t.assignee_ids)
      )
    )
$$;

create or replace function public.contract_candidates()
returns table (
  user_id uuid,
  full_name text,
  nip text,
  position_title text,
  location_name text,
  employment_status public.employment_status,
  joined_on date,
  ends_on date
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.user_id, coalesce(nullif(p.full_name, ''), p.email), e.nip,
    (select pos.title from public.positions pos where pos.id = private.primary_position(e.user_id)),
    w.name, e.employment_status, e.joined_on, e.ends_on
  from public.employee_profiles e
  join public.profiles p on p.id = e.user_id and p.is_active and p.deleted_at is null
  left join public.work_locations w on w.id = e.work_location_id
  where private.is_hr()
    and not exists (
      select 1 from public.user_roles r where r.user_id = e.user_id and r.role in ('owner', 'cms', 'agen')
    )
  order by 2
$$;

create or replace function public.employment_end_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_days integer;
  v_count integer;
begin
  select contract_reminder_days into v_days from public.hr_settings where id;
  v_days := coalesce(v_days, 30);
  insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
  select r.user_id, 'kontrak_karyawan_berakhir',
    case e.employment_status
      when 'percobaan' then 'Masa percobaan ' || p.full_name || ' berakhir ' || to_char(e.ends_on, 'DD-MM-YYYY')
      when 'magang' then 'Magang ' || p.full_name || ' berakhir ' || to_char(e.ends_on, 'DD-MM-YYYY')
      else 'Kontrak ' || p.full_name || ' berakhir ' || to_char(e.ends_on, 'DD-MM-YYYY')
    end,
    'Putuskan perpanjangan, pengangkatan, atau akhir kerja.',
    '/portal/kontrak?karyawan=' || e.user_id,
    'kontrak:' || e.user_id || ':' || to_char(e.ends_on, 'YYYY-MM-DD')
  from public.employee_profiles e
  join public.profiles p on p.id = e.user_id and p.is_active and p.deleted_at is null
  cross join lateral (
    select distinct ur.user_id
    from public.user_roles ur
    join public.profiles rp on rp.id = ur.user_id and rp.is_active and rp.deleted_at is null
    where ur.role in ('owner', 'hr_manager') and ur.user_id <> e.user_id
  ) r
  where e.ends_on is not null and e.ends_on between v_today and v_today + v_days
    and not exists (
      select 1 from public.employment_contracts c
      where c.user_id = e.user_id
        and c.status in ('menunggu', 'disetujui', 'ditandatangani', 'terjadwal')
    )
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function private.document_content(p_doc_type public.approval_doc_type, p_doc_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case p_doc_type
    when 'absen_luar_lokasi' then (
      select jsonb_build_object(
        'id', e.id, 'user_id', e.user_id, 'work_date', e.work_date, 'kind', e.kind,
        'requested_at', to_char(e.requested_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'lat', e.lat, 'lng', e.lng, 'nearest_location_id', e.nearest_location_id,
        'nearest_distance_m', e.nearest_distance_m, 'reason', e.reason, 'photo_path', e.photo_path
      )::text
      from public.attendance_exceptions e where e.id = p_doc_id
    )
    when 'koreksi_absen' then (
      select jsonb_build_object(
        'id', c.id, 'user_id', c.user_id, 'record_id', c.record_id, 'work_date', c.work_date,
        'clock_out_at', to_char(c.clock_out_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'reason', c.reason
      )::text
      from public.attendance_corrections c where c.id = p_doc_id
    )
    when 'spr' then coalesce(
      (select r.superseded_content from public.spr_requests r where r.id = p_doc_id),
      private.spr_content(p_doc_id)
    )
    when 'ppjb' then coalesce(
      (select r.superseded_content from public.ppjb_requests r where r.id = p_doc_id),
      private.ppjb_content(p_doc_id)
    )
    when 'pembatalan' then private.cancellation_content(p_doc_id)
    when 'pindah_unit' then private.transfer_content(p_doc_id)
    when 'diskon' then private.discount_content(p_doc_id)
    when 'alih_nama' then private.buyer_transfer_content(p_doc_id)
    when 'analisa_konsumen' then private.consumer_analysis_content(p_doc_id)
    when 'daftar_harga' then private.price_list_content(p_doc_id)
    when 'kontrak_kerja' then private.employment_contract_content(p_doc_id)
  end
$$;

create or replace function public.verify_approval(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_stamp public.approval_stamps;
  v_subject text;
  v_label text;
  v_superseded boolean := false;
begin
  if p_code is null or p_code !~ '^[0-9a-f]{64}$' then
    return null;
  end if;
  select * into v_stamp from public.approval_stamps where verify_code = p_code;
  if v_stamp.id is null then
    return null;
  end if;
  select full_name into v_subject from public.profiles where id = v_stamp.subject_user_id;
  if v_stamp.doc_type = 'absen_luar_lokasi' then
    select case e.kind when 'masuk' then 'Clock in' else 'Clock out' end
      || ' di luar lokasi, ' || to_char(e.work_date, 'DD-MM-YYYY')
    into v_label
    from public.attendance_exceptions e where e.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'koreksi_absen' then
    select 'Koreksi jam pulang, ' || to_char(c.work_date, 'DD-MM-YYYY')
    into v_label
    from public.attendance_corrections c where c.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'spr' then
    select 'Surat Pemesanan Rumah ' || coalesce(r.superseded_number, d.spr_number, d.code) || ', unit ' || u.code,
      r.superseded_at is not null
    into v_label, v_superseded
    from public.spr_requests r
    join public.deals d on d.id = r.deal_id
    join public.units u on u.id = d.unit_id
    where r.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'ppjb' then
    select 'Perjanjian Pengikatan Jual Beli ' || coalesce(r.superseded_number, d.ppjb_number, d.code) || ', unit ' || u.code,
      r.superseded_at is not null
    into v_label, v_superseded
    from public.ppjb_requests r
    join public.deals d on d.id = r.deal_id
    join public.units u on u.id = d.unit_id
    where r.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'pembatalan' then
    select 'Pembatalan booking ' || d.code || ', unit ' || u.code
    into v_label
    from public.cancellation_requests r
    join public.deals d on d.id = r.deal_id
    join public.units u on u.id = d.unit_id
    where r.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'pindah_unit' then
    select 'Pindah unit ' || d.code || ' dari ' || u.code || ' ke ' || nu.code
    into v_label
    from public.transfer_requests r
    join public.deals d on d.id = r.deal_id
    join public.units u on u.id = r.old_unit_id
    join public.units nu on nu.id = r.new_unit_id
    where r.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'diskon' then
    select 'Diskon booking ' || d.code || ', unit ' || u.code
    into v_label
    from public.discount_requests r
    join public.deals d on d.id = r.deal_id
    join public.units u on u.id = d.unit_id
    where r.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'alih_nama' then
    select 'Alih nama booking ' || d.code || ', unit ' || u.code || ', dari '
      || coalesce(r.old_buyer ->> 'full_name', '-') || ' ke ' || r.full_name
    into v_label
    from public.buyer_transfer_requests r
    join public.deals d on d.id = r.deal_id
    join public.units u on u.id = d.unit_id
    where r.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'analisa_konsumen' then
    select 'Analisa konsumen ' || a.number || ', ' || a.full_name
    into v_label
    from public.consumer_analyses a
    where a.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'daftar_harga' then
    select 'Daftar harga ' || p.name || ' versi ' || l.version || ', ' || l.name
    into v_label
    from public.price_lists l
    join public.projects p on p.id = l.project_id
    where l.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'kontrak_kerja' then
    select c.title || ' ' || c.number
    into v_label
    from public.employment_contracts c
    where c.id = v_stamp.doc_id;
  end if;
  return jsonb_build_object(
    'doc_type', v_stamp.doc_type,
    'document', coalesce(v_label, 'Dokumen tidak ditemukan'),
    'subject', v_subject,
    'decision', v_stamp.decision,
    'signer_name', v_stamp.signer_name,
    'signer_role', v_stamp.signer_role,
    'signed_at', v_stamp.signed_at,
    'method', v_stamp.method,
    'superseded', coalesce(v_superseded, false),
    'matches', coalesce(
      private.sha256_hex(private.document_content(v_stamp.doc_type, v_stamp.doc_id)) = v_stamp.content_hash,
      false
    )
  );
end;
$$;

revoke all on function private.reads_contracts() from public, anon;
grant execute on function private.reads_contracts() to authenticated;
revoke all on function private.contract_number() from public, anon, authenticated;
revoke all on function private.valid_clauses(jsonb) from public, anon, authenticated;
revoke all on function private.employment_contract_content(uuid) from public, anon, authenticated;
revoke all on function private.apply_employment_contract(uuid) from public, anon, authenticated;
revoke all on function public.save_contract_template(public.employment_status, text, jsonb) from public, anon;
grant execute on function public.save_contract_template(public.employment_status, text, jsonb) to authenticated;
revoke all on function public.save_employment_contract(uuid, public.employment_status, text, date, bigint, uuid, text, date, bigint, text, text)
  from public, anon;
grant execute on function public.save_employment_contract(uuid, public.employment_status, text, date, bigint, uuid, text, date, bigint, text, text)
  to authenticated;
revoke all on function public.submit_employment_contract(uuid) from public, anon;
grant execute on function public.submit_employment_contract(uuid) to authenticated;
revoke all on function public.cancel_employment_contract(uuid, text) from public, anon;
grant execute on function public.cancel_employment_contract(uuid, text) to authenticated;
revoke all on function public.decline_employment_contract(uuid, text) from public, anon;
grant execute on function public.decline_employment_contract(uuid, text) to authenticated;
revoke all on function public.seal_employment_contract(uuid, text, text, integer, text) from public, anon;
grant execute on function public.seal_employment_contract(uuid, text, text, integer, text) to authenticated;
revoke all on function public.employment_contract_details(uuid[]) from public, anon;
grant execute on function public.employment_contract_details(uuid[]) to authenticated;
revoke all on function public.contract_candidates() from public, anon;
grant execute on function public.contract_candidates() to authenticated;
revoke all on function public.apply_due_employment_contracts() from public, anon, authenticated;
grant execute on function public.apply_due_employment_contracts() to service_role;
revoke all on function public.decide_employment_contract(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text)
  from public, anon, authenticated;
grant execute on function public.decide_employment_contract(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text)
  to service_role;
revoke all on function public.sign_employment_contract(uuid, uuid, text, numeric, numeric, public.signature_method, text)
  from public, anon, authenticated;
grant execute on function public.sign_employment_contract(uuid, uuid, text, numeric, numeric, public.signature_method, text)
  to service_role;
revoke all on function public.employment_end_reminders() from public, anon, authenticated;
grant execute on function public.employment_end_reminders() to service_role;

select cron.schedule('employment-contracts-apply', '10 17 * * *', $$select public.apply_due_employment_contracts()$$);

alter publication supabase_realtime add table public.employment_contracts;
alter publication supabase_realtime add table public.employment_contract_templates;
