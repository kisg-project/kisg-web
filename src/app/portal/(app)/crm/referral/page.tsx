import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CheckmarkBadge01Icon,
  Coins01Icon,
  File01Icon,
  GiftIcon,
  UserMultiple02Icon,
} from "@hugeicons/core-free-icons";
import { DetailCard, DetailRows, DetailSection } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatStrip } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/state-message";
import { LEAD_STAGE_LABEL, type LeadStage } from "@/config/crm";
import { env } from "@/env";
import { requirePortalUser } from "@/features/auth";
import {
  ApproveRewardButton,
  CodeActiveButton,
  CreateCodeDialog,
  PayRewardDialog,
  REFERRAL_VIEW_ROLES,
  REWARD_STATUS_META,
  ReferralSettingsDialog,
  ShareCodeButton,
  referralLink,
  referralShareText,
} from "@/features/referrals";
import { getReferralSettings, listReferralCodes } from "@/features/referrals/server";
import { formatDateWIB, formatPhoneDisplay, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Referral konsumen" };

export default async function ReferralPage() {
  const user = await requirePortalUser(REFERRAL_VIEW_ROLES);
  const owner = user.roles.includes("owner");
  const settings = await getReferralSettings();
  if (!settings.enabled && !owner) notFound();
  const codes = settings.enabled || owner ? await listReferralCodes() : [];
  const manager = owner || user.roles.includes("marketing_manager");
  const finance = owner || user.roles.includes("finance");
  const canCreate = owner || manager || user.roles.includes("marketing");
  const rewards = codes.flatMap((code) => code.rewards);
  const sum = (status: string) =>
    rewards
      .filter((reward) => reward.status === status)
      .reduce((total, reward) => total + reward.amount, 0);
  return (
    <div className="tone-orange grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Referral konsumen"
        description={
          settings.enabled
            ? `Hadiah ${formatRupiah(settings.rewardAmount)} per pembeli yang akad.`
            : "Program referral belum aktif."
        }
        actions={
          <>
            {owner ? (
              <ReferralSettingsDialog
                enabled={settings.enabled}
                rewardAmount={settings.rewardAmount}
                terms={settings.terms}
              />
            ) : null}
            {settings.enabled && canCreate ? <CreateCodeDialog /> : null}
          </>
        }
      />

      {settings.enabled ? (
        <section aria-labelledby="ringkasan-referral" className="grid gap-3">
          <h2 id="ringkasan-referral" className="sr-only">
            Ringkasan referral
          </h2>
          <StatStrip>
            <StatCard
              icon={GiftIcon}
              tone="orange"
              label="Kode aktif"
              value={String(codes.filter((code) => code.isActive).length)}
            />
            <StatCard
              icon={UserMultiple02Icon}
              tone="violet"
              label="Pembeli direferensikan"
              value={String(rewards.length)}
            />
            <StatCard
              icon={CheckmarkBadge01Icon}
              tone="amber"
              label="Perlu persetujuan"
              value={formatRupiah(sum("siap"))}
            />
            <StatCard
              icon={Coins01Icon}
              tone="green"
              label="Sudah ditransfer"
              value={formatRupiah(sum("dibayar"))}
            />
          </StatStrip>
        </section>
      ) : null}

      {settings.terms && settings.enabled ? (
        <ul aria-label="Syarat program">
          <DetailCard
            title="Syarat program referral"
            meta="Ketentuan hadiah untuk konsumen lama"
            leading={
              <span className="flex size-9 items-center justify-center rounded-full bg-orange-100 text-orange-700">
                <Icon icon={File01Icon} className="size-4" />
              </span>
            }
            dialogIcon={File01Icon}
          >
            <p className="text-[0.8125rem] whitespace-pre-line">{settings.terms}</p>
          </DetailCard>
        </ul>
      ) : null}

      {!settings.enabled ? (
        <EmptyState
          icon={GiftIcon}
          title="Program referral nonaktif"
          description="Aktifkan dan tentukan hadiah, lalu tim marketing bisa membuat kode untuk konsumen lama."
        />
      ) : codes.length === 0 ? (
        <EmptyState
          icon={GiftIcon}
          title="Belum ada kode referral"
          description="Buat kode untuk konsumen lama, lalu bagikan tautannya lewat WhatsApp."
          action={canCreate ? <CreateCodeDialog /> : undefined}
        />
      ) : (
        <ul
          aria-label="Daftar kode referral"
          className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
        >
          {codes.map((code) => {
            const link = referralLink(env.NEXT_PUBLIC_SITE_URL, code.code);
            const waiting = code.rewards.filter(
              (reward) => reward.status === "siap" || reward.status === "disetujui",
            ).length;
            return (
              <DetailCard
                key={code.id}
                itemLabel={`Kode ${code.code}`}
                title={code.code}
                meta={`${code.holderName}, ${String(code.rewards.length)} pembeli`}
                leading={
                  <span className="flex size-9 items-center justify-center rounded-full bg-orange-100 text-orange-700">
                    <Icon icon={GiftIcon} className="size-4" />
                  </span>
                }
                status={
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                      waiting > 0
                        ? "bg-amber-100 text-amber-800"
                        : code.isActive
                          ? "bg-success-100 text-success-800"
                          : "bg-neutral-100 text-neutral-700",
                    )}
                  >
                    {waiting > 0
                      ? `${String(waiting)} hadiah diproses`
                      : code.isActive
                        ? "Aktif"
                        : "Nonaktif"}
                  </span>
                }
                className={code.isActive ? undefined : "opacity-70"}
                dialogTitle={`Kode ${code.code}`}
                dialogDescription={`${code.holderName}, ${formatPhoneDisplay(code.holderPhone)}`}
                dialogIcon={GiftIcon}
              >
                <DetailRows
                  rows={[
                    ["Status", code.isActive ? "Aktif" : "Nonaktif"],
                    ["Pemilik", code.holderName],
                    ["Nomor HP", formatPhoneDisplay(code.holderPhone)],
                    [
                      "Tautan",
                      <span key="link" className="break-all">
                        {link}
                      </span>,
                    ],
                  ]}
                />
                <DetailSection title="Pembeli dari kode ini">
                  {code.rewards.length === 0 ? (
                    <EmptyState icon={GiftIcon} title="Belum ada pembeli" className="py-2" />
                  ) : (
                    <ul aria-label={`Pembeli dari kode ${code.code}`} className="grid gap-2">
                      {code.rewards.map((reward) => {
                        const meta = REWARD_STATUS_META[reward.status];
                        const label = reward.leadName ?? "konsumen";
                        return (
                          <li
                            key={reward.id}
                            aria-label={`Hadiah ${label}`}
                            className="grid gap-2 rounded-lg border border-(--line-strong) p-3 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              {reward.leadName ? (
                                <Link
                                  href={`/portal/crm/${reward.leadId}`}
                                  className="inline-flex min-h-6 items-center font-semibold hover:underline"
                                >
                                  {reward.leadName}
                                </Link>
                              ) : (
                                <span className="font-semibold">Konsumen</span>
                              )}
                              <span
                                className={cn(
                                  "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                                  meta.tone,
                                )}
                              >
                                {meta.label}
                              </span>
                            </div>
                            <p className="text-muted-foreground">
                              {reward.leadStage
                                ? `${LEAD_STAGE_LABEL[reward.leadStage as LeadStage]}, `
                                : ""}
                              hadiah {formatRupiah(reward.amount)}
                              {reward.status === "dibayar" && reward.paidOn
                                ? `, ditransfer ${formatDateWIB(reward.paidOn)}`
                                : ""}
                              {reward.status === "dibayar" && reward.hasProof ? (
                                <>
                                  {". "}
                                  <a
                                    href={`/portal/crm/referral/bukti?hadiah=${reward.id}`}
                                    target="_blank"
                                    rel="noopener"
                                    className="inline-flex min-h-6 items-center font-medium text-primary underline-offset-2 hover:underline"
                                  >
                                    Lihat bukti
                                  </a>
                                </>
                              ) : null}
                            </p>
                            {(owner && reward.status === "siap") ||
                            (finance && reward.status === "disetujui") ? (
                              <div className="flex flex-wrap justify-end gap-2">
                                {owner && reward.status === "siap" ? (
                                  <ApproveRewardButton rewardId={reward.id} label={label} />
                                ) : null}
                                {finance && reward.status === "disetujui" ? (
                                  <PayRewardDialog
                                    rewardId={reward.id}
                                    label={label}
                                    amount={formatRupiah(reward.amount)}
                                  />
                                ) : null}
                              </div>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </DetailSection>
                {code.isActive || manager ? (
                  <DetailSection title="Aksi">
                    <div className="flex flex-wrap gap-2">
                      {code.isActive ? (
                        <ShareCodeButton
                          code={code.code}
                          link={link}
                          text={referralShareText(
                            env.NEXT_PUBLIC_SITE_URL,
                            code.code,
                            code.holderName,
                          )}
                        />
                      ) : null}
                      {manager ? (
                        <CodeActiveButton
                          codeId={code.id}
                          code={code.code}
                          active={code.isActive}
                        />
                      ) : null}
                    </div>
                  </DetailSection>
                ) : null}
              </DetailCard>
            );
          })}
        </ul>
      )}
    </div>
  );
}
