"use server";

import { after } from "next/server";
import { z } from "zod";
import { RECRUITMENT_ROLES } from "@/config/recruitment";
import { notify } from "@/features/notifications/server";
import { ActionError, authActionClient, roleActionClient } from "@/lib/safe-action";
import { formatDateWIB, formatTimeWIB } from "@/lib/format";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { sendInterviewInvite, sendOfferLetter, sendRejection } from "./mail";
import {
  interviewIdSchema,
  interviewSchema,
  moveApplicationSchema,
  offerSchema,
  scoreInterviewSchema,
} from "./schemas";

type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;

const savedOfferSchema = z.object({ id: z.uuid(), number: z.string() });

function writeError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "42501") return new ActionError("Anda tidak bisa memproses lamaran ini.");
  if (error.code === "22023") return new ActionError(error.message);
  if (error.code === "23514")
    return new ActionError("Data tidak valid. Periksa isian lalu simpan lagi.");
  return new Error(`${fallback}: ${error.message}`);
}

async function candidateOf(supabase: Client, applicationId: string) {
  const { data, error } = await supabase
    .from("job_applications")
    .select("full_name, email, career_id")
    .eq("id", applicationId)
    .maybeSingle();
  if (error) throw new Error(`Lamaran gagal dimuat: ${error.message}`);
  if (!data) throw new ActionError("Lamaran tidak ditemukan.");
  const { data: career } = await supabase
    .from("careers")
    .select("title")
    .eq("id", data.career_id)
    .maybeSingle();
  return { fullName: data.full_name, email: data.email, careerTitle: career?.title ?? "lowongan" };
}

const hrAction = roleActionClient(RECRUITMENT_ROLES);

export const moveApplicationAction = hrAction
  .inputSchema(moveApplicationSchema)
  .action(async ({ parsedInput, ctx }) => {
    const email = parsedInput.sendEmail && parsedInput.status === "ditolak";
    const { error } = await ctx.supabase.rpc("move_application", {
      p_id: parsedInput.applicationId,
      p_status: parsedInput.status,
      p_note: parsedInput.note ?? undefined,
      p_emailed: email,
    });
    if (error) throw writeError(error, "Tahap lamaran gagal diubah");
    const emailed = email
      ? await sendRejection(await candidateOf(ctx.supabase, parsedInput.applicationId))
      : false;
    return { emailed };
  });

export const scheduleInterviewAction = hrAction
  .inputSchema(interviewSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data: id, error } = await ctx.supabase.rpc("schedule_interview", {
      p_application: parsedInput.applicationId,
      p_scheduled_at: parsedInput.scheduledAt,
      p_mode: parsedInput.mode,
      p_location: parsedInput.location,
      p_interviewer: parsedInput.interviewerId,
      p_duration: parsedInput.durationMinutes,
    });
    if (error) throw writeError(error, "Wawancara gagal dijadwalkan");
    const candidate = await candidateOf(ctx.supabase, parsedInput.applicationId);
    const { data: interview } = await ctx.supabase
      .from("job_interviews")
      .select("round")
      .eq("id", id)
      .single();
    const round = interview?.round ?? 1;
    after(() =>
      notify([parsedInput.interviewerId], {
        kind: "wawancara_dijadwalkan",
        title: `Wawancara ${candidate.fullName}`,
        body: `${candidate.careerTitle}, ${formatDateWIB(parsedInput.scheduledAt)} pukul ${formatTimeWIB(parsedInput.scheduledAt)} WIB.`,
        href: "/portal/wawancara",
        dedupeKey: `wawancara:${id}`,
        email: true,
      }),
    );
    const emailed = parsedInput.sendEmail
      ? await sendInterviewInvite(candidate, {
          scheduledAt: parsedInput.scheduledAt,
          durationMinutes: parsedInput.durationMinutes,
          mode: parsedInput.mode,
          location: parsedInput.location,
          round,
        })
      : false;
    return { id, emailed };
  });

export const cancelInterviewAction = hrAction
  .inputSchema(interviewIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("cancel_interview", { p_id: parsedInput.interviewId });
    if (error) throw writeError(error, "Wawancara gagal dibatalkan");
    return { cancelled: true };
  });

export const scoreInterviewAction = authActionClient
  .inputSchema(scoreInterviewSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("score_interview", {
      p_id: parsedInput.interviewId,
      p_score: parsedInput.score,
      p_result: parsedInput.result,
      p_notes: parsedInput.notes ?? undefined,
    });
    if (error) throw writeError(error, "Nilai wawancara gagal disimpan");
    return { saved: true };
  });

export const saveOfferAction = hrAction
  .inputSchema(offerSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("save_job_offer", {
      p_application: parsedInput.applicationId,
      p_position_title: parsedInput.positionTitle,
      p_employment_status: parsedInput.employmentStatus,
      p_start_on: parsedInput.startOn,
      p_salary: parsedInput.monthlySalary,
      p_valid_until: parsedInput.validUntil,
      p_department: parsedInput.department ?? undefined,
      p_ends_on: parsedInput.endsOn ?? undefined,
      p_notes: parsedInput.notes ?? undefined,
    });
    if (error) throw writeError(error, "Offering letter gagal disimpan");
    const saved = savedOfferSchema.parse(data);
    if (!parsedInput.sendEmail) return { number: saved.number, emailed: false };
    const candidate = await candidateOf(ctx.supabase, parsedInput.applicationId);
    const emailed = await sendOfferLetter(candidate, {
      number: saved.number,
      candidateName: candidate.fullName,
      positionTitle: parsedInput.positionTitle,
      department: parsedInput.department,
      employmentStatus: parsedInput.employmentStatus,
      startOn: parsedInput.startOn,
      endsOn: parsedInput.endsOn,
      monthlySalary: parsedInput.monthlySalary,
      validUntil: parsedInput.validUntil,
      notes: parsedInput.notes,
      issuedAt: new Date().toISOString(),
    });
    if (emailed) {
      const { error: sentError } = await ctx.supabase.rpc("mark_offer_sent", { p_offer: saved.id });
      if (sentError) throw writeError(sentError, "Status kirim gagal disimpan");
    }
    return { number: saved.number, emailed };
  });
