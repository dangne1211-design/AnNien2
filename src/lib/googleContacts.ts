import { GoogleContactEntry } from '../types/annhien';
import { normalizeVietnamesePhone } from './phoneContacts';

/**
 * Compute lowercase 64-character SHA-256 hex digest using Web Crypto API.
 * Used to look up registered An Niên users in /contactLookup/{hash} without
 * storing or exposing raw emails or phone numbers in public Firestore docs.
 */
export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashEmailLookupKey(rawEmail: string): Promise<string | null> {
  const clean = rawEmail.trim().toLowerCase();
  if (!clean || !clean.includes('@') || clean.length > 160) return null;
  return sha256Hex(`email:${clean}`);
}

export async function hashPhoneLookupKey(rawPhone: string): Promise<string | null> {
  const normalized = normalizeVietnamesePhone(rawPhone);
  if (!normalized) return null;
  return sha256Hex(`phone:${normalized}`);
}

interface PeopleApiPerson {
  resourceName?: string;
  names?: Array<{ displayName?: string }>;
  emailAddresses?: Array<{ value?: string }>;
  phoneNumbers?: Array<{ value?: string; canonicalForm?: string }>;
  photos?: Array<{ url?: string; default?: boolean }>;
}

function parsePeopleList(items: PeopleApiPerson[] | undefined): GoogleContactEntry[] {
  if (!Array.isArray(items)) return [];
  const results: GoogleContactEntry[] = [];

  for (const person of items) {
    const rawName = person.names?.[0]?.displayName?.trim() || '';
    const emails = Array.from(
      new Set(
        (person.emailAddresses || [])
          .map((e) => (e.value || '').trim().toLowerCase())
          .filter((e) => e.includes('@'))
      )
    );
    const phones = Array.from(
      new Set(
        (person.phoneNumbers || [])
          .map((p) => normalizeVietnamesePhone(p.canonicalForm || p.value || ''))
          .filter((p): p is string => Boolean(p))
      )
    );
    if (!rawName && emails.length === 0 && phones.length === 0) continue;

    const nonDefaultPhoto = person.photos?.find((p) => p.url && !p.default)?.url;
    const fallbackPhoto = person.photos?.[0]?.url || '';
    const displayName = rawName || emails[0] || phones[0] || 'Liên hệ Google';

    results.push({
      resourceName: person.resourceName || `${displayName}-${emails[0] || phones[0] || results.length}`,
      displayName,
      emails,
      phones,
      photoUrl: nonDefaultPhoto || fallbackPhoto || '',
    });
  }

  return results;
}

export interface FetchGoogleContactsResult {
  contacts: GoogleContactEntry[];
  tokenExpired?: boolean;
  error?: string;
}

/**
 * Fetches user's Google Contacts via Google People API using the in-memory OAuth access token.
 * Reads both primary connections and "Other contacts" (read-only, no mutations).
 */
export async function fetchGoogleContacts(
  accessToken: string
): Promise<FetchGoogleContactsResult> {
  if (!accessToken) {
    return { contacts: [], tokenExpired: true, error: 'Chưa có phiên quyền Danh bạ Google.' };
  }

  const headers = {
    Authorization: `Bearer ${accessToken}`,
  };

  try {
    const [connectionsRes, otherRes] = await Promise.all([
      fetch(
        'https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers,photos&pageSize=200&sortOrder=FIRST_NAME_ASCENDING',
        { headers }
      ),
      fetch(
        'https://people.googleapis.com/v1/otherContacts?readMask=names,emailAddresses,phoneNumbers,photos&pageSize=100',
        { headers }
      ).catch(() => null),
    ]);

    if (connectionsRes.status === 401 || connectionsRes.status === 403) {
      return {
        contacts: [],
        tokenExpired: true,
        error: 'Phiên quyền truy cập Danh bạ Google đã hết hạn hoặc chưa được cấp quyền. Vui lòng kết nối lại.',
      };
    }

    if (!connectionsRes.ok) {
      return {
        contacts: [],
        error: 'Không thể tải danh bạ Google lúc này. Vui lòng thử lại.',
      };
    }

    const connJson = (await connectionsRes.json()) as {
      connections?: PeopleApiPerson[];
    };
    const primaryContacts = parsePeopleList(connJson.connections);

    let otherContacts: GoogleContactEntry[] = [];
    if (otherRes && otherRes.ok) {
      const otherJson = (await otherRes.json()) as {
        otherContacts?: PeopleApiPerson[];
      };
      otherContacts = parsePeopleList(otherJson.otherContacts);
    }

    // Deduplicate by primary email or phone
    const seenKeys = new Set<string>();
    const merged: GoogleContactEntry[] = [];
    for (const item of [...primaryContacts, ...otherContacts]) {
      const key =
        item.emails[0] ||
        item.phones[0] ||
        item.resourceName;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      merged.push(item);
    }

    return { contacts: merged };
  } catch {
    return {
      contacts: [],
      error: 'Không thể kết nối tới Google Contacts. Vui lòng kiểm tra mạng và thử lại.',
    };
  }
}
