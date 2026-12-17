import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { requirePortalUser } from "@/features/auth";
import { MyInterviewList } from "@/features/recruitment";
import { listMyInterviews } from "@/features/recruitment/server";

export const metadata: Metadata = { title: "Wawancara saya" };

export default async function MyInterviewsPage() {
  const user = await requirePortalUser();
  const interviews = await listMyInterviews(user.id);
  const pending = interviews.filter((item) => item.score === null).length;
  return (
    <div className="tone-violet grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader title="Wawancara saya" description={`${String(pending)} belum dinilai`} />
      <MyInterviewList interviews={interviews} />
    </div>
  );
}
