const TIME_ZONE = "Asia/Jakarta";

const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: TIME_ZONE,
  day: "numeric",
  month: "long",
  year: "numeric",
});

const monthFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "UTC",
  month: "long",
  year: "numeric",
});

const timeFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const isoDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function toDate(value: Date | string): Date {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) throw new RangeError("Tanggal tidak valid.");
  return date;
}

export function formatDateWIB(value: Date | string): string {
  return dateFormatter.format(toDate(value));
}

export function formatMonth(value: string): string {
  return monthFormatter.format(toDate(`${value.slice(0, 7)}-01T00:00:00Z`));
}

export function formatTimeWIB(value: Date | string): string {
  return `${timeFormatter.format(toDate(value)).replace(":", ".")} WIB`;
}

export function formatDateTimeWIB(value: Date | string): string {
  const date = toDate(value);
  return `${formatDateWIB(date)}, ${formatTimeWIB(date)}`;
}

export function toJakartaDateString(value: Date | string): string {
  return isoDateFormatter.format(toDate(value));
}
