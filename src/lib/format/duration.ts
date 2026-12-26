export function minutesLabel(minutes: number): string {
  const safe = Math.max(Math.round(minutes), 0);
  const hours = Math.floor(safe / 60);
  const rest = safe % 60;
  if (hours === 0) return `${String(rest)} menit`;
  return rest === 0 ? `${String(hours)} jam` : `${String(hours)} jam ${String(rest)} menit`;
}

export function hoursLabel(hours: number): string {
  return `${String(Math.round(hours * 100) / 100).replace(".", ",")} jam`;
}
