import type { Metadata } from "next";
import { AppErrorScene } from "@/components/shared/app-error-scene";

export const metadata: Metadata = { title: "Pratinjau tidak ditemukan" };

export default function PreviewNotFound() {
  return (
    <AppErrorScene
      code="404"
      pose="hp"
      title="Landing page tidak ditemukan"
      description="Landing page ini sudah dihapus atau alamatnya salah."
      actions={null}
    />
  );
}
