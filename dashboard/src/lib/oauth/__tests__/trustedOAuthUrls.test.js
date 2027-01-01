import { describe, expect, it } from 'vitest';
import { isTrustedOAuthAuthorizationUrl } from '../trustedOAuthUrls';

describe('isTrustedOAuthAuthorizationUrl', () => {
  it('allows Google accounts OAuth HTTPS URLs', () => {
    expect(
      isTrustedOAuthAuthorizationUrl(
        'https://accounts.google.com/o/oauth2/v2/auth?client_id=x&redirect_uri=y&response_type=code',
      ),
    ).toBe(true);
  });

  it('rejects non-Google and insecure URLs', () => {
    expect(isTrustedOAuthAuthorizationUrl('http://accounts.google.com/o/oauth2/v2/auth')).toBe(false);
    expect(isTrustedOAuthAuthorizationUrl('https://evil.example/phish')).toBe(false);
    expect(isTrustedOAuthAuthorizationUrl('')).toBe(false);
  });
});