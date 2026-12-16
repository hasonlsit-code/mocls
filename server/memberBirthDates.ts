import { normalizeBirthDate } from '../src/utils/birthDate.js';
import { normalizeVietnameseFullName } from '../src/utils/nameValidation.js';

// Both spellings refer to the spelling already saved in the member roster.
export function campfireMemberName(value: unknown) {
  const normalized = normalizeVietnameseFullName(value);
  return normalized === 'là tiến dân' ? 'la tiến dân' : normalized;
}

export function readMemberBirthDates(setting: string | undefined) {
  const dates = new Map<string, string | null>();
  if (!setting) return dates;
  const entries: unknown = JSON.parse(setting);
  if (!entries || typeof entries !== 'object' || Array.isArray(entries)) throw new Error('Invalid birth date settings');
  for (const [name, value] of Object.entries(entries)) {
    const member = campfireMemberName(name);
    const date = normalizeBirthDate(value);
    if (!member || (value !== null && !date) || dates.has(member)) throw new Error('Invalid member birth date setting');
    dates.set(member, date);
  }
  return dates;
}

export function matchesMemberBirthDate(dates: ReadonlyMap<string, string | null>, name: string, value: unknown) {
  const expected = dates.get(name);
  if (expected === undefined) return false;
  return expected === null || expected === normalizeBirthDate(value);
}
