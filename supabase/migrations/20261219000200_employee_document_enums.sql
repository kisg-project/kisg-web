alter type public.notification_kind add value if not exists 'dokumen_karyawan_berakhir';

create type public.employee_document_kind as enum (
  'ktp',
  'kk',
  'npwp',
  'ijazah',
  'transkrip',
  'cv',
  'kontrak_kerja',
  'kartu_bpjs_kesehatan',
  'kartu_bpjs_ketenagakerjaan',
  'buku_rekening',
  'sim',
  'sertifikat',
  'surat_sehat',
  'lainnya'
);
