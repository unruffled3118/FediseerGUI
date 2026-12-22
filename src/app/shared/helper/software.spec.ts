import {
  canSynchronizeBlocklist,
  hasCompatSiteApi,
  lemmyMajorVersion,
  platformOf,
  userProfilePathSegment,
} from "./software";

describe('platformOf', () => {
  it('recognises the platforms the interface treats differently', () => {
    expect(platformOf('lemmy')).toBe('lemmy');
    expect(platformOf('pylova')).toBe('pylova');
    expect(platformOf('piefed')).toBe('piefed');
    expect(platformOf('mastodon')).toBe('mastodon');
  });

  it('ignores case and folds everything else into other', () => {
    expect(platformOf('PyLova')).toBe('pylova');
    expect(platformOf('Mastodon')).toBe('mastodon');
    expect(platformOf('akkoma')).toBe('other');
    expect(platformOf('')).toBe('other');
    expect(platformOf(null)).toBe('other');
  });
});

describe('hasCompatSiteApi', () => {
  it('accepts the software that answers GET /api/v3/site with the icon', () => {
    expect(hasCompatSiteApi('lemmy')).toBeTrue();
    expect(hasCompatSiteApi('pylova')).toBeTrue();
    expect(hasCompatSiteApi('piefed')).toBeTrue();
  });

  it('rejects the rest', () => {
    expect(hasCompatSiteApi('mastodon')).toBeFalse();
    expect(hasCompatSiteApi('akkoma')).toBeFalse();
    expect(hasCompatSiteApi(null)).toBeFalse();
  });
});

describe('canSynchronizeBlocklist', () => {
  it('is Lemmy only, because the sibling v3 routes are read-only', () => {
    expect(canSynchronizeBlocklist('lemmy')).toBeTrue();
    expect(canSynchronizeBlocklist('pylova')).toBeFalse();
    expect(canSynchronizeBlocklist('piefed')).toBeFalse();
    expect(canSynchronizeBlocklist('mastodon')).toBeFalse();
    expect(canSynchronizeBlocklist(null)).toBeFalse();
  });
});

describe('userProfilePathSegment', () => {
  it('uses the threadiverse u path for Lemmy, PyLova and PieFed', () => {
    expect(userProfilePathSegment('lemmy')).toBe('u');
    expect(userProfilePathSegment('pylova')).toBe('u');
    expect(userProfilePathSegment('piefed')).toBe('u');
  });

  it('uses the at path for Mastodon and nothing for the rest', () => {
    expect(userProfilePathSegment('mastodon')).toBe('@');
    expect(userProfilePathSegment('akkoma')).toBeNull();
    expect(userProfilePathSegment(null)).toBeNull();
  });
});

describe('lemmyMajorVersion', () => {
  it('reads the major version out of 0.19 and 1.0 strings', () => {
    expect(lemmyMajorVersion('0.19.22')).toBe(0);
    expect(lemmyMajorVersion('1.0.0-beta.3')).toBe(1);
    expect(lemmyMajorVersion('1.2.0')).toBe(1);
  });

  it('falls back to zero when the version is missing or unparseable', () => {
    expect(lemmyMajorVersion(undefined)).toBe(0);
    expect(lemmyMajorVersion(null)).toBe(0);
    expect(lemmyMajorVersion('')).toBe(0);
    expect(lemmyMajorVersion('dev')).toBe(0);
  });
});
