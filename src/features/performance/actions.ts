"use server";

import { z } from "zod";
import {
  COMPETENCY_TEMPLATE_ROLES,
  PERFORMANCE_HR_ROLES,
  PERFORMANCE_ROLES,
  PERFORMANCE_WEIGHT_ROLES,
} from "@/config/performance";
import { notify } from "@/features/notifications/server";
import { logExport } from "@/lib/export/audit";
import { formatDateWIB } from "@/lib/format";
import { ActionError, roleActionClient } from "@/lib/safe-action";
import { performanceExport } from "./export";
import { cycleAppraisers, getPerformanceBoard, hrReviewerIds, reviewHeader } from "./queries";
import {
  acknowledgeSchema,
  cycleIdSchema,
  cycleSchema,
  finalizeSchema,
  goalsSchema,
  managerScoresSchema,
  performanceExportSchema,
  returnSchema,
  reviewIdSchema,
  scoresSchema,
  templatePositionSchema,
  templateSchema,
  weightSchema,
} from "./schemas";

const staffAction = roleActionClient(PERFORMANCE_ROLES);
const hrAction = roleActionClient(PERFORMANCE_HR_ROLES);
const templateAction = roleActionClient(COMPETENCY_TEMPLATE_ROLES);
const weightAction = roleActionClient(PERFORMANCE_WEIGHT_ROLES);

const HREF = "/portal/penilaian";

function writeError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "42501" || error.code === "22023" || error.code === "23505")
    return new ActionError(error.message);
  if (error.code === "23514")
    return new ActionError("Isian penilaian tidak valid. Periksa lalu simpan lagi.");
  return new Error(`${fallback}: ${error.message}`);
}

function stamp(): string {
  return new Date().toISOString().slice(0, 16);
}

async function appraiserOf(review: { appraiserId: string | null; userId: string }) {
  return review.appraiserId ? [review.appraiserId] : hrReviewerIds([review.userId]);
}

export const openCycleAction = hrAction
  .inputSchema(cycleSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase.rpc("open_performance_cycle", {
      p_name: parsedInput.name,
      p_period_start: parsedInput.periodStart,
      p_period_end: parsedInput.periodEnd,
      p_self_due: parsedInput.selfDue,
      p_manager_due: parsedInput.managerDue,
    });
    if (error) throw writeError(error, "Periode penilaian gagal dibuka");
    const cycleId = z.uuid().parse(data);
    const { appraisers, orphanCount } = await cycleAppraisers(cycleId);
    const recipients = [...appraisers, ...(orphanCount > 0 ? await hrReviewerIds() : [])].filter(
      (id, index, list) => list.indexOf(id) === index && id !== ctx.userId,
    );
    await notify(recipients, {
      kind: "penilaian_sasaran",
      title: `Periode ${parsedInput.name} dibuka`,
      body: "Susun sasaran kerja untuk karyawan yang Anda nilai.",
      href: HREF,
      dedupeKey: `penilaian:${cycleId}:dibuka`,
      email: true,
    });
    return { id: cycleId };
  });

export const closeCycleAction = hrAction
  .inputSchema(cycleIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("close_performance_cycle", {
      p_cycle: parsedInput.cycleId,
    });
    if (error) throw writeError(error, "Periode penilaian gagal ditutup");
    return { ok: true as const };
  });

export const saveGoalsAction = staffAction
  .inputSchema(goalsSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("save_review_goals", {
      p_review: parsedInput.reviewId,
      p_goals: parsedInput.goals.map((goal) => ({
        title: goal.title,
        target: goal.target ?? "",
        weight: goal.weight,
      })),
    });
    if (error) throw writeError(error, "Sasaran gagal disimpan");
    return { ok: true as const };
  });

export const submitGoalsAction = staffAction
  .inputSchema(reviewIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("submit_review_goals", {
      p_review: parsedInput.reviewId,
    });
    if (error) throw writeError(error, "Sasaran gagal dikirim");
    const review = await reviewHeader(parsedInput.reviewId);
    if (review) {
      await notify([review.userId], {
        kind: "penilaian_diri",
        title: `Sasaran ${review.cycleName} sudah disusun`,
        body: review.selfDue
          ? `Isi penilaian diri sebelum ${formatDateWIB(review.selfDue)}.`
          : "Isi penilaian diri Anda.",
        href: HREF,
        dedupeKey: `penilaian:${review.id}:sasaran:${stamp()}`,
        email: true,
      });
    }
    return { ok: true as const };
  });

export const submitSelfAction = staffAction
  .inputSchema(scoresSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("submit_self_review", {
      p_review: parsedInput.reviewId,
      p_scores: parsedInput.scores.map((item) => ({
        id: item.id,
        score: item.score,
        note: item.note ?? "",
      })),
      ...(parsedInput.comment ? { p_comment: parsedInput.comment } : {}),
    });
    if (error) throw writeError(error, "Penilaian diri gagal dikirim");
    const review = await reviewHeader(parsedInput.reviewId);
    if (review) {
      await notify(await appraiserOf(review), {
        kind: "penilaian_atasan",
        title: `${review.name} sudah mengisi penilaian diri`,
        body: review.managerDue
          ? `Beri nilai sebelum ${formatDateWIB(review.managerDue)}.`
          : "Beri nilai kinerjanya.",
        href: HREF,
        dedupeKey: `penilaian:${review.id}:diri:${stamp()}`,
        email: true,
      });
    }
    return { ok: true as const };
  });

export const submitManagerAction = staffAction
  .inputSchema(managerScoresSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("submit_manager_review", {
      p_review: parsedInput.reviewId,
      p_scores: parsedInput.scores.map((item) => ({
        id: item.id,
        score: item.score,
        note: item.note ?? "",
      })),
      p_comment: parsedInput.comment,
    });
    if (error) throw writeError(error, "Nilai gagal dikirim");
    const review = await reviewHeader(parsedInput.reviewId);
    if (review) {
      await notify(await hrReviewerIds([review.userId, ctx.userId]), {
        kind: "penilaian_hr",
        title: `Penilaian ${review.name} siap ditinjau`,
        body: "Periksa nilai lalu kunci hasilnya.",
        href: HREF,
        dedupeKey: `penilaian:${review.id}:atasan:${stamp()}`,
      });
    }
    return { ok: true as const };
  });

export const returnReviewAction = hrAction
  .inputSchema(returnSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("return_performance_review", {
      p_review: parsedInput.reviewId,
      p_note: parsedInput.note,
    });
    if (error) throw writeError(error, "Penilaian gagal dikembalikan");
    const review = await reviewHeader(parsedInput.reviewId);
    if (review) {
      await notify(
        (await appraiserOf(review)).filter((id) => id !== ctx.userId),
        {
          kind: "penilaian_atasan",
          title: `Penilaian ${review.name} dikembalikan HR`,
          body: parsedInput.note,
          href: HREF,
          dedupeKey: `penilaian:${review.id}:kembali:${stamp()}`,
          email: true,
        },
      );
    }
    return { ok: true as const };
  });

export const finalizeReviewAction = hrAction
  .inputSchema(finalizeSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("finalize_performance_review", {
      p_review: parsedInput.reviewId,
      ...(parsedInput.note ? { p_note: parsedInput.note } : {}),
    });
    if (error) throw writeError(error, "Hasil penilaian gagal dikunci");
    const review = await reviewHeader(parsedInput.reviewId);
    if (review) {
      await notify([review.userId], {
        kind: "penilaian_selesai",
        title: `Hasil penilaian ${review.cycleName} sudah keluar`,
        body: "Lihat nilai dan catatan atasan, lalu setujui hasilnya.",
        href: HREF,
        dedupeKey: `penilaian:${review.id}:selesai`,
        email: true,
      });
    }
    return { ok: true as const };
  });

export const acknowledgeReviewAction = staffAction
  .inputSchema(acknowledgeSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("acknowledge_performance_review", {
      p_review: parsedInput.reviewId,
      ...(parsedInput.comment ? { p_comment: parsedInput.comment } : {}),
    });
    if (error) throw writeError(error, "Hasil penilaian gagal disetujui");
    return { ok: true as const };
  });

export const saveTemplateAction = templateAction
  .inputSchema(templateSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("save_competency_template", {
      ...(parsedInput.positionId ? { p_position: parsedInput.positionId } : {}),
      p_items: parsedInput.items.map((item) => ({
        name: item.name,
        description: item.description,
      })),
    });
    if (error) throw writeError(error, "Template kompetensi gagal disimpan");
    return { ok: true as const };
  });

export const deleteTemplateAction = templateAction
  .inputSchema(templatePositionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("delete_competency_template", {
      p_position: parsedInput.positionId,
    });
    if (error) throw writeError(error, "Template kompetensi gagal dihapus");
    return { ok: true as const };
  });

export const saveWeightAction = weightAction
  .inputSchema(weightSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("save_performance_settings", {
      p_goal_weight: parsedInput.goalWeight,
    });
    if (error) throw writeError(error, "Bobot nilai gagal disimpan");
    return { ok: true as const };
  });

export const exportPerformanceAction = hrAction
  .inputSchema(performanceExportSchema)
  .action(async ({ parsedInput, ctx }) => {
    const board = await getPerformanceBoard({
      isHr: true,
      assessed: false,
      canTemplate: false,
      canWeight: false,
    });
    const cycle = board.cycles.find((item) => item.id === parsedInput.cycleId);
    if (!cycle) throw new ActionError("Periode penilaian tidak ditemukan.");
    const report = performanceExport(
      cycle,
      board.reviews.filter((review) => review.cycleId === cycle.id),
      new Date().toISOString(),
    );
    await logExport(ctx.supabase, "penilaian_kinerja", {
      format: parsedInput.format,
      cycle: cycle.id,
      rows: report.sheets[0]?.rows.length ?? 0,
    });
    return report;
  });
