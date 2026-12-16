import Link from "next/link";
import { UserMultiple02Icon } from "@hugeicons/core-free-icons";
import { EmptyState } from "@/components/shared/state-message";
import { Button } from "@/components/ui/button";

export default function EmployeeNotFound() {
  return (
    <EmptyState
      icon={UserMultiple02Icon}
      title="Karyawan tidak ditemukan"
      description="Akun ini sudah dihapus atau bukan akun karyawan."
      action={
        <Button asChild>
          <Link href="/portal/owner/karyawan">Kembali ke daftar karyawan</Link>
        </Button>
      }
    />
  );
}
