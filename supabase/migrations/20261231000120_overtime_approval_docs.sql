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
    when 'mutasi_karyawan' then private.employment_change_content(p_doc_id)
    when 'surat_peringatan' then private.warning_letter_content(p_doc_id)
    when 'pelatihan' then private.training_request_content(p_doc_id)
    when 'surat_hr' then private.hr_letter_content(p_doc_id)
    when 'cuti' then private.leave_content(p_doc_id)
    when 'lembur' then private.overtime_content(p_doc_id)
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
  elsif v_stamp.doc_type = 'mutasi_karyawan' then
    select 'Surat keputusan ' || case m.kind
        when 'promosi' then 'promosi'
        when 'demosi' then 'demosi'
        when 'penyesuaian_gaji' then 'penyesuaian gaji'
        else 'mutasi'
      end || ' ' || m.number
    into v_label
    from public.employment_changes m
    where m.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'surat_peringatan' then
    select case when v_stamp.signer_id = w.user_id then 'Tanda terima ' else '' end
      || 'Surat peringatan ' || upper(w.level::text) || ' ' || w.number
      || case when w.status = 'dicabut' then ', sudah dicabut' else '' end
    into v_label
    from public.warning_letters w
    where w.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'pelatihan' then
    select 'Pengajuan pelatihan ' || r.number || ', ' || r.title
    into v_label
    from public.training_requests r
    where r.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'surat_hr' then
    select l.type_name || ' ' || l.number
    into v_label
    from public.hr_letters l
    where l.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'cuti' then
    select r.type_name || ' ' || r.number || ', ' || to_char(r.starts_on, 'DD-MM-YYYY')
      || case when r.ends_on > r.starts_on then ' sampai ' || to_char(r.ends_on, 'DD-MM-YYYY') else '' end
      || case when r.status = 'dibatalkan' then ', sudah dibatalkan' else '' end
    into v_label
    from public.leave_requests r
    where r.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'lembur' then
    select 'Lembur ' || r.number || ', ' || to_char(r.work_date, 'DD-MM-YYYY') || ' '
      || to_char(r.starts_at at time zone 'Asia/Jakarta', 'HH24.MI') || ' sampai '
      || to_char(r.ends_at at time zone 'Asia/Jakarta', 'HH24.MI')
      || case when r.status = 'dibatalkan' then ', sudah dibatalkan' else '' end
    into v_label
    from public.overtime_requests r
    where r.id = v_stamp.doc_id;
  end if;
  return jsonb_build_object(    'doc_type', v_stamp.doc_type,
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
