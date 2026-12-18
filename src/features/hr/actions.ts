"use server";

import { HR_ROLES } from "@/config/hr";
import { ActionError, authActionClient, roleActionClient } from "@/lib/safe-action";
import {
  employeeDocumentDetailsSchema,
  employeeDocumentSchema,
  employeeIdSchema,
  employmentSchema,
  familyMemberSchema,
  personalSchema,
  rfidSchema,
  removeEmployeeDocumentSchema,
  removeFamilyMemberSchema,
  sensitiveSchema,
} from "./schemas";

function writeError(error: { code?: string; message: string }, fallback: string): Error {
  if (error.code === "42501") return new ActionError("Anda tidak bisa mengubah data ini.");
  if (error.code === "22023") return new ActionError(error.message);
  if (error.code === "23505") return new ActionError("UID RFID sudah dipakai kartu karyawan lain.");
  if (error.code === "23514" || error.code === "23503")
    return new ActionError("Data tidak valid. Periksa isian lalu simpan lagi.");
  return new Error(`${fallback}: ${error.message}`);
}

export const saveEmploymentAction = roleActionClient(HR_ROLES)
  .inputSchema(employmentSchema)
  .action(async ({ parsedInput, ctx }) => {
    const values = {
      employment_status: parsedInput.employmentStatus,
      joined_on: parsedInput.joinedOn,
      ends_on: parsedInput.endsOn,
      work_location_id: parsedInput.workLocationId,
      manager_id: parsedInput.managerId,
    };
    const { data, error } = await ctx.supabase
      .from("employee_profiles")
      .update(values)
      .eq("user_id", parsedInput.userId)
      .select("nip")
      .maybeSingle();
    if (error) throw writeError(error, "Profil kerja gagal disimpan");
    if (!data) throw new ActionError("Data karyawan tidak ditemukan.");
    return { nip: data.nip };
  });

export const savePersonalAction = authActionClient
  .inputSchema(personalSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.from("employee_personal").upsert(
      {
        user_id: parsedInput.userId,
        birth_place: parsedInput.birthPlace,
        birth_date: parsedInput.birthDate,
        gender: parsedInput.gender,
        marital_status: parsedInput.maritalStatus,
        address: parsedInput.address,
        domicile_address: parsedInput.domicileAddress,
        emergency_name: parsedInput.emergencyName,
        emergency_relation: parsedInput.emergencyRelation,
        emergency_phone: parsedInput.emergencyPhone,
        education_level: parsedInput.educationLevel,
        education_institution: parsedInput.educationInstitution,
        education_major: parsedInput.educationMajor,
        graduation_year: parsedInput.graduationYear,
      },
      { onConflict: "user_id" },
    );
    if (error) throw writeError(error, "Data pribadi gagal disimpan");
    return { saved: true };
  });

export const saveFamilyMemberAction = authActionClient
  .inputSchema(familyMemberSchema)
  .action(async ({ parsedInput, ctx }) => {
    const values = {
      full_name: parsedInput.fullName,
      relation: parsedInput.relation,
      birth_date: parsedInput.birthDate,
      is_dependent: parsedInput.isDependent,
    };
    const result = parsedInput.id
      ? await ctx.supabase
          .from("employee_family")
          .update(values)
          .eq("id", parsedInput.id)
          .eq("user_id", parsedInput.userId)
          .select("id")
          .maybeSingle()
      : await ctx.supabase
          .from("employee_family")
          .insert({ ...values, user_id: parsedInput.userId, created_by: ctx.userId })
          .select("id")
          .maybeSingle();
    if (result.error) throw writeError(result.error, "Data keluarga gagal disimpan");
    if (!result.data) throw new ActionError("Data keluarga tidak ditemukan.");
    return { id: result.data.id };
  });

export const removeFamilyMemberAction = authActionClient
  .inputSchema(removeFamilyMemberSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase
      .from("employee_family")
      .delete()
      .eq("id", parsedInput.id)
      .select("id");
    if (error) throw writeError(error, "Data keluarga gagal dihapus");
    if (data.length === 0) throw new ActionError("Data keluarga tidak ditemukan.");
    return { removed: true };
  });

export const saveSensitiveAction = authActionClient
  .inputSchema(sensitiveSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.from("employee_sensitive").upsert(
      {
        user_id: parsedInput.userId,
        nik: parsedInput.nik,
        npwp: parsedInput.npwp,
        bank_name: parsedInput.bankName,
        bank_account_number: parsedInput.bankAccountNumber,
        bank_account_name: parsedInput.bankAccountName,
        bpjs_kesehatan: parsedInput.bpjsKesehatan,
        bpjs_ketenagakerjaan: parsedInput.bpjsKetenagakerjaan,
      },
      { onConflict: "user_id" },
    );
    if (error) throw writeError(error, "Data sensitif gagal disimpan");
    return { saved: true };
  });

export const addEmployeeDocumentAction = authActionClient
  .inputSchema(employeeDocumentSchema)
  .action(async ({ parsedInput, ctx }) => {
    if (parsedInput.certificateTypeId) {
      const { data, error } = await ctx.supabase.rpc("add_employee_certificate", {
        p_user: parsedInput.userId,
        p_type: parsedInput.certificateTypeId,
        p_path: parsedInput.path,
        p_mime: parsedInput.mimeType,
        p_size: parsedInput.size,
        ...(parsedInput.note ? { p_note: parsedInput.note } : {}),
        ...(parsedInput.documentNumber ? { p_number: parsedInput.documentNumber } : {}),
        ...(parsedInput.issuedOn ? { p_issued_on: parsedInput.issuedOn } : {}),
        ...(parsedInput.expiresOn ? { p_expires_on: parsedInput.expiresOn } : {}),
      });
      if (error) throw writeError(error, "Sertifikat gagal disimpan");
      return { id: data };
    }
    const { data, error } = await ctx.supabase.rpc("add_employee_document", {
      p_user: parsedInput.userId,
      p_kind: parsedInput.kind,
      p_path: parsedInput.path,
      p_mime: parsedInput.mimeType,
      p_size: parsedInput.size,
      ...(parsedInput.note ? { p_note: parsedInput.note } : {}),
      ...(parsedInput.documentNumber ? { p_number: parsedInput.documentNumber } : {}),
      ...(parsedInput.issuedOn ? { p_issued_on: parsedInput.issuedOn } : {}),
      ...(parsedInput.expiresOn ? { p_expires_on: parsedInput.expiresOn } : {}),
    });
    if (error) throw writeError(error, "Dokumen gagal disimpan");
    return { id: data };
  });

export const updateEmployeeDocumentAction = authActionClient
  .inputSchema(employeeDocumentDetailsSchema)
  .action(async ({ parsedInput, ctx }) => {
    if (parsedInput.certificateTypeId) {
      const { error } = await ctx.supabase.rpc("update_employee_certificate", {
        p_document: parsedInput.id,
        p_type: parsedInput.certificateTypeId,
        ...(parsedInput.note ? { p_note: parsedInput.note } : {}),
        ...(parsedInput.documentNumber ? { p_number: parsedInput.documentNumber } : {}),
        ...(parsedInput.issuedOn ? { p_issued_on: parsedInput.issuedOn } : {}),
        ...(parsedInput.expiresOn ? { p_expires_on: parsedInput.expiresOn } : {}),
      });
      if (error) throw writeError(error, "Sertifikat gagal diperbarui");
      return { saved: true };
    }
    const { error } = await ctx.supabase.rpc("update_employee_document", {
      p_document: parsedInput.id,
      ...(parsedInput.note ? { p_note: parsedInput.note } : {}),
      ...(parsedInput.documentNumber ? { p_number: parsedInput.documentNumber } : {}),
      ...(parsedInput.issuedOn ? { p_issued_on: parsedInput.issuedOn } : {}),
      ...(parsedInput.expiresOn ? { p_expires_on: parsedInput.expiresOn } : {}),
    });
    if (error) throw writeError(error, "Dokumen gagal diperbarui");
    return { saved: true };
  });

export const removeEmployeeDocumentAction = authActionClient
  .inputSchema(removeEmployeeDocumentSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("remove_employee_document", {
      p_document: parsedInput.id,
    });
    if (error) throw writeError(error, "Dokumen gagal dihapus");
    return { removed: true };
  });

export const saveRfidAction = roleActionClient(HR_ROLES)
  .inputSchema(rfidSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { data, error } = await ctx.supabase
      .from("employee_profiles")
      .update({ rfid_uid: parsedInput.rfidUid })
      .eq("user_id", parsedInput.userId)
      .select("user_id")
      .maybeSingle();
    if (error) throw writeError(error, "UID RFID gagal disimpan");
    if (!data) throw new ActionError("Data karyawan tidak ditemukan.");
    return { saved: true };
  });

export const reissueCardAction = roleActionClient(HR_ROLES)
  .inputSchema(employeeIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { error } = await ctx.supabase.rpc("reissue_employee_card", {
      p_user: parsedInput.userId,
    });
    if (error) throw writeError(error, "Kartu gagal diterbitkan ulang");
    return { reissued: true };
  });
