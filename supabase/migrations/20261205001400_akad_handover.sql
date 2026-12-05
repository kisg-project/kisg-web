create sequence public.bast_number_seq;

alter table public.deals
  add column akad_date date,
  add column ajb_number text check (ajb_number is null or char_length(ajb_number) between 2 and 60),
  add column ajb_date date,
  add column ppat_name text check (ppat_name is null or char_length(ppat_name) between 2 and 120),
  add column ajb_path text,
  add column akad_recorded_at timestamptz,
  add column akad_recorded_by uuid references public.profiles (id),
  add column handover_date date,
  add column bast_number text unique,
  add column bast_keys smallint check (bast_keys is null or bast_keys between 1 and 50),
  add column bast_meter_electric text check (bast_meter_electric is null or char_length(bast_meter_electric) <= 40),
  add column bast_meter_water text check (bast_meter_water is null or char_length(bast_meter_water) <= 40),
  add column bast_note text check (bast_note is null or char_length(bast_note) <= 500),
  add column bast_signed_path text,
  add column handover_recorded_at timestamptz,
  add column handover_recorded_by uuid references public.profiles (id);

create or replace function public.record_akad(
  p_deal uuid,
  p_akad_date date,
  p_ajb_number text,
  p_ajb_date date,
  p_ppat_name text,
  p_path text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_deal public.deals%rowtype;
  v_lead public.leads%rowtype;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  if v_user is null or not private.has_role('owner', 'admin', 'marketing_manager', 'finance', 'finance_manager') then
    raise exception 'Hanya owner, manajer marketing, atau keuangan yang bisa mencatat akad.' using errcode = '42501';
  end if;
  select * into v_deal from public.deals where id = p_deal for update;
  if v_deal.id is null then
    raise exception 'Booking tidak ditemukan.' using errcode = '22023';
  end if;
  if v_deal.status <> 'ppjb' or v_deal.ppjb_status <> 'ditandatangani' then
    raise exception 'Akad dicatat setelah PPJB bertanda tangan dan bermeterai.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.payment_schedules ps where ps.deal_id = p_deal) then
    raise exception 'Booking ini belum punya jadwal bayar.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.payment_schedules ps
    where ps.deal_id = p_deal and ps.kind <> 'pencairan_kpr' and ps.status <> 'lunas'
  ) then
    raise exception 'Masih ada tagihan konsumen yang belum lunas.' using errcode = '22023';
  end if;
  if v_deal.payment_method = 'kpr' and not exists (
    select 1 from public.kpr_applications a
    where a.deal_id = p_deal and a.stage in ('akad_kredit', 'pencairan', 'selesai')
  ) then
    raise exception 'Catat akad kredit di proses KPR dulu.' using errcode = '22023';
  end if;
  if p_akad_date is null or p_akad_date > v_today or p_ajb_date is null or p_ajb_date > v_today then
    raise exception 'Isi tanggal akad dan tanggal AJB, tidak boleh di masa depan.' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_ajb_number, ''))) < 2 then
    raise exception 'Isi nomor akta AJB.' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_ppat_name, ''))) < 2 then
    raise exception 'Isi nama notaris atau PPAT.' using errcode = '22023';
  end if;
  if p_path is not null and (
    split_part(p_path, '/', 1) <> p_deal::text or p_path not like '%/ajb-%'
    or not exists (select 1 from storage.objects o where o.bucket_id = 'sales-documents' and o.name = p_path)
  ) then
    raise exception 'Scan akta AJB tidak dikenal. Unggah ulang.' using errcode = '22023';
  end if;
  update public.deals
  set status = 'akad', akad_date = p_akad_date, ajb_number = btrim(p_ajb_number), ajb_date = p_ajb_date,
      ppat_name = btrim(p_ppat_name), ajb_path = coalesce(p_path, ajb_path),
      akad_recorded_at = now(), akad_recorded_by = v_user
  where id = p_deal;
  update public.units set status = 'terjual' where id = v_deal.unit_id;
  select * into v_lead from public.leads where id = v_deal.lead_id for update;
  if v_lead.stage is distinct from 'akad' then
    update public.leads set stage = 'akad' where id = v_lead.id;
    insert into public.lead_activities (lead_id, actor_id, type, body, meta)
    values (
      v_lead.id, v_user, 'perubahan_tahap', 'Akad jual beli tercatat.',
      jsonb_build_object('from', v_lead.stage, 'to', 'akad')
    );
  end if;
  insert into public.lead_activities (lead_id, actor_id, type, body, meta)
  values (
    v_deal.lead_id, v_user, 'dokumen', 'AJB ' || btrim(p_ajb_number) || ' di ' || btrim(p_ppat_name) || '.',
    jsonb_build_object('deal_id', p_deal, 'ajb_date', p_ajb_date)
  );
end;
$$;

create or replace function public.record_handover(
  p_deal uuid,
  p_date date,
  p_keys smallint,
  p_meter_electric text default null,
  p_meter_water text default null,
  p_note text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_deal public.deals%rowtype;
  v_number text;
begin
  if v_user is null or not private.has_role('owner', 'admin', 'marketing_manager') then
    raise exception 'Hanya owner atau manajer marketing yang bisa mencatat serah terima.' using errcode = '42501';
  end if;
  select * into v_deal from public.deals where id = p_deal for update;
  if v_deal.id is null then
    raise exception 'Booking tidak ditemukan.' using errcode = '22023';
  end if;
  if v_deal.status <> 'akad' then
    raise exception 'Serah terima kunci dicatat setelah akad.' using errcode = '22023';
  end if;
  if p_date is null or p_date < v_deal.akad_date or p_date > (now() at time zone 'Asia/Jakarta')::date then
    raise exception 'Tanggal serah terima antara tanggal akad dan hari ini.' using errcode = '22023';
  end if;
  if p_keys is null or p_keys < 1 or p_keys > 50 then
    raise exception 'Isi jumlah kunci, 1 sampai 50.' using errcode = '22023';
  end if;
  v_number := coalesce(
    v_deal.bast_number,
    'BAST/KIS/' || to_char(now() at time zone 'Asia/Jakarta', 'YYYY/MM') || '/' || lpad(nextval('public.bast_number_seq')::text, 4, '0')
  );
  update public.deals
  set status = 'serah_terima', handover_date = p_date, bast_number = v_number, bast_keys = p_keys,
      bast_meter_electric = nullif(btrim(coalesce(p_meter_electric, '')), ''),
      bast_meter_water = nullif(btrim(coalesce(p_meter_water, '')), ''),
      bast_note = nullif(btrim(coalesce(p_note, '')), ''),
      handover_recorded_at = now(), handover_recorded_by = v_user
  where id = p_deal;
  insert into public.lead_activities (lead_id, actor_id, type, body, meta)
  values (
    v_deal.lead_id, v_user, 'dokumen', 'Serah terima kunci ' || v_number || '.',
    jsonb_build_object('deal_id', p_deal, 'handover_date', p_date)
  );
  return v_number;
end;
$$;

create or replace function public.record_bast_signed(p_deal uuid, p_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deal public.deals%rowtype;
begin
  if auth.uid() is null or not private.has_role('owner', 'admin', 'marketing_manager', 'finance') then
    raise exception 'Akun ini tidak bisa mengunggah BAST.' using errcode = '42501';
  end if;
  select * into v_deal from public.deals where id = p_deal for update;
  if v_deal.id is null or v_deal.status <> 'serah_terima' then
    raise exception 'BAST diunggah setelah serah terima dicatat.' using errcode = '22023';
  end if;
  if p_path is null or split_part(p_path, '/', 1) <> p_deal::text or p_path not like '%/bast-%'
     or not exists (select 1 from storage.objects o where o.bucket_id = 'sales-documents' and o.name = p_path) then
    raise exception 'Unggah PDF BAST bertanda tangan dulu.' using errcode = '22023';
  end if;
  update public.deals set bast_signed_path = p_path where id = p_deal;
end;
$$;

revoke execute on function public.record_akad(uuid, date, text, date, text, text) from public, anon;
grant execute on function public.record_akad(uuid, date, text, date, text, text) to authenticated;
revoke execute on function public.record_handover(uuid, date, smallint, text, text, text) from public, anon;
grant execute on function public.record_handover(uuid, date, smallint, text, text, text) to authenticated;
revoke execute on function public.record_bast_signed(uuid, text) from public, anon;
grant execute on function public.record_bast_signed(uuid, text) to authenticated;