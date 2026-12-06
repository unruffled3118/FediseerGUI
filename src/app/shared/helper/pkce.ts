function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function randomUrlSafeString(byteLength: number = 32): string {
  if (typeof crypto === 'undefined' || typeof crypto.getRandomValues !== 'function') {
    throw new Error('A secure random generator is required for the OAuth flow.');
  }

  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);

  return base64Url(bytes);
}

export async function sha256Base64Url(value: string): Promise<string> {
  if (typeof crypto === 'undefined' || typeof crypto.subtle === 'undefined') {
    throw new Error('Web Crypto is required for the OAuth flow. Use HTTPS or localhost.');
  }

  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));

  return base64Url(new Uint8Array(digest));
}
