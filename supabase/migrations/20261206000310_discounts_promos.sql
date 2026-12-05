alter table public.sales_settings
  add column discount_max_marketing numeric(5, 2) check (discount_max_marketing is null or discount_max_marketing between 0 and 100),
  add column discount_max_manager numeric(5, 2) check (discount_max_manager is null or discount_max_manager between 0 and 100);
grant update (discount_max_marketing, discount_max_manager) on public.sales_settings to authenticated;

create table public.sales_promos (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  kind text not null check (kind in ('nominal', 'persen')),
  amount bigint check (amount is null or amount > 0),
  percent numeric(5, 2) check (percent is null or percent between 0.01 and 100),
  project_id uuid references public.projects (id),
  starts_on date not null,
  ends_on date not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  constraint sales_promos_period check (ends_on >= starts_on),
  constraint sales_promos_value check (
    (kind = 'nominal' and amount is not null and percent is null)
    or (kind = 'persen' and percent is not null and amount is null)
  )
);

create table public.discount_requests (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals (id) on delete cascade,
  requested_by uuid not null references public.profiles (id),
  promo_id uuid references public.sales_promos (id),
  amount bigint not null check (amount > 0),
  reason text check (reason is null or char_length(reason) <= 500),
  status public.request_status not null default 'menunggu',
  auto_approved boolean not null default false,
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index discount_requests_open on public.discount_requests (deal_id) where status = 'menunggu';

create trigger set_updated_at before update on public.sales_promos
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.discount_requests
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.sales_promos
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.discount_requests
  for each row execute function private.audit_row();

alter table public.sales_promos enable row level security;
alter table public.discount_requests enable row level security;
revoke all on public.sales_promos, public.discount_requests from anon, authenticated;
grant select on public.sales_promos, public.discount_requests to authenticated;
grant insert, update on public.sales_promos to authenticated;
grant all on public.sales_promos, public.discount_requests to service_role;

create policy "promo: dibaca tim penjualan dan keuangan"
  on public.sales_promos for select to authenticated
  using (
    private.has_role('owner', 'admin', 'direktur', 'general_manager', 'marketing_manager', 'marketing_supervisor',
      'marketing_admin', 'marketing', 'kpr_officer', 'finance', 'finance_manager')
  );
create policy "promo: ditambah owner"
  on public.sales_promos for insert to authenticated
  with check (private.has_role('owner', 'admin'));
create policy "promo: diubah owner"
  on public.sales_promos for update to authenticated
  using (private.has_role('owner', 'admin'))
  with check (private.has_role('owner', 'admin'));
create policy "diskon: mengikuti akses booking atau penyetuju"
  on public.discount_requests for select to authenticated
  using (
    exists (select 1 from public.deals d where d.id = discount_requests.deal_id)
    or exists (
      select 1 from public.approval_tasks t
      where t.doc_type = 'diskon' and t.doc_id = discount_requests.id
        and (select auth.uid()) = any (t.assignee_ids)
    )
  );

insert into public.approval_settings (doc_type) values ('diskon') on conflict do nothing;
insert into public.approval_flow_steps (doc_type, step_order, kind, label)
values ('diskon', 1, 'atasan', 'Atasan marketing')
on conflict do nothing;

create or replace function private.discount_content(p_request uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'request_id', r.id, 'deal_code', d.code, 'unit', u.code, 'list_price', d.list_price,
    'amount', r.amount, 'promo_id', r.promo_id, 'reason', r.reason
  )::text
  from public.discount_requests r
  join public.deals d on d.id = r.deal_id
  join public.units u on u.id = d.unit_id
  where r.id = p_request
$$;

create or replace function private.apply_discount(p_request uuid, p_actor uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.discount_requests%rowtype;
  v_deal public.deals%rowtype;
begin
  select * into v_request from public.discount_requests where id = p_request for update;
  select * into v_deal from public.deals where id = v_request.deal_id for update;
  if v_deal.status <> 'booking' or v_deal.spr_status not in ('draf', 'ditolak')
     or exists (select 1 from public.payment_schedules ps where ps.deal_id = v_deal.id) then
    raise exception 'Diskon hanya bisa diberikan sebelum SPR disetujui dan jadwal bayar dibuat.' using errcode = '22023';
  end if;
  if v_deal.discount + v_request.amount >= v_deal.list_price then
    raise exception 'Diskon tidak boleh menyamai atau melebihi harga.' using errcode = '22023';
  end if;
  update public.deals
  set discount = discount + v_request.amount, final_price = list_price - (discount + v_request.amount)
  where id = v_deal.id;
  insert into public.lead_activities (lead_id, actor_id, type, body, meta)
  values (
    v_deal.lead_id, p_actor, 'sistem',
    'Diskon Rp' || replace(to_char(v_request.amount, 'FM999,999,999,999'), ',', '.') || ' untuk ' || v_deal.code || '.',
    jsonb_build_object('deal_id', v_deal.id, 'discount_request_id', p_request)
  );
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
    when 'spr' then private.spr_content(p_doc_id)
    when 'ppjb' then private.ppjb_content(p_doc_id)
    when 'pembatalan' then private.cancellation_content(p_doc_id)
    when 'pindah_unit' then private.transfer_content(p_doc_id)
    when 'diskon' then private.discount_content(p_doc_id)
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
    select 'Surat Pemesanan Rumah ' || coalesce(d.spr_number, d.code) || ', unit ' || u.code
    into v_label
    from public.spr_requests r
    join public.deals d on d.id = r.deal_id
    join public.units u on u.id = d.unit_id
    where r.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'ppjb' then
    select 'Perjanjian Pengikatan Jual Beli ' || coalesce(d.ppjb_number, d.code) || ', unit ' || u.code
    into v_label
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
    'matches', coalesce(
      private.sha256_hex(private.document_content(v_stamp.doc_type, v_stamp.doc_id)) = v_stamp.content_hash,
      false
    )
  );
end;
$$;



create or replace function public.request_discount(
  p_deal uuid,
  p_amount bigint default null,
  p_reason text default null,
  p_promo uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_deal public.deals%rowtype;
  v_promo public.sales_promos%rowtype;
  v_settings public.sales_settings%rowtype;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_amount bigint;
  v_percent numeric;
  v_limit numeric;
  v_auto boolean := false;
  v_request uuid;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  select * into v_deal from public.deals where id = p_deal for update;
  if v_deal.id is null or not (
    v_deal.marketing_id = v_user or private.has_role('owner', 'admin', 'marketing_manager')
  ) then
    raise exception 'Booking tidak ditemukan atau bukan milik Anda.' using errcode = '42501';
  end if;
  if v_deal.status <> 'booking' or v_deal.spr_status not in ('draf', 'ditolak')
     or exists (select 1 from public.payment_schedules ps where ps.deal_id = p_deal) then
    raise exception 'Diskon hanya bisa diberikan sebelum SPR disetujui dan jadwal bayar dibuat.' using errcode = '22023';
  end if;
  if p_promo is not null then
    select * into v_promo from public.sales_promos where id = p_promo;
    if v_promo.id is null or not v_promo.is_active or v_today not between v_promo.starts_on and v_promo.ends_on
       or (v_promo.project_id is not null and v_promo.project_id <> v_deal.project_id) then
      raise exception 'Promo tidak berlaku untuk booking ini.' using errcode = '22023';
    end if;
    if exists (
      select 1 from public.discount_requests r
      where r.deal_id = p_deal and r.promo_id = p_promo and r.status = 'disetujui'
    ) then
      raise exception 'Promo ini sudah dipakai di booking ini.' using errcode = '22023';
    end if;
    v_amount := case when v_promo.kind = 'nominal' then v_promo.amount
      else round(v_deal.list_price * v_promo.percent / 100.0) end;
    v_auto := true;
  else
    v_amount := p_amount;
    if v_amount is null or v_amount <= 0 then
      raise exception 'Isi nominal diskon.' using errcode = '22023';
    end if;
    if v_reason is null or char_length(v_reason) < 10 then
      raise exception 'Tulis alasan diskon, minimal 10 huruf.' using errcode = '22023';
    end if;
  end if;
  if v_deal.discount + v_amount >= v_deal.list_price then
    raise exception 'Diskon tidak boleh menyamai atau melebihi harga.' using errcode = '22023';
  end if;
  if not v_auto then
    select * into v_settings from public.sales_settings where id;
    v_percent := (v_deal.discount + v_amount) * 100.0 / v_deal.list_price;
    v_limit := case
      when private.has_role('owner') then 100
      when private.has_role('admin', 'marketing_manager') then v_settings.discount_max_manager
      else v_settings.discount_max_marketing
    end;
    v_auto := v_limit is not null and v_percent <= v_limit;
  end if;
  insert into public.discount_requests (deal_id, requested_by, promo_id, amount, reason, auto_approved)
  values (p_deal, v_user, p_promo, v_amount, v_reason, v_auto)
  returning id into v_request;
  if v_auto then
    perform private.apply_discount(v_request, v_user);
    update public.discount_requests
    set status = 'disetujui', decided_by = v_user, decided_at = now()
    where id = v_request;
  else
    perform private.approval_advance('diskon', v_request, v_user, v_amount);
  end if;
  return jsonb_build_object('request_id', v_request, 'applied', v_auto, 'amount', v_amount);
exception
  when unique_violation then
    raise exception 'Diskon booking ini masih menunggu persetujuan.' using errcode = '22023';
end;
$$;

create or replace function public.decide_discount(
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
  v_request public.discount_requests;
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

  select * into v_request from public.discount_requests where id = p_id for update;
  if v_request.id is null then
    raise exception 'Pengajuan tidak ditemukan.' using errcode = '22023';
  end if;
  if v_request.status <> 'menunggu' then
    raise exception 'Pengajuan ini sudah diputuskan.' using errcode = '22023';
  end if;
  if v_request.requested_by = p_actor then
    raise exception 'Pengajuan sendiri tidak bisa diputuskan sendiri.' using errcode = '42501';
  end if;

  select exists (
    select 1 from public.user_roles r where r.user_id = p_actor and r.role = 'owner'
  ) and private.person_active(p_actor) into v_is_owner;

  v_task := private.approval_current_task('diskon', p_id);
  if v_task.id is null then
    perform private.approval_advance('diskon', p_id, v_request.requested_by, v_request.amount);
    v_task := private.approval_current_task('diskon', p_id);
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

  v_hash := private.sha256_hex(private.document_content('diskon', p_id));
  v_code := private.sha256_hex(
    v_hash || '|' || p_actor::text || '|'
      || to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
  insert into public.approval_stamps (
    doc_type, doc_id, subject_user_id, decision, signer_id, signer_name, signer_role, signed_at,
    user_agent, lat, lng, note, content_hash, verify_code, method, credential_id
  ) values (
    'diskon', p_id, v_request.requested_by, p_decision, p_actor,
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
    v_next := private.approval_advance('diskon', p_id, v_request.requested_by, v_request.amount);
    if v_next is not null then
      return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', false);
    end if;
  end if;

  if p_decision = 'disetujui' then
    perform private.apply_discount(p_id, p_actor);
  end if;
  update public.discount_requests
  set status = p_decision::text::public.request_status, decided_by = p_actor, decided_at = v_now,
      decision_note = v_note
  where id = p_id;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Dokumen sudah diputuskan'
  where doc_type = 'diskon' and doc_id = p_id and status = 'menunggu';

  return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', true);
end;
$$;

create or replace function public.discount_request_details(p_ids uuid[])
returns table (
  id uuid,
  deal_id uuid,
  deal_code text,
  unit_code text,
  project_name text,
  buyer_name text,
  list_price bigint,
  current_discount bigint,
  amount bigint,
  reason text,
  requested_by_name text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, d.id, d.code, u.code, p.name, l.full_name, d.list_price, d.discount, r.amount, r.reason,
    m.full_name, r.created_at
  from public.discount_requests r
  join public.deals d on d.id = r.deal_id
  join public.units u on u.id = d.unit_id
  join public.projects p on p.id = d.project_id
  join public.leads l on l.id = d.lead_id
  left join public.profiles m on m.id = r.requested_by
  where r.id = any (p_ids)
    and (
      private.has_role('owner')
      or r.requested_by = (select auth.uid())
      or exists (
        select 1 from public.approval_tasks t
        where t.doc_type = 'diskon' and t.doc_id = r.id and (select auth.uid()) = any (t.assignee_ids)
      )
    )
$$;

revoke execute on function private.discount_content(uuid) from public, anon, authenticated;
revoke all on function private.apply_discount(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.discount_request_details(uuid[]) from public, anon;
grant execute on function public.discount_request_details(uuid[]) to authenticated;
revoke execute on function public.request_discount(uuid, bigint, text, uuid) from public, anon;
grant execute on function public.request_discount(uuid, bigint, text, uuid) to authenticated;
revoke all on function public.decide_discount(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) from public, anon, authenticated;
grant execute on function public.decide_discount(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) to service_role;

do $$
declare
  v_table text;
begin
  foreach v_table in array array['sales_promos', 'discount_requests'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end;
$$;