create type public.kpr_stage as enum (
  'berkas', 'slik', 'appraisal', 'sp3k', 'akad_kredit', 'pencairan', 'selesai', 'ditolak', 'batal'
);
create type public.kpr_disbursement_kind as enum ('termin', 'retensi');
alter type public.notification_kind add value if not exists 'kpr_tahap';