import "server-only";
import type { ApprovalDocType } from "@/config/approvals";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function openApprovalAssignees(
  docType: ApprovalDocType,
  docId: string,
): Promise<string[]> {
  const { data, error } = await createSupabaseAdminClient().rpc("open_approval_assignees", {
    p_doc_type: docType,
    p_doc_id: docId,
  });
  if (error) throw new Error(`Penyetuju gagal dibaca: ${error.message}`);
  return data;
}
