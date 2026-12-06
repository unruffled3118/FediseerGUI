import {isValidDomain} from "./domain";

describe('isValidDomain', () => {
  it('accepts bare hostnames and IPv4 addresses', () => {
    expect(isValidDomain('lemmy.world')).toBeTrue();
    expect(isValidDomain('sub.example.co.uk')).toBeTrue();
    expect(isValidDomain('192.168.2.170')).toBeTrue();
  });

  it('rejects values that could redirect credentials elsewhere', () => {
    const invalid = [
      'lemmy.world@evil.example',
      'https://lemmy.world',
      'lemmy.world/path',
      'lemmy.world:8080',
      ' lemmy.world ',
      'lemmy..world',
      '.lemmy.world',
      'lemmy.world.',
      'lemmy world',
      '',
    ];

    for (const value of invalid) {
      expect(isValidDomain(value)).withContext(value).toBeFalse();
    }
  });
});
