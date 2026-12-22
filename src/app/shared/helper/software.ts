/**
 * Each platform gets its own capability checks rather than one "Lemmy family" flag.
 * Lemmy serves the full v3 API, PyLova and PieFed expose only the two read routes of it
 * (site and federated_instances), and the three of them are different codebases now.
 */
export type Platform = 'lemmy' | 'pylova' | 'piefed' | 'mastodon' | 'other';

const PLATFORMS: Record<string, Platform> = {
  lemmy: 'lemmy',
  pylova: 'pylova',
  piefed: 'piefed',
  mastodon: 'mastodon',
};

export function platformOf(software: string | null): Platform {
  if (software === null) {
    return 'other';
  }

  return PLATFORMS[software.toLowerCase()] ?? 'other';
}

/**
 * Lemmy, PyLova and PieFed answer GET /api/v3/site with the site icon, which is all the
 * logo fetch needs. PyLova and PieFed cache that response and never include my_user.
 */
export function hasCompatSiteApi(software: string | null): boolean {
  const platform = platformOf(software);
  return platform === 'lemmy' || platform === 'pylova' || platform === 'piefed';
}

/**
 * Only Lemmy serves an API that can log in and write the instance blocklist.
 * PyLova and PieFed v3 routes are read-only, and PyLova's alpha site edit is a stub.
 */
export function canSynchronizeBlocklist(software: string | null): boolean {
  return platformOf(software) === 'lemmy';
}

/** Profile path segment for a user link, or null when the software has no known profile route. */
export function userProfilePathSegment(software: string | null): 'u' | '@' | null {
  switch (platformOf(software)) {
    case 'lemmy':
    case 'pylova':
    case 'piefed':
      return 'u';
    case 'mastodon':
      return '@';
    default:
      return null;
  }
}

/**
 * Major version of a Lemmy site, from GET /api/v3/site's version string: "0.19.22" gives
 * 0, "1.0.0-beta.3" gives 1. The v3 blocklist calls work on 0.x and moved to /api/v4 on 1.x.
 */
export function lemmyMajorVersion(version: string | null | undefined): number {
  if (!version) {
    return 0;
  }

  const match = /^(\d+)\./.exec(version.trim());
  return match ? Number(match[1]) : 0;
}
