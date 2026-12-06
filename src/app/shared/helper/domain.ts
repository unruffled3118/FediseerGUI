const DOMAIN_PATTERN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const IPV4_PATTERN = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/;

/**
 * A domain is used to build URLs that carry credentials, so it must be a bare hostname.
 * Userinfo ("user@host"), paths, ports, whitespace and scheme characters are rejected.
 */
export function isValidDomain(value: string): boolean {
  if (typeof value !== 'string') {
    return false;
  }

  const domain = value.trim();
  if (domain.length === 0 || domain.length > 253) {
    return false;
  }
  if (/[@/\\:\s?#]/.test(domain)) {
    return false;
  }
  if (domain.startsWith('.') || domain.endsWith('.') || domain.includes('..')) {
    return false;
  }

  return DOMAIN_PATTERN.test(domain) || IPV4_PATTERN.test(domain);
}

export function assertValidDomain(value: string): string {
  if (!isValidDomain(value)) {
    throw new Error(`Invalid instance domain: ${value}`);
  }

  return value;
}
