create type public.payroll_component_kind as enum ('tambahan', 'potongan');
create type public.payroll_calc as enum ('tetap', 'per_hadir', 'persen_upah');
create type public.payroll_late_mode as enum ('per_menit', 'per_kejadian');
create type public.bpjs_program as enum ('kesehatan', 'jht', 'jp', 'jkk', 'jkm');
create type public.ter_category as enum ('A', 'B', 'C');
create type public.pph21_scheme as enum ('A', 'B', 'C', 'pasal17');
