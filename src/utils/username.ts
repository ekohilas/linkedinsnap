const PROFILE_PATH = /(?:^|\/)in\/([^/?#\s]+)/i;

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Pulls the profile name out of whatever was typed or pasted into the box.
 * Accepts a full LinkedIn profile URL (with or without scheme, subdomain,
 * trailing slash or query string, even percent-encoded) as well as a bare
 * username, with or without a leading # or @.
 */
export function extractUsername(value: string): string {
  const trimmed = decode(value.trim()).trim();
  const match = trimmed.match(PROFILE_PATH);
  const username = match ? match[1] : trimmed.replace(/^[#@]+/, '');
  return username.trim();
}
