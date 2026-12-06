import {isLemmyFamily} from "./software";

describe('isLemmyFamily', () => {
  it('accepts the software that speak the Lemmy api', () => {
    expect(isLemmyFamily('lemmy')).toBeTrue();
    expect(isLemmyFamily('pylova')).toBeTrue();
  });

  it('ignores case, because the api value is not normalised', () => {
    expect(isLemmyFamily('Lemmy')).toBeTrue();
    expect(isLemmyFamily('PyLova')).toBeTrue();
  });

  it('rejects everything else, including a missing value', () => {
    expect(isLemmyFamily('mastodon')).toBeFalse();
    expect(isLemmyFamily('akkoma')).toBeFalse();
    expect(isLemmyFamily('')).toBeFalse();
    expect(isLemmyFamily(null)).toBeFalse();
  });
});
