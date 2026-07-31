/**
 * GSC renders showtimes in 12-hour form with no space, e.g. "10:00AM", "12:30PM".
 * Returns minutes since midnight, or null if the text holds no time.
 */
export function parse12h(text: string): number | null {
  const m = text.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!m) return null;
  let h = Number(m[1]) % 12;
  if (m[3].toUpperCase() === 'PM') h += 12;
  return h * 60 + Number(m[2]);
}

/** Local date as GSC's date-button id format, e.g. "2026-07-31". */
export function isoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
