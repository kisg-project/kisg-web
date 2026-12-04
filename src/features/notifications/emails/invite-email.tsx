import { Button, Heading, Link, Section, Text } from "@react-email/components";
import { BrandLayout, EMAIL_COLORS } from "./brand-layout";

export interface InviteEmailProps {
  name: string;
  inviterName: string;
  roleLabels: string[];
  link: string;
  validHours: number;
  variant?: InviteVariant;
  siteUrl: string;
  legalName: string;
  address: string;
}

export type InviteVariant = "karyawan" | "agen";

const VARIANTS: Record<
  InviteVariant,
  { app: string; subject: string; purpose: string; steps: string[]; resend: string }
> = {
  karyawan: {
    app: "KIS Operasional",
    subject: "Undangan akun KIS Operasional",
    purpose: "aplikasi kerja",
    steps: ["Buat password.", "Ambil foto profil.", "Isi nomor HP."],
    resend: "minta owner mengirim ulang undangan",
  },
  agen: {
    app: "Portal Agen KIS Group",
    subject: "Undangan akun Portal Agen KIS Group",
    purpose: "portal untuk agen mitra",
    steps: ["Isi nomor HP.", "Buat password."],
    resend: "hubungi marketing KIS Group untuk undangan baru",
  },
};

export function inviteSubject(variant: InviteVariant = "karyawan"): string {
  return VARIANTS[variant].subject;
}

const STEP_COUNT = ["", "satu", "dua", "tiga", "empat"];

const paragraph = { fontSize: "15px", lineHeight: "24px", margin: "0 0 16px" } as const;

export function InviteEmail(props: InviteEmailProps) {
  const copy = VARIANTS[props.variant ?? "karyawan"];
  return (
    <BrandLayout
      preview={`${props.inviterName} mengundang Anda ke ${copy.app}. Aktifkan akun dalam ${String(props.validHours)} jam.`}
      siteUrl={props.siteUrl}
      legalName={props.legalName}
      address={props.address}
    >
      <Heading as="h1" style={{ fontSize: "22px", lineHeight: "30px", margin: "0 0 16px" }}>
        Halo, {props.name}
      </Heading>
      <Text style={paragraph}>
        {props.inviterName} mengundang Anda ke {copy.app}, {copy.purpose} {props.legalName}.
      </Text>
      <Section
        style={{
          backgroundColor: EMAIL_COLORS.surface,
          borderRadius: "6px",
          padding: "12px 16px",
          margin: "0 0 20px",
        }}
      >
        <Text
          style={{ fontSize: "13px", lineHeight: "20px", margin: 0, color: EMAIL_COLORS.muted }}
        >
          Role
        </Text>
        <Text style={{ fontSize: "15px", lineHeight: "22px", margin: 0, fontWeight: 700 }}>
          {props.roleLabels.join(", ")}
        </Text>
      </Section>
      <Text style={paragraph}>
        Aktivasi akun hanya butuh {STEP_COUNT[copy.steps.length] ?? String(copy.steps.length)}{" "}
        langkah:
      </Text>
      <Text style={{ ...paragraph, margin: "0 0 24px" }}>
        {copy.steps.map((step, index) => (
          <span key={step}>
            {index > 0 ? <br /> : null}
            {String(index + 1)}. {step}
          </span>
        ))}
      </Text>
      <Button
        href={props.link}
        style={{
          backgroundColor: EMAIL_COLORS.primary,
          color: EMAIL_COLORS.white,
          fontSize: "16px",
          fontWeight: 700,
          borderRadius: "6px",
          padding: "14px 28px",
          textDecoration: "none",
          display: "inline-block",
        }}
      >
        Aktifkan akun
      </Button>
      <Text
        style={{ ...paragraph, margin: "24px 0 8px", fontSize: "13px", color: EMAIL_COLORS.muted }}
      >
        Tautan berlaku {props.validHours} jam dan hanya bisa dipakai sekali. Kalau sudah
        kedaluwarsa, {copy.resend}.
      </Text>
      <Text
        style={{
          fontSize: "13px",
          lineHeight: "20px",
          margin: "0 0 8px",
          color: EMAIL_COLORS.muted,
        }}
      >
        Kalau tombol tidak bisa diklik, salin tautan ini ke browser:
      </Text>
      <Link
        href={props.link}
        style={{
          fontSize: "13px",
          lineHeight: "20px",
          color: EMAIL_COLORS.primary,
          wordBreak: "break-all",
        }}
      >
        {props.link}
      </Link>
    </BrandLayout>
  );
}
