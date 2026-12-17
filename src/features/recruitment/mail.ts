import "server-only";
import { createElement } from "react";
import { INTERVIEW_MODE_LABEL, type InterviewMode } from "@/config/recruitment";
import { formatOfficeAddress, siteConfig } from "@/config/site";
import { env } from "@/env";
import { renderEmail } from "@/features/notifications/server";
import { sendEmail, type EmailAttachment } from "@/lib/email/send";
import { formatDateWIB, formatTimeWIB } from "@/lib/format";
import { CandidateEmail } from "./emails/candidate-email";
import {
  buildOfferLetter,
  offerLetterFileName,
  offerLetterRows,
  type OfferLetter,
} from "./offer-pdf";

interface Candidate {
  fullName: string;
  email: string;
  careerTitle: string;
}

async function deliver(
  candidate: Candidate,
  subject: string,
  content: {
    preview: string;
    paragraphs: string[];
    details: { label: string; value: string }[];
    closing: string[];
  },
  attachments?: EmailAttachment[],
): Promise<boolean> {
  try {
    const { html, text } = await renderEmail(
      createElement(CandidateEmail, {
        ...content,
        name: candidate.fullName,
        siteUrl: env.NEXT_PUBLIC_SITE_URL,
        legalName: siteConfig.legalName,
        address: formatOfficeAddress(),
      }),
    );
    const result = await sendEmail({
      to: { email: candidate.email, name: candidate.fullName },
      subject,
      html,
      text,
      attachments,
    });
    return result.sent;
  } catch (error) {
    console.error("Email pelamar gagal dikirim", error);
    return false;
  }
}

const REPLY = "Balas email ini kalau ada pertanyaan atau perlu mengubah jadwal.";

export function sendInterviewInvite(
  candidate: Candidate,
  interview: {
    scheduledAt: string;
    durationMinutes: number;
    mode: InterviewMode;
    location: string;
    round: number;
  },
): Promise<boolean> {
  return deliver(candidate, `Undangan wawancara ${candidate.careerTitle}`, {
    preview: `Wawancara ${candidate.careerTitle} pada ${formatDateWIB(interview.scheduledAt)}.`,
    paragraphs: [
      `Terima kasih sudah melamar posisi ${candidate.careerTitle} di ${siteConfig.legalName}. Kami mengundang Anda ke wawancara tahap ${String(interview.round)}.`,
    ],
    details: [
      { label: "Tanggal", value: formatDateWIB(interview.scheduledAt) },
      {
        label: "Jam",
        value: `${formatTimeWIB(interview.scheduledAt)} WIB, sekitar ${String(interview.durationMinutes)} menit`,
      },
      { label: "Cara", value: INTERVIEW_MODE_LABEL[interview.mode] },
      { label: interview.mode === "online" ? "Tautan" : "Tempat", value: interview.location },
    ],
    closing: ["Bawa KTP dan CV terbaru.", REPLY],
  });
}

export function sendRejection(candidate: Candidate): Promise<boolean> {
  return deliver(candidate, `Hasil lamaran ${candidate.careerTitle}`, {
    preview: `Hasil seleksi lamaran ${candidate.careerTitle}.`,
    paragraphs: [
      `Terima kasih sudah melamar posisi ${candidate.careerTitle} di ${siteConfig.legalName}.`,
      "Setelah meninjau lamaran Anda, kami belum bisa melanjutkan ke tahap berikutnya. Data Anda kami simpan untuk lowongan yang sesuai.",
    ],
    details: [],
    closing: ["Semoga sukses untuk langkah karier Anda berikutnya."],
  });
}

async function logoDataUrl(): Promise<string | null> {
  try {
    const response = await fetch(new URL(siteConfig.logo.src, env.NEXT_PUBLIC_SITE_URL));
    if (!response.ok) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    return `data:image/png;base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

export async function sendOfferLetter(candidate: Candidate, offer: OfferLetter): Promise<boolean> {
  const pdf = await buildOfferLetter(offer, await logoDataUrl());
  return deliver(
    candidate,
    `Penawaran kerja ${offer.positionTitle}`,
    {
      preview: `Penawaran kerja ${offer.positionTitle} dari ${siteConfig.legalName}.`,
      paragraphs: [
        `Selamat, Anda lolos seleksi posisi ${candidate.careerTitle}. Surat penawaran kerja nomor ${offer.number} terlampir.`,
      ],
      details: offerLetterRows(offer).map(([label, value]) => ({ label, value })),
      closing: [
        `Mohon balas email ini paling lambat ${formatDateWIB(offer.validUntil)} untuk menerima atau menolak penawaran.`,
      ],
    },
    [{ filename: offerLetterFileName(offer.number), content: Buffer.from(pdf).toString("base64") }],
  );
}
