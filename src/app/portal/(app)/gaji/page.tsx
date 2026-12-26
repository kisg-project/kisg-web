import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { PAYROLL_ROLES } from "@/config/payroll";
import { requirePortalUser } from "@/features/auth";
import { PayrollSetupView } from "@/features/payroll";
import { getPayrollDrafts, getPayrollLoans, getPayrollSetup } from "@/features/payroll/server";

export const metadata: Metadata = { title: "Penggajian" };

export default async function PayrollPage({
  searchParams,
}: {
  searchParams: Promise<{ periode?: string | string[] }>;
}) {
  const user = await requirePortalUser();
  if (!user.roles.some((role) => PAYROLL_ROLES.includes(role))) notFound();
  const { periode } = await searchParams;
  const [setup, drafts, loans] = await Promise.all([
    getPayrollSetup(),
    getPayrollDrafts(typeof periode === "string" ? periode : undefined),
    getPayrollLoans(),
  ]);
  const ready = setup.employees.filter((employee) => employee.contract && employee.bank).length;
  return (
    <div className="tone-gold grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Penggajian"
        description={`${String(ready)} dari ${String(setup.employees.length)} karyawan siap digaji`}
      />
      <PayrollSetupView setup={setup} drafts={drafts} loans={loans} />
    </div>
  );
}
