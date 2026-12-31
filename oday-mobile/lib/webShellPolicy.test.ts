import { describe, expect, it } from 'vitest';
import { allowedNavigationOrigin } from './navigationAllowlist';

describe('webShellPolicy', () => {
  it('allows production canonical origin', () => {
    expect(
      allowedNavigationOrigin('https://oday-os-two.vercel.app/dashboard', 'production'),
    ).toBe(true);
  });

  it('denies unknown https in production', () => {
    expect(allowedNavigationOrigin('https://evil.example/', 'production')).toBe(false);
  });
});