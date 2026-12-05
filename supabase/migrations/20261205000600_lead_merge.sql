create table public.lead_merges (
  id uuid primary key default gen_random_uuid(),
  primary_id uuid not null references public.leads (id),
  merged_id uuid not null unique references public.leads (id),
  merged_by uuid references public.profiles (id),
  snapshot jsonb not null,
  created_at timestamptz not null default now()
);
create index lead_merges_primary_idx on public.lead_merges (primary_id);

alter table public.lead_merges enable row level security;
revoke all on public.lead_merges from anon, authenticated;
grant select on public.lead_merges to authenticated;
grant all on public.lead_merges to service_role;

create policy "riwayat gabung lead: owner dan manajer marketing"
  on public.lead_merges for select to authenticated
  using (private.has_role('owner', 'marketing_manager'));

create trigger audit after insert or update or delete on public.lead_merges
  for each row execute function private.audit_row();

create or replace function public.merge_leads(p_primary uuid, p_duplicate uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_primary public.leads%rowtype;
  v_duplicate public.leads%rowtype;
begin
  if not private.has_role('owner', 'marketing_manager') then
    raise exception 'Hanya owner atau manajer marketing yang bisa menggabungkan lead.' using errcode = '42501';
  end if;
  if p_primary = p_duplicate then
    raise exception 'Pilih lead lain untuk digabung.' using errcode = '22023';
  end if;
  select * into v_primary from public.leads where id = p_primary for update;
  select * into v_duplicate from public.leads where id = p_duplicate for update;
  if v_primary.id is null or v_duplicate.id is null
     or v_primary.deleted_at is not null or v_duplicate.deleted_at is not null
     or v_primary.merged_into_id is not null or v_duplicate.merged_into_id is not null then
    raise exception 'Lead tidak ditemukan atau sudah digabung.' using errcode = '22023';
  end if;
  if v_primary.agent_id is not null and v_duplicate.agent_id is not null
     and v_primary.agent_id <> v_duplicate.agent_id then
    raise exception 'Kedua lead diklaim agen berbeda. Batalkan salah satu klaim dulu.' using errcode = '22023';
  end if;

  insert into public.lead_merges (primary_id, merged_id, merged_by, snapshot)
  values (p_primary, p_duplicate, auth.uid(), to_jsonb(v_duplicate));

  update public.lead_activities set lead_id = p_primary where lead_id = p_duplicate;
  update public.lead_appointments set lead_id = p_primary where lead_id = p_duplicate;
  update public.lead_tasks set lead_id = p_primary where lead_id = p_duplicate;
  update public.utm_touchpoints set lead_id = p_primary where lead_id = p_duplicate;
  update public.form_submissions set lead_id = p_primary where lead_id = p_duplicate;
  if v_primary.agent_id is null and v_duplicate.agent_id is not null then
    update public.agent_claims set lead_id = p_primary
    where lead_id = p_duplicate and status in ('aktif', 'closing');
  end if;

  update public.leads
  set email = coalesce(v_primary.email, v_duplicate.email),
      project_id = coalesce(v_primary.project_id, v_duplicate.project_id),
      unit_type_id = coalesce(v_primary.unit_type_id, v_duplicate.unit_type_id),
      agent_id = coalesce(v_primary.agent_id, v_duplicate.agent_id),
      tags = (select array(select distinct unnest(v_primary.tags || v_duplicate.tags))),
      note = nullif(concat_ws(E'\n', v_primary.note, v_duplicate.note), ''),
      consent_pdp_at = coalesce(v_primary.consent_pdp_at, v_duplicate.consent_pdp_at),
      consent_text_version = coalesce(v_primary.consent_text_version, v_duplicate.consent_text_version),
      last_activity_at = greatest(v_primary.last_activity_at, v_duplicate.last_activity_at)
  where id = p_primary;

  update public.leads set merged_into_id = p_primary where id = p_duplicate;

  insert into public.lead_activities (lead_id, actor_id, type, body, meta)
  values (
    p_primary, auth.uid(), 'sistem',
    'Digabung dengan lead ' || v_duplicate.full_name || ' (' || v_duplicate.phone || ').',
    jsonb_build_object('merged_id', p_duplicate, 'merged_phone', v_duplicate.phone)
  );
end;
$$;

create or replace function public.lead_duplicates(p_lead uuid)
returns table (id uuid, full_name text, phone text, email text, stage public.lead_stage, created_at timestamptz, reason text)
language sql
stable
security definer
set search_path = ''
as $$
  with target as (
    select l.* from public.leads l
    where l.id = p_lead and l.deleted_at is null and l.merged_into_id is null
  )
  select o.id, o.full_name, o.phone, o.email, o.stage, o.created_at,
    case
      when o.email is not null and lower(o.email) = lower(t.email) then 'email'
      else 'nama'
    end
  from public.leads o
  cross join target t
  where private.has_role('owner', 'marketing_manager')
    and o.id <> t.id and o.deleted_at is null and o.merged_into_id is null
    and (
      (t.email is not null and lower(o.email) = lower(t.email))
      or lower(regexp_replace(o.full_name, '\s+', ' ', 'g')) = lower(regexp_replace(t.full_name, '\s+', ' ', 'g'))
    )
  order by o.created_at
  limit 10
$$;

revoke execute on function public.merge_leads(uuid, uuid) from public, anon;
grant execute on function public.merge_leads(uuid, uuid) to authenticated;
revoke execute on function public.lead_duplicates(uuid) from public, anon;
grant execute on function public.lead_duplicates(uuid) to authenticated;
