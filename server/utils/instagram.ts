const INSTAGRAM_PROFILE_REGEX = /^https?:\/\/(?:www\.|m\.)?instagram\.com\/([a-zA-Z0-9_.]+)\/?$/;

// Non-profile path segments that look like usernames but aren't
const RESERVED_PATHS = new Set([
  'p', 'reel', 'reels', 'stories', 'explore', 'accounts',
  'direct', 'tv', 'about', 'legal', 'developer',
]);

export function extractUsername(url: string): string | null {
  if (!url) return null;

  try {
    const match = url.trim().match(INSTAGRAM_PROFILE_REGEX);
    if (!match) return null;

    const username = match[1];
    if (RESERVED_PATHS.has(username.toLowerCase())) return null;

    return username;
  } catch {
    return null;
  }
}

export function isValidInstagramUrl(url: string): boolean {
  return extractUsername(url) !== null;
}
