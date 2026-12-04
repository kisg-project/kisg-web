alter table public.face_checks drop constraint face_checks_purpose_check;
alter table public.face_checks
  add constraint face_checks_purpose_check check (purpose in ('daftar', 'absen', 'tanda_tangan'));

create policy "foto wajah: diunggah pemilik untuk daftar dan tanda tangan"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'attendance-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (storage.foldername(name))[2] in ('wajah', 'tanda-tangan')
  );