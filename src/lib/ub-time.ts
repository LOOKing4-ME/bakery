// Ulaanbaatar wall-clock times. Not the mn-MN locale: it writes the month as a Roman numeral ("XI/22").
const parts = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Ulaanbaatar",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "11/22 14:51": month/day and 24-hour time in Ulaanbaatar. */
export function ubMonthDayTime(d: Date): string {
  const p = Object.fromEntries(parts.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.month}/${p.day} ${p.hour}:${p.minute}`;
}

/** "14:51" in Ulaanbaatar. */
export const ubTime = (d: Date) => ubMonthDayTime(d).split(" ")[1];

const UB_OFFSET_MS = 8 * 3_600_000; // no daylight saving
const ubDay = (d: Date) => Math.floor((d.getTime() + UB_OFFSET_MS) / 86_400_000);

/** A heading for a list by day: "Өнөөдөр", "Өчигдөр", "11 сарын 20", or with the year when it is another one. */
export function ubDayLabel(d: Date, now: Date): string {
  const ago = ubDay(now) - ubDay(d);
  if (ago === 0) return "Өнөөдөр";
  if (ago === 1) return "Өчигдөр";
  const local = new Date(d.getTime() + UB_OFFSET_MS);
  const day = `${local.getUTCMonth() + 1} сарын ${local.getUTCDate()}`;
  const year = local.getUTCFullYear();
  return year === new Date(now.getTime() + UB_OFFSET_MS).getUTCFullYear() ? day : `${year} оны ${day}`;
}
