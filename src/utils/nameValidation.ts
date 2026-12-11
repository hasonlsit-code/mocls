/**
 * Normalizes a Vietnamese full name according to specification:
 * 1. Unicode NFC normalization
 * 2. Trim leading and trailing whitespace
 * 3. Collapse repeated internal whitespace into a single space
 * 4. Compare in lowercase while preserving Vietnamese diacritics
 */
export function normalizeVietnameseFullName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/\s+/g, ' ').toLowerCase().normalize('NFC');
}

/**
 * Sanitizes user-generated chat/status text (NFC, strips control chars, enforces max length).
 * Combined with React text node escaping (never dangerouslySetInnerHTML), prevents XSS.
 */
export function sanitizeUserText(raw: string, maxLength = 500): string {
  if (typeof raw !== 'string') return '';
  return raw
    .normalize('NFC')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

/**
 * Creates a concise preview for 3D floating speech bubbles so long messages
 * never obstruct the 3D campfire environment.
 */
export function truncateForSpeechBubble(text: string, maxChars = 68): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  const sliced = clean.slice(0, maxChars);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 36 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

/**
 * Lightweight sliding-window rate limiter to prevent UI reaction/chat spam.
 */
export class SlidingRateLimiter {
  private timestamps: number[] = [];

  constructor(
    private readonly maxEvents: number,
    private readonly windowMs: number
  ) {}

  canProceed(): boolean {
    const now = Date.now();
    this.timestamps = this.timestamps.filter((t) => now - t < this.windowMs);
    if (this.timestamps.length >= this.maxEvents) {
      return false;
    }
    this.timestamps.push(now);
    return true;
  }

  msUntilNextSlot(): number {
    const now = Date.now();
    this.timestamps = this.timestamps.filter((t) => now - t < this.windowMs);
    if (this.timestamps.length < this.maxEvents) return 0;
    const oldest = this.timestamps[0];
    return Math.max(0, this.windowMs - (now - oldest));
  }
}
