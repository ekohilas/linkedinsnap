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

export function parseProfile(hash: string): Profile {
  const raw = hash.replace(/^#/, '');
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
