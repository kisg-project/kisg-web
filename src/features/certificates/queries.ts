import "server-only";
import { isCertificateStatus } from "@/config/certificates";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { CertificateBoard, CertificatePosition, ComplianceRow } from "./types";
import { groupCompliance } from "./utils";

export async function getCertificateBoard({
  canManage,
}: {
  canManage: boolean;
}): Promise<CertificateBoard> {
  const supabase = await createSupabaseServerClient();
  const [types, requirements, positions, compliance] = await Promise.all([
    supabase
      .from("certificate_types")
      .select("id, name, issuer, valid_months, description")
      .order("name"),
    supabase.from("position_certificates").select("position_id, certificate_type_id"),
    canManage
      ? supabase
          .from("positions")
          .select("id, title, sort_order, department:departments(name)")
          .eq("is_active", true)
          .is("deleted_at", null)
          .order("sort_order")
      : Promise.resolve({ data: [], error: null }),
    supabase.rpc("certificate_compliance", {}),
  ]);
  for (const result of [types, requirements, positions, compliance]) {
    if (result.error) throw new Error(`Data sertifikat gagal dimuat: ${result.error.message}`);
  }
  const links = requirements.data ?? [];
  const rows: ComplianceRow[] = (compliance.data ?? []).flatMap((row) =>
    isCertificateStatus(row.status)
      ? [
          {
            userId: row.user_id,
            fullName: row.full_name,
            nip: row.nip,
            typeId: row.certificate_type_id,
            typeName: row.type_name,
            documentId: row.document_id,
            expiresOn: row.expires_on,
            status: row.status,
          },
        ]
      : [],
  );
  const positionList: CertificatePosition[] = (positions.data ?? []).map((item) => ({
    id: item.id,
    title: item.title,
    department: item.department.name,
    typeIds: links
      .filter((link) => link.position_id === item.id)
      .map((link) => link.certificate_type_id),
  }));
  return {
    canManage,
    types: (types.data ?? []).map((item) => ({
      id: item.id,
      name: item.name,
      issuer: item.issuer,
      validMonths: item.valid_months,
      description: item.description,
      positionIds: links
        .filter((link) => link.certificate_type_id === item.id)
        .map((link) => link.position_id),
    })),
    positions: positionList,
    employees: groupCompliance(rows),
  };
}

export async function getCertificateAttention(): Promise<Map<string, number>> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("certificate_compliance", {});
  if (error) throw new Error(`Data sertifikat gagal dimuat: ${error.message}`);
  const counts = new Map<string, number>();
  for (const row of data) {
    if (row.status === "berlaku") continue;
    counts.set(row.user_id, (counts.get(row.user_id) ?? 0) + 1);
  }
  return counts;
}
