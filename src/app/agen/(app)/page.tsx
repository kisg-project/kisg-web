import type { Metadata } from "next";
import {
  Agreement01Icon,
  ArrowRight01Icon,
  BankIcon,
  Call02Icon,
  File01Icon,
} from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { whatsappLink } from "@/config/site";
import { AGENT_KIND_LABEL } from "@/features/agents";
import { getAgentSettings, requireAgentUser } from "@/features/agents/server";
import { todayWib } from "@/features/attendance";
import { formatDateWIB } from "@/lib/format";

export const metadata: Metadata = { title: "Beranda" };

export default async function AgentHomePage() {
  const user = await requireAgentUser();
  const settings = await getAgentSettings();
  const { agent } = user;
  const today = todayWib();
  const ended = agent.agreementEnd !== null && agent.agreementEnd < today;
  const panel = "grid gap-2 rounded-xl border border-(--line-strong) bg-card p-4";
  return (
    <div className="tone-gold grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title={agent.officeName ?? agent.name}
        description={`${agent.code}, ${AGENT_KIND_LABEL[agent.kind]}`}
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <section aria-labelledby="agen-perjanjian" className={panel}>
          <h2 id="agen-perjanjian" className="flex items-center gap-2 text-sm font-semibold">
            <Icon icon={Agreement01Icon} size={18} className="text-gold-700" />
            Perjanjian kerja sama
          </h2>
          <p className="text-xs text-muted-foreground">
            {agent.agreementNumber ? `Nomor ${agent.agreementNumber}. ` : ""}
            {agent.agreementStart || agent.agreementEnd
              ? `Berlaku ${agent.agreementStart ? formatDateWIB(agent.agreementStart) : "-"} sampai ${
                  agent.agreementEnd ? formatDateWIB(agent.agreementEnd) : "-"
                }.`
              : "Masa berlaku belum dicatat."}
          </p>
          {ended ? (
            <p className="rounded-lg bg-danger-50 px-2.5 py-1.5 text-xs font-medium text-danger-700 dark:bg-danger-950 dark:text-danger-200">
              Perjanjian sudah berakhir. Hubungi marketing untuk perpanjangan.
            </p>
          ) : null}
          {agent.hasAgreement ? (
            <Button asChild size="sm" variant="outline" className="justify-self-start">
              <a href="/agen/perjanjian" target="_blank" rel="noopener">
                <Icon icon={File01Icon} size={16} />
                Unduh perjanjian
              </a>
            </Button>
          ) : null}
        </section>

        <section aria-labelledby="agen-rekening" className={panel}>
          <h2 id="agen-rekening" className="flex items-center gap-2 text-sm font-semibold">
            <Icon icon={BankIcon} size={18} className="text-primary-700" />
            Rekening komisi
          </h2>
          <p className="text-xs text-muted-foreground">
            {agent.finance.accountNumber
              ? `${agent.finance.bankName ?? ""} ****${agent.finance.accountNumber.slice(-4)} a.n. ${
                  agent.finance.accountName ?? "-"
                }`
              : "Rekening belum dicatat. Kirim data rekening ke marketing KIS Group."}
          </p>
        </section>

        <section aria-labelledby="agen-klaim" className={panel}>
          <h2 id="agen-klaim" className="flex items-center gap-2 text-sm font-semibold">
            <Icon icon={Call02Icon} size={18} className="text-violet-700" />
            Hubungi marketing
          </h2>
          <p className="text-xs text-muted-foreground">
            Masa perlindungan calon pembeli {settings.claimDays} hari sejak didaftarkan.
          </p>
          <Button asChild size="sm" className="justify-self-start">
            <a
              href={whatsappLink(
                `Halo marketing KIS Group, saya agen ${agent.code} (${agent.name}).`,
              )}
              target="_blank"
              rel="noopener"
            >
              Chat WhatsApp
              <Icon icon={ArrowRight01Icon} size={16} className="arrow-nudge" />
            </a>
          </Button>
        </section>
      </div>
    </div>
  );
}
