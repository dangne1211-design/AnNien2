export interface ParsedPhoneContact {
  name: string;
  phone: string;
  normalizedPhone: string;
}

/**
 * Normalize Vietnamese phone numbers to standard 10-digit local format (`0xxxxxxxxx`).
 * Accepts formats such as:
 *   - 0909 123 456
 *   - +84 909-123-456
 *   - 84909123456
 *   - (090) 912-3456
 * Returns null if invalid.
 */
export function normalizeVietnamesePhone(raw: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/[^\d+]/g, '');
  if (!cleaned) return null;

  let digits = cleaned;
  if (digits.startsWith('+84')) {
    digits = '0' + digits.slice(3);
  } else if (digits.startsWith('0084')) {
    digits = '0' + digits.slice(4);
  } else if (digits.startsWith('84') && digits.length >= 10 && digits.length <= 12) {
    digits = '0' + digits.slice(2);
  }

  digits = digits.replace(/\D/g, '');

  // Standard Vietnamese mobile numbers: 10 digits starting with 03, 05, 07, 08, 09
  // Also permit 02 landline numbers (10-11 digits) for elder households
  if (/^0(3|5|7|8|9)\d{8}$/.test(digits)) {
    return digits;
  }
  if (/^02\d{8,9}$/.test(digits)) {
    return digits;
  }
  return null;
}

/**
 * Mask the middle digits of a normalized phone number for privacy before friendship is accepted.
 * Example: `0909123456` -> `090•••3456`
 */
export function maskPhoneNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7) return phone;
  const head = digits.slice(0, 3);
  const tail = digits.slice(-4);
  return `${head}•••${tail}`;
}

/**
 * Format a normalized Vietnamese phone number into readable grouped blocks.
 * Example: `0909123456` -> `0909 123 456`
 */
export function formatPhoneDisplay(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }
  if (digits.length === 11) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }
  return phone;
}

function decodeQuotedPrintableUtf8(input: string): string {
  try {
    const unfolded = input.replace(/=\r?\n/g, '');
    const bytes: number[] = [];
    for (let i = 0; i < unfolded.length; i++) {
      if (
        unfolded[i] === '=' &&
        i + 2 < unfolded.length &&
        /^[0-9A-Fa-f]{2}$/.test(unfolded.slice(i + 1, i + 3))
      ) {
        bytes.push(parseInt(unfolded.slice(i + 1, i + 3), 16));
        i += 2;
      } else {
        bytes.push(unfolded.charCodeAt(i));
      }
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(bytes));
  } catch {
    return input;
  }
}

/**
 * Parse a standard vCard (.vcf) text export from iOS / Android phonebooks safely on-device.
 * Extracts display name (FN/N) and all normalized Vietnamese phone numbers (TEL).
 */
export function parseVcfContacts(vcfText: string, maxItems = 200): ParsedPhoneContact[] {
  if (!vcfText || typeof vcfText !== 'string') return [];

  // Unfold RFC 6350 folded lines (CRLF + space/tab)
  const unfolded = vcfText.replace(/\r?\n[ \t]/g, '');
  const cards = unfolded.split(/BEGIN:VCARD/i).slice(1);
  const results: ParsedPhoneContact[] = [];
  const seenPhones = new Set<string>();

  for (const card of cards) {
    if (results.length >= maxItems) break;
    const lines = card.split(/\r?\n/);
    let displayName = '';
    const cardPhones: string[] = [];

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || /^END:VCARD/i.test(line)) continue;
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;

      const keyPart = line.slice(0, colonIdx).toUpperCase();
      const rawVal = line.slice(colonIdx + 1).trim();
      if (!rawVal) continue;

      if (keyPart.startsWith('FN')) {
        const decoded = keyPart.includes('QUOTED-PRINTABLE')
          ? decodeQuotedPrintableUtf8(rawVal)
          : rawVal;
        displayName = decoded.trim();
      } else if (!displayName && keyPart.startsWith('N;') || (!displayName && keyPart === 'N')) {
        const decoded = keyPart.includes('QUOTED-PRINTABLE')
          ? decodeQuotedPrintableUtf8(rawVal)
          : rawVal;
        const parts = decoded
          .split(';')
          .map((p) => p.trim())
          .filter(Boolean);
        if (parts.length > 0) {
          displayName = parts.join(' ');
        }
      } else if (keyPart === 'TEL' || keyPart.startsWith('TEL;') || keyPart.includes('.TEL')) {
        cardPhones.push(rawVal);
      }
    }

    for (const rawPhone of cardPhones) {
      if (results.length >= maxItems) break;
      const normalized = normalizeVietnamesePhone(rawPhone);
      if (!normalized || seenPhones.has(normalized)) continue;
      seenPhones.add(normalized);
      results.push({
        name: displayName || formatPhoneDisplay(normalized),
        phone: formatPhoneDisplay(normalized),
        normalizedPhone: normalized,
      });
    }
  }

  return results;
}

/**
 * Parse a freeform pasted list of phone numbers (with optional names), e.g.:
 *   "Cô Lan - 0909 123 456\nChú Hùng: 0912345678\n0988777666"
 */
export function parsePastedPhoneList(rawText: string, maxItems = 200): ParsedPhoneContact[] {
  if (!rawText || typeof rawText !== 'string') return [];

  const chunks = rawText
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const results: ParsedPhoneContact[] = [];
  const seenPhones = new Set<string>();

  for (const chunk of chunks) {
    if (results.length >= maxItems) break;
    const phoneMatch = chunk.match(/(?:\+?84|0)[\d\s.\-()]{8,14}/);
    if (!phoneMatch) continue;
    const normalized = normalizeVietnamesePhone(phoneMatch[0]);
    if (!normalized || seenPhones.has(normalized)) continue;
    seenPhones.add(normalized);

    const namePart = chunk
      .replace(phoneMatch[0], '')
      .replace(/^[\s\-:|–—]+|[\s\-:|–—]+$/g, '')
      .trim();

    results.push({
      name: namePart || formatPhoneDisplay(normalized),
      phone: formatPhoneDisplay(normalized),
      normalizedPhone: normalized,
    });
  }

  return results;
}
