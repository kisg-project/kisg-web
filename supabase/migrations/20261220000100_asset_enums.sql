create type public.asset_category as enum ('kendaraan', 'laptop', 'hp', 'peralatan', 'furnitur', 'lainnya');
create type public.asset_condition as enum ('baik', 'perlu_perbaikan', 'rusak');
create type public.asset_status as enum ('tersedia', 'dipegang', 'perbaikan', 'dilepas');
create type public.asset_disposal as enum ('dijual', 'hilang', 'rusak_total', 'dihibahkan');
alter type public.notification_kind add value if not exists 'aset_diserahkan';