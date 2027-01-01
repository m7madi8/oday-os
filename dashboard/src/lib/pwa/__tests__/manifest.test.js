import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../../public');

describe('production web app manifest', () => {
  const manifest = JSON.parse(readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
  const sw = readFileSync(path.join(root, 'sw.js'), 'utf8');

  it('launches the canonical UI standalone without store apps', () => {
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('/');
    expect(manifest.dir).toBe('rtl');
    expect(manifest.prefer_related_applications).toBe(false);
    expect(JSON.stringify(manifest)).not.toMatch(/apps\.apple\.com|play\.google\.com|itunes\.apple\.com/i);
  });

  it('ships high-resolution official icons', () => {
    const sizes = manifest.icons.map((icon) => icon.sizes);
    expect(sizes).toContain('180x180');
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');
    expect(sizes).toContain('1024x1024');
    expect(manifest.icons.some((icon) => icon.purpose === 'maskable')).toBe(true);
  });

  it('keeps the service worker off authenticated API responses', () => {
    expect(sw).toContain("path.startsWith('/api/')");
    expect(sw).toContain('x-api-token');
    expect(sw).toContain("cache: 'no-store'");
    expect(sw).toContain('oday-os-ui-');
  });
});
