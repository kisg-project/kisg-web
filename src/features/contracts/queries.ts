import "server-only";
import { z } from "zod";
import type { EmploymentStatus } from "@/config/hr";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ContractClause, ContractDocument, ContractStamp } from "./types";
import { editsContractTemplates, isOpenContract, managesContracts, type Viewer } from "./utils";

type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;

function fail(label: string, error: { message: string } | null) {
  if (error) throw new Error(`${label} gagal dimuat: ${error.message}`);
}

const clausesSchema = z.array(z.object({ title: z.string(), body: z.string() }));
const stampSchema = z
  .object({
    signer_name: z.string(),
    signer_role: z.string(),
    signed_at: z.string(),
    verify_code: z.string(),
  })
  .nullable()
  .transform(
    (stamp): ContractStamp | null =>
      stamp && {
        signerName: stamp.signer_name,
        signerRole: stamp.signer_role,
        signedAt: stamp.signed_at,
        verifyCode: stamp.verify_code,
      },
  );

function parseClauses(value: unknown): ContractClause[] {
  const parsed = clausesSchema.safeParse(value);
  return parsed.success ? parsed.data : [];
}

export interface Contract extends ContractDocument {
  userId: string;
  note: string | null;
  decisionNote: string | null;
  employeeNote: string | null;
  cancelNote: string | null;
  submittedByName: string | null;
  documentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ContractTemplate {
  status: EmploymentStatus;
  title: string;
  clauses: ContractClause[];
}

export interface ContractCandidate {
  userId: string;
  name: string;
  nip: string;
  position: string | null;
  location: string | null;
  status: EmploymentStatus;
  joinedOn: string;
  endsOn: string | null;
  hasOpen: boolean;
}

export interface ContractBoard {
  canManage: boolean;
  canEditTemplates: boolean;
  contracts: Contract[];
  templates: ContractTemplate[];
  candidates: ContractCandidate[];
  reminderDays: number;
}

async function loadContracts(
  supabase: Client,
  filter: { userId?: string; ids?: readonly string[] } = {},
): Promise<Contract[]> {
  let query = supabase
    .from("employment_contracts")
    .select("id, note, decision_note, employee_note, cancel_note, created_at, updated_at")
    .order("created_at", { ascending: false })
    .limit(300);
  if (filter.userId) query = query.eq("user_id", filter.userId);
  if (filter.ids) query = query.in("id", [...filter.ids]);
  const { data: rows, error } = await query;
  fail("Kontrak kerja", error);
  const list = rows ?? [];
  if (list.length === 0) return [];
  const { data: details, error: detailError } = await supabase.rpc("employment_contract_details", {
    p_ids: list.map((row) => row.id),
  });
  fail("Detail kontrak", detailError);
  const detailOf = new Map((details ?? []).map((row) => [row.id, row] as const));
  return list.flatMap((row) => {
    const detail = detailOf.get(row.id);
    if (!detail) return [];
    return [
      {
        id: detail.id,
        number: detail.number,
        status: detail.status,
        userId: detail.user_id,
        fullName: detail.full_name,
        nip: detail.nip,
        birthPlace: detail.birth_place,
        birthDate: detail.birth_date,
        address: detail.address,
        employmentStatus: detail.employment_status,
        positionName: detail.position_name,
        workLocation: detail.work_location_name,
        startsOn: detail.starts_on,
        endsOn: detail.ends_on,
        baseSalary: detail.base_salary,
        allowance: detail.fixed_allowance,
        title: detail.title,
        clauses: parseClauses(detail.clauses),
        extraTerms: detail.extra_terms,
        companyStamp: stampSchema.parse(detail.company_stamp ?? null),
        employeeStamp: stampSchema.parse(detail.employee_stamp ?? null),
        meteraiSerial: detail.meterai_serial,
        note: row.note,
        decisionNote: row.decision_note,
        employeeNote: row.employee_note,
        cancelNote: row.cancel_note,
        submittedByName: detail.submitted_by_name,
        documentId: detail.document_id,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      },
    ];
  });
}

export async function getContractBoard(viewer: Viewer): Promise<ContractBoard> {
  const supabase = await createSupabaseServerClient();
  const canManage = managesContracts(viewer.roles);
  const contracts = await loadContracts(supabase);
  if (!canManage) {
    return {
      canManage,
      canEditTemplates: false,
      contracts: contracts.filter((item) => item.userId !== viewer.id),
      templates: [],
      candidates: [],
      reminderDays: 30,
    };
  }
  const [templates, candidates, settings] = await Promise.all([
    supabase
      .from("employment_contract_templates")
      .select("employment_status, title, clauses")
      .order("employment_status"),
    supabase.rpc("contract_candidates"),
    supabase.from("hr_settings").select("contract_reminder_days").maybeSingle(),
  ]);
  fail("Template kontrak", templates.error);
  fail("Karyawan", candidates.error);
  const open = new Set(
    contracts.filter((item) => isOpenContract(item.status)).map((item) => item.userId),
  );
  return {
    canManage,
    canEditTemplates: editsContractTemplates(viewer.roles),
    contracts,
    templates: (templates.data ?? []).map((row) => ({
      status: row.employment_status,
      title: row.title,
      clauses: parseClauses(row.clauses),
    })),
    candidates: (candidates.data ?? [])
      .filter((row) => row.user_id !== viewer.id)
      .map((row) => ({
        userId: row.user_id,
        name: row.full_name,
        nip: row.nip,
        position: row.position_title,
        location: row.location_name,
        status: row.employment_status,
        joinedOn: row.joined_on,
        endsOn: row.ends_on,
        hasOpen: open.has(row.user_id),
      })),
    reminderDays: settings.data?.contract_reminder_days ?? 30,
  };
}

export async function listMyContracts(viewer: Viewer): Promise<Contract[]> {
  const supabase = await createSupabaseServerClient();
  return loadContracts(supabase, { userId: viewer.id });
}

export async function listContractsOf(userId: string): Promise<Contract[]> {
  const supabase = await createSupabaseServerClient();
  return loadContracts(supabase, { userId });
}

export async function getContractsByIds(ids: readonly string[]): Promise<Contract[]> {
  if (ids.length === 0) return [];
  const supabase = await createSupabaseServerClient();
  return loadContracts(supabase, { ids });
}
