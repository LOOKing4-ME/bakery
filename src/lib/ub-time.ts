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
