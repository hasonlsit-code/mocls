/** Accept the displayed day-first format and ISO calendar dates from API clients. */
export function normalizeBirthDate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const input = value.trim();
  const dayFirst = /^(\d{1,2})([-/])(\d{1,2})\2(\d{4})$/.exec(input);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input);
  if (!dayFirst && !iso) return null;
  const [year, month, day] = dayFirst
    ? [dayFirst[4], dayFirst[3], dayFirst[1]].map(Number)
    : iso!.slice(1).map(Number);
  if (year < 1900 || month < 1 || month > 12 || day < 1) return null;
  if (day > new Date(Date.UTC(year, month, 0)).getUTCDate()) return null;
  return [year, String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
}
