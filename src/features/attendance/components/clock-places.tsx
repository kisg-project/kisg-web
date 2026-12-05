import { ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { mapsUrl } from "@/lib/geo/area";
import type { AttendanceDay } from "../queries/attendance";

const KIND_LABEL = { kantor: "Kantor", proyek: "Proyek" } as const;

interface Place {
  label: "Masuk" | "Pulang";
  kind: "kantor" | "proyek" | null;
  name: string | null;
  flexible: boolean;
  area: string | null;
  point: { lat: number; lng: number };
}

const coordinate = (point: { lat: number; lng: number }) =>
  `${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`;

export function ClockPlaces({ day }: { day: AttendanceDay }) {
  const places: Place[] = [
    {
      label: "Masuk",
      kind: day.clockInKind,
      name: day.clockInLocation,
      flexible: day.clockInFlexible,
      area: day.clockInArea,
      point: day.clockInPoint,
    },
  ];
  if (day.clockOutAt && day.clockOutPoint) {
    places.push({
      label: "Pulang",
      kind: day.clockOutKind,
      name: day.clockOutLocation,
      flexible: day.clockOutFlexible,
      area: day.clockOutArea,
      point: day.clockOutPoint,
    });
  }
  return (
    <ul aria-label="Lokasi absen" className="grid gap-1 text-xs">
      {places.map((place) => {
        const badge = place.kind
          ? KIND_LABEL[place.kind]
          : place.flexible
            ? "Lokasi fleksibel"
            : "Di luar titik";
        const where = place.name ?? place.area ?? coordinate(place.point);
        const showBadge = !where.toLowerCase().includes(badge.toLowerCase());
        return (
          <li key={place.label} className="flex min-w-0 items-center gap-2">
            <span className="w-11 shrink-0 text-muted-foreground">{place.label}</span>
            {showBadge ? (
              <span className="shrink-0 rounded-md border border-(--line-strong) bg-(--band-soft,transparent) px-1.5 py-0.5 text-[0.6875rem] font-semibold">
                {badge}
              </span>
            ) : null}
            <span className="min-w-0 truncate" title={where}>
              {where}
            </span>
            <a
              href={mapsUrl(place.point.lat, place.point.lng)}
              target="_blank"
              rel="noreferrer"
              className="group/peta hit-44 relative ml-auto inline-flex shrink-0 items-center gap-0.5 font-semibold text-primary-700 hover:underline dark:text-primary-300"
            >
              Peta
              <span className="sr-only">{` lokasi ${place.label.toLowerCase()}`}</span>
              <Icon
                icon={ArrowUpRight01Icon}
                className="size-3.5 transition-transform group-hover/peta:translate-x-0.5 group-hover/peta:-translate-y-0.5"
              />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
