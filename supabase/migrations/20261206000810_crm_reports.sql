create or replace function private.report_sees_lead(p_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role('owner', 'admin', 'direktur', 'general_manager')
    or (
      private.has_role('marketing_manager', 'marketing_supervisor', 'marketing_admin', 'kpr_officer')
      and (p_owner is null or p_owner = (select auth.uid()) or private.in_same_team(p_owner))
    )
    or (private.has_role('marketing') and p_owner = (select auth.uid()))
$$;

create or replace function public.crm_report(p_from date, p_to date, p_project uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from timestamptz;
  v_to timestamptz;
  v_stages text[] := array['baru', 'dihubungi', 'prospek', 'jadwal_survei', 'sudah_survei', 'negosiasi', 'booking_fee', 'proses_berkas', 'akad'];
  v_sla integer;
  v_result jsonb;
begin
  if not private.has_role('owner', 'admin', 'direktur', 'general_manager', 'marketing_manager', 'marketing_supervisor') then
    raise exception 'Laporan CRM hanya untuk owner, direksi, dan manajer marketing.' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 731 then
    raise exception 'Periode laporan tidak valid.' using errcode = '22023';
  end if;
  v_from := p_from::timestamp at time zone 'Asia/Jakarta';
  v_to := (p_to + 1)::timestamp at time zone 'Asia/Jakarta';
  select sla_minutes into v_sla from public.crm_settings where id;

  with period_leads as (
    select l.id, l.source_kind, l.stage, l.owner_id, l.lost_reason_code,
      case when l.first_response_at is null then null
        else greatest(0, extract(epoch from l.first_response_at - coalesce(l.assigned_at, l.created_at)) / 60.0)
      end as minutes
    from public.leads l
    where l.deleted_at is null
      and l.merged_into_id is null
      and l.created_at >= v_from and l.created_at < v_to
      and (p_project is null or l.project_id = p_project)
      and private.report_sees_lead(l.owner_id)
  ),
  reached as (
    select pl.id, pl.source_kind, greatest(
      1,
      coalesce(array_position(v_stages, pl.stage::text), 0),
      coalesce((
        select max(greatest(
          coalesce(array_position(v_stages, a.meta ->> 'from'), 0),
          coalesce(array_position(v_stages, a.meta ->> 'to'), 0)
        ))
        from public.lead_activities a
        where a.lead_id = pl.id and a.type = 'perubahan_tahap'
      ), 0),
      case when exists (select 1 from public.deals d where d.lead_id = pl.id) then 7 else 0 end
    ) as idx
    from period_leads pl
  ),
  closings as (
    select d.id, d.lead_id, d.project_id, d.marketing_id, d.final_price, l.source_kind,
      extract(epoch from coalesce(d.spr_approved_at, d.created_at) - l.created_at) / 86400.0 as days
    from public.deals d
    join public.leads l on l.id = d.lead_id
    where d.status in ('spr', 'ppjb', 'akad', 'serah_terima')
      and coalesce(d.spr_approved_at, d.created_at) >= v_from
      and coalesce(d.spr_approved_at, d.created_at) < v_to
      and (p_project is null or d.project_id = p_project)
      and private.report_sees_lead(l.owner_id)
  ),
  closing_costs as (
    select c.id, c.source_kind,
      coalesce((select sum(sc.gross) from public.sales_commissions sc where sc.deal_id = c.id and sc.status <> 'batal'), 0)
      + coalesce((select sum(ac.gross) from public.agent_commissions ac where ac.lead_id = c.lead_id and ac.status <> 'batal'), 0)
      + coalesce((select sum(rr.amount) from public.referral_rewards rr where rr.lead_id = c.lead_id and rr.status <> 'batal'), 0)
      as commission
    from closings c
  ),
  spends as (
    select s.source::text as source, sum(s.amount) as amount
    from public.marketing_spends s
    where s.deleted_at is null
      and s.month >= date_trunc('month', p_from)::date
      and s.month <= p_to
      and (p_project is null or s.project_id = p_project)
    group by s.source
  ),
  source_rows as (
    select k.source,
      (select count(*) from period_leads pl where pl.source_kind::text = k.source) as leads,
      (select count(*) from reached r where r.source_kind::text = k.source and r.idx >= 5) as surveyed,
      (select count(*) from closings c where c.source_kind::text = k.source) as closings,
      (select coalesce(sum(cc.commission), 0) from closing_costs cc where cc.source_kind::text = k.source) as commission,
      coalesce((select s.amount from spends s where s.source = k.source), 0) as spend
    from unnest(enum_range(null::public.lead_source_kind)::text[]) as k(source)
  ),
  people as (
    select u.uid,
      (select count(*) from period_leads pl where pl.owner_id = u.uid) as leads,
      (select count(*) from period_leads pl where pl.owner_id = u.uid and pl.minutes is not null) as responded,
      (select percentile_cont(0.5) within group (order by pl.minutes) from period_leads pl where pl.owner_id = u.uid and pl.minutes is not null) as median,
      (select count(*) from closings c where c.marketing_id = u.uid) as closings
    from (
      select owner_id as uid from period_leads where owner_id is not null
      union
      select marketing_id from closings where marketing_id is not null
    ) as u
  ),
  project_rows as (
    select p.id, p.name, p.sort_order,
      (select count(*) from closings c where c.project_id = p.id) as sold,
      (select count(*) from public.units u where u.project_id = p.id and u.deleted_at is null and u.status = 'tersedia') as available,
      (select avg(c.days) from closings c where c.project_id = p.id) as avg_days
    from public.projects p
    where p.deleted_at is null
      and (p_project is null or p.id = p_project)
      and (p.status <> 'sold_out' or exists (select 1 from closings c where c.project_id = p.id))
  )
  select jsonb_build_object(
    'slaMinutes', v_sla,
    'totals', jsonb_build_object(
      'leads', (select count(*) from period_leads),
      'closings', (select count(*) from closings),
      'revenue', (select coalesce(sum(final_price), 0) from closings),
      'spend', (select coalesce(sum(amount), 0) from spends),
      'generalSpend', coalesce((select amount from spends where source is null), 0),
      'commission', (select coalesce(sum(commission), 0) from closing_costs)
    ),
    'funnel', (
      select jsonb_agg(jsonb_build_object(
        'stage', v_stages[i],
        'count', (select count(*) from reached r where r.idx >= i)
      ) order by i)
      from generate_series(1, array_length(v_stages, 1)) as i
    ),
    'lost', (
      select coalesce(jsonb_agg(jsonb_build_object('reason', x.reason, 'count', x.n) order by x.n desc, x.reason), '[]'::jsonb)
      from (
        select coalesce(lost_reason_code::text, 'lainnya') as reason, count(*) as n
        from period_leads where stage = 'batal' group by 1
      ) as x
    ),
    'sources', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'source', sr.source, 'leads', sr.leads, 'surveyed', sr.surveyed, 'closings', sr.closings,
        'spend', sr.spend, 'commission', sr.commission
      ) order by sr.leads desc, sr.source), '[]'::jsonb)
      from source_rows sr
      where sr.leads > 0 or sr.closings > 0 or sr.spend > 0
    ),
    'response', (
      select jsonb_build_object(
        'responded', count(*) filter (where minutes is not null),
        'waiting', count(*) filter (where minutes is null and owner_id is not null and stage <> 'batal'),
        'unassigned', count(*) filter (where owner_id is null and stage <> 'batal'),
        'withinSla', count(*) filter (where minutes <= v_sla),
        'medianMinutes', percentile_cont(0.5) within group (order by minutes),
        'averageMinutes', avg(minutes)
      )
      from period_leads
    ),
    'marketing', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'userId', pe.uid, 'name', coalesce(pr.full_name, 'Tanpa nama'), 'leads', pe.leads,
        'responded', pe.responded, 'medianMinutes', pe.median, 'closings', pe.closings
      ) order by pe.closings desc, pe.leads desc, pr.full_name), '[]'::jsonb)
      from people pe
      left join public.profiles pr on pr.id = pe.uid
    ),
    'projects', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'projectId', pj.id, 'name', pj.name, 'sold', pj.sold, 'available', pj.available, 'averageDays', pj.avg_days
      ) order by pj.sort_order, pj.name), '[]'::jsonb)
      from project_rows pj
    )
  ) into v_result;

  return v_result;
end;
$$;

create or replace function public.crm_sales_report(p_from date, p_to date, p_project uuid default null)
returns table (
  deal_id uuid,
  code text,
  closed_at timestamptz,
  project_name text,
  unit_code text,
  buyer_name text,
  marketing_name text,
  payment_method public.payment_method,
  status public.deal_status,
  list_price bigint,
  discount bigint,
  final_price bigint,
  paid bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_all boolean := private.has_role('owner', 'admin', 'direktur', 'general_manager', 'finance', 'finance_manager');
begin
  if not v_all and not private.has_role('marketing_manager', 'marketing_supervisor') then
    raise exception 'Laporan penjualan hanya untuk owner, direksi, keuangan, dan manajer marketing.' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 731 then
    raise exception 'Periode laporan tidak valid.' using errcode = '22023';
  end if;
  return query
  select d.id, d.code, coalesce(d.spr_approved_at, d.created_at), p.name, u.code,
    coalesce(b.full_name, l.full_name), m.full_name, d.payment_method, d.status,
    d.list_price, d.discount, d.final_price,
    coalesce((select sum(ps.paid_amount) from public.payment_schedules ps where ps.deal_id = d.id), 0)::bigint
  from public.deals d
  join public.leads l on l.id = d.lead_id
  join public.projects p on p.id = d.project_id
  join public.units u on u.id = d.unit_id
  left join public.deal_buyers b on b.deal_id = d.id
  left join public.profiles m on m.id = d.marketing_id
  where d.status in ('spr', 'ppjb', 'akad', 'serah_terima')
    and coalesce(d.spr_approved_at, d.created_at) >= p_from::timestamp at time zone 'Asia/Jakarta'
    and coalesce(d.spr_approved_at, d.created_at) < (p_to + 1)::timestamp at time zone 'Asia/Jakarta'
    and (p_project is null or d.project_id = p_project)
    and (v_all or private.report_sees_lead(l.owner_id))
  order by coalesce(d.spr_approved_at, d.created_at), d.code;
end;
$$;

revoke execute on function private.report_sees_lead(uuid) from public, anon;
grant execute on function private.report_sees_lead(uuid) to authenticated;
revoke execute on function public.crm_report(date, date, uuid) from public, anon;
grant execute on function public.crm_report(date, date, uuid) to authenticated;
revoke execute on function public.crm_sales_report(date, date, uuid) from public, anon;
grant execute on function public.crm_sales_report(date, date, uuid) to authenticated;
