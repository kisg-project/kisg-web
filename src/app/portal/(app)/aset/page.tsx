import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { ASSET_ROLES } from "@/config/assets";
import { AssetBoardView } from "@/features/assets";
import { getAssetBoard } from "@/features/assets/server";
import { requirePortalUser } from "@/features/auth";
import { toJakartaDateString } from "@/lib/format";

export const metadata: Metadata = { title: "Aset" };

export default async function AssetsPage() {
  await requirePortalUser(ASSET_ROLES);
  const board = await getAssetBoard();
  const held = board.assets.filter((asset) => asset.status === "dipegang").length;
  return (
    <div className="tone-blue grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Aset"
        description={`${String(held)} dipegang karyawan dari ${String(board.assets.length)} aset`}
      />
      <AssetBoardView board={board} today={toJakartaDateString(new Date())} />
    </div>
  );
}
