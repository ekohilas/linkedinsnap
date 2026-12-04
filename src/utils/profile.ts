import { extractUsername } from './username';

/**
 * What the QR screen shows: a name for the heading and the link the QR code
 * points at. Both live in the URL hash so a shared link carries them:
 *
 *   #ekohilas                                   → linkedin.com/in/ekohilas
 *   #ekohilas&link=https%3A%2F%2Fwww.linkedin…  → that link instead
 *
 * The custom link exists because LinkedIn's own QR codes now point at
 * linkedin.com/qr/… links, and the plain profile URL no longer opens the
 * profile from inside the LinkedIn app.
 */
export interface Profile {
  /** The LinkedIn username shown as the heading; may be empty with a link. */
  name: string;
  /** A custom QR link; empty means the default profile URL. */
  link: string;
}

const LINK_PARAM = 'link';

export function profileUrl(name: string): string {
  return `https://linkedin.com/in/${name}`;
}

export function qrLink(profile: Profile): string {
  return profile.link || profileUrl(profile.name);
}

const PROFILE_URL = /(?:^|\/)in\/[^/?#\s]+/i;

/**
 * True for a web link that isn't a linkedin.com/in/ profile URL, such as a
 * linkedin.com/qr/… link: one that has to be used as the QR link itself
 * rather than unwrapped into a username.
 */
export function isCustomLink(value: string): boolean {
  const trimmed = value.trim();
  if (PROFILE_URL.test(trimmed)) return false;
  // A scheme, or a dotted host followed by a path.
  return /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) || /^[\w-]+(\.[\w-]+)+\//.test(trimmed);
}

/**
 * Turns whatever was typed or pasted into the first-run box into a profile:
 * a username or profile URL becomes the name, any other link the QR link.
 */
export function profileFromInput(value: string): Profile {
  if (isCustomLink(value)) {
    return { name: '', link: normaliseLink(value) ?? '' };
  }
  return { name: extractUsername(value), link: '' };
}

export function parseProfile(hash: string): Profile {
  const raw = hash.replace(/^#/, '');

  // A bare link in the hash, from a QR link entered as the username before
  // links were understood (#https://www.linkedin.com/qr/…).
  if (!/(?:^|&)link=/.test(raw)) {
    let decoded = raw;
    try {
      decoded = decodeURIComponent(raw);
    } catch {
      // Keep the raw text.
    }
    if (isCustomLink(decoded)) return profileFromInput(decoded);
  }

  const split = raw.indexOf('&');
  const namePart = split === -1 ? raw : raw.slice(0, split);
  const params = new URLSearchParams(split === -1 ? '' : raw.slice(split + 1));

  return {
    name: extractUsername(namePart),
    link: params.get(LINK_PARAM) ?? '',
  };
}

export function formatProfile(profile: Profile): string {
  const name = encodeURIComponent(profile.name);
  if (!profile.link) return `#${name}`;
  const params = new URLSearchParams({ [LINK_PARAM]: profile.link });
  return `#${name}&${params}`;
}

/**
 * Tidies a link typed or pasted into the edit form. Returns '' for an empty
 * box (use the profile URL) and null when it isn't a usable web link.
 */
export function normaliseLink(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return '';

  const withScheme = /^[a-z][a-z\d+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (!url.hostname.includes('.')) return null;
    return url.href;
  } catch {
    return null;
  }
}
