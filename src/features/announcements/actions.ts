"use server";

import { z } from "zod";
import { ANNOUNCEMENT_ROLES, ANNOUNCER_ROLES } from "@/config/announcements";
import { notify } from "@/features/notifications/server";
import { ActionError, roleActionClient } from "@/lib/safe-action";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAnnouncementReaders } from "./queries";
import { announcementIdSchema, announcementSchema } from "./schemas";
import { wibInputToIso } from "./utils";

const readerAction = roleActionClient(ANNOUNCEMENT_ROLES);
const announcerAction = roleActionClient(ANNOUNCER_ROLES);

function writeError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "42501" || error.code === "22023") return new ActionError(error.message);
  if (error.code === "23514")
    return new ActionError("Data pengumuman tidak valid. Periksa isian lalu simpan lagi.");
  return new Error(`${fallback}: ${error.message}`);
}

async function announce(id: string) {
  const admin = createSupabaseAdminClient();
  const { data: recipients, error } = await admin.rpc("claim_announcement_notice", { p_id: id });
  if (error) {
    console.error("Penerima pengumuman gagal dimuat", error);
    return;
  }
  if (recipients.length === 0) return;
  const { data: item } = await admin
    .from("announcements")
    .select("title, body, must_read")
    .eq("id", id)
    .single();
  if (!item) return;
  await notify(recipients, {
    kind: "pengumuman",
    title: item.title,
    body: `${item.must_read ? "Wajib dibaca. " : ""}${item.body.slice(0, 140)}`,
    href: `/portal/pengumuman?pengumuman=${id}`,
    dedupeKey: `pengumuman:${id}`,
  });
}

export const saveAnnouncementAction = announcerAction
  .inputSchema(announcementSchema)
  .action(async ({ parsedInput, ctx }) => {
    const publishAt = parsedInput.publishAt ? wibInputToIso(parsedInput.publishAt) : null;
    const { data, error } = await ctx.supabase.rpc("save_announcement", {
      p_title: parsedInput.title,
      p_body: parsedInput.body,
      p_audience: parsedInput.audience,
      p_department_ids: parsedInput.departmentIds,
      p_roles: parsedInput.roles,
      p_location_ids: parsedInput.locationIds,
      p_must_read: parsedInput.mustRead,
      p_files: parsedInput.files,
      ...(publishAt ? { p_publish_at: publishAt } : {}),
      ...(parsedInput.id ? { p_id: parsedInput.id } : {}),
    });
    if (error) throw writeError(error, "Pengumuman gagal disimpan");
    const id = z.uuid().parse(data);
    const scheduled = publishAt !== null && new Date(publishAt).getTime() > Date.now();
    if (!scheduled) await announce(id);
    return { id, scheduled };
  });

export const withdrawAnnouncementAction = announcerAction
  .inputSchema(announcementIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("withdraw_announcement", { p_id: parsedInput.id });
    if (error) throw writeError(error, "Pengumuman gagal ditarik");
    return { id: parsedInput.id };
  });

export const markAnnouncementReadAction = readerAction
  .inputSchema(announcementIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("mark_announcement_read", { p_id: parsedInput.id });
    if (error) throw writeError(error, "Tanda baca gagal disimpan");
    return { id: parsedInput.id };
  });

export const announcementReadersAction = announcerAction
  .inputSchema(announcementIdSchema)
  .action(async ({ parsedInput }) => ({ readers: await getAnnouncementReaders(parsedInput.id) }));
